'use client'

/**
 * Dialog zum Einfügen eines Bildes in den Artikeltext.
 *
 * Zurück kommt ein fertiges Bild mit Maßen, die Bildzeile schreibt
 * src/lib/artikel-bild.ts. Breite und Höhe misst der Dialog selbst, danach
 * soll niemand gefragt werden.
 */

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import FieldHint from '@/components/admin/ui/FieldHint'
import ImageDropzone from '@/components/admin/ui/ImageDropzone'
import type { ArtikelBildDaten, BildGroesse } from '@/lib/artikel-bild'

const GROESSEN: { wert: BildGroesse; name: string; wofuer: string; balken: string }[] = [
  { wert: 'text', name: 'Textbreite', wofuer: 'Ruhig, für die meisten Bilder', balken: 'inset-x-[28%]' },
  { wert: 'breit', name: 'Breit', wofuer: 'Ragt über den Text hinaus, für Querformate', balken: 'inset-x-[12%]' },
  { wert: 'voll', name: 'Ganze Breite', wofuer: 'Von Rand zu Rand, für das stärkste Foto', balken: 'inset-x-0' },
  { wert: 'seite', name: 'Neben dem Text', wofuer: 'Text läuft links vorbei, für Hochformate', balken: 'left-[58%] right-[14%]' },
]

/** Schickt Enter nicht ans Artikelformular weiter, das würde sofort speichern */
function keinEnter(e: React.KeyboardEvent) {
  if (e.key === 'Enter') e.preventDefault()
}

export default function ArtikelBildDialog({
  bild,
  onAbbrechen,
  onUebernehmen,
}: {
  /** Vorhandenes Bild zum Bearbeiten, sonst null */
  bild: ArtikelBildDaten | null
  onAbbrechen: () => void
  onUebernehmen: (bild: ArtikelBildDaten) => void
}) {
  const [src, setSrc] = useState(bild?.src ?? '')
  const [alt, setAlt] = useState(bild?.alt ?? '')
  const [unterschrift, setUnterschrift] = useState(bild?.unterschrift ?? '')
  const [nachweis, setNachweis] = useState(bild?.nachweis ?? '')
  const [groesse, setGroesse] = useState<BildGroesse>(bild?.groesse ?? 'text')
  const [masse, setMasse] = useState<{ breite: number; hoehe: number } | null>(
    bild?.breite && bild.hoehe ? { breite: bild.breite, hoehe: bild.hoehe } : null
  )

  useEffect(() => {
    if (!src || masse) return
    let aktuell = true
    const probe = new window.Image()
    probe.onload = () => {
      if (aktuell) setMasse({ breite: probe.naturalWidth, hoehe: probe.naturalHeight })
    }
    probe.src = src
    return () => {
      aktuell = false
    }
  }, [src, masse])

  const wechsleBild = useCallback((url: string) => {
    setSrc(url)
    setMasse(null)
  }, [])

  const fertig = Boolean(src && alt.trim())

  return (
    <Dialog open onOpenChange={(offen) => !offen && onAbbrechen()}>
      {/* Feste Breite: max-w-2xl ist in diesem Projekt eine Bildschirmbreite, keine Textbreite */}
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-[44rem] overflow-y-auto border-white/[0.08] bg-[#111113]">
        <DialogHeader>
          <DialogTitle className="text-lg text-white">{bild ? 'Bild bearbeiten' : 'Bild einfügen'}</DialogTitle>
          <DialogDescription className="text-sm text-white/50">
            Nur eigene Bilder oder solche, für die ihr eine Erlaubnis habt. Eine Quellenangabe allein
            ersetzt die Erlaubnis nicht.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <ImageDropzone value={src} onChange={wechsleBild} label="Bild" className="[&_img]:object-contain" />

          <div className="space-y-2">
            <Label htmlFor="bild-alt" required>
              Was ist zu sehen?
            </Label>
            <Input
              id="bild-alt"
              value={alt}
              onChange={(e) => setAlt(e.target.value)}
              onKeyDown={keinEnter}
              placeholder="Artistin hängt kopfüber im Luftring"
            />
            <FieldHint>Wird vorgelesen, wenn jemand das Bild nicht sehen kann. Steht nicht auf der Seite.</FieldHint>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="bild-unterschrift">Bildunterschrift</Label>
              <Input
                id="bild-unterschrift"
                value={unterschrift}
                onChange={(e) => setUnterschrift(e.target.value)}
                onKeyDown={keinEnter}
                placeholder="Luftring bei Circus and Poetry"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="bild-nachweis">Foto oder Quelle</Label>
              <Input
                id="bild-nachweis"
                value={nachweis}
                onChange={(e) => setNachweis(e.target.value)}
                onKeyDown={keinEnter}
                placeholder="Foto: Vorname Nachname"
              />
            </div>
          </div>

          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2 text-sm font-medium text-white/80">Größe</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {GROESSEN.map((g) => (
                <label
                  key={g.wert}
                  className={
                    'cursor-pointer rounded-lg border p-3 transition-colors focus-within:ring-2 focus-within:ring-[#016dca] ' +
                    (groesse === g.wert
                      ? 'border-[#016dca] bg-[#016dca]/10'
                      : 'border-white/[0.08] hover:border-white/25')
                  }
                >
                  <input
                    type="radio"
                    name="bild-groesse"
                    value={g.wert}
                    checked={groesse === g.wert}
                    onChange={() => setGroesse(g.wert)}
                    className="sr-only"
                  />
                  <span aria-hidden="true" className="relative mb-3 block h-14 overflow-hidden rounded bg-black">
                    <span className="absolute inset-x-[28%] top-1.5 h-1 rounded bg-white/25" />
                    <span className={`absolute top-4 h-6 rounded-sm bg-[#016dca] ${g.balken}`} />
                    {g.wert === 'seite' && (
                      <span className="absolute left-[28%] right-[45%] top-4 h-1 rounded bg-white/25 shadow-[0_8px_0_rgb(255_255_255/0.25),0_16px_0_rgb(255_255_255/0.25)]" />
                    )}
                    <span className="absolute inset-x-[28%] bottom-1.5 h-1 rounded bg-white/25" />
                  </span>
                  <span className="block text-sm font-medium text-white">{g.name}</span>
                  <span className="mt-1 block text-xs leading-snug text-white/50">{g.wofuer}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {!fertig && (
              <p className="mr-auto text-sm text-white/50">
                {src ? 'Bitte noch beschreiben, was zu sehen ist.' : 'Bitte zuerst ein Bild auswählen.'}
              </p>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={onAbbrechen}>
              Abbrechen
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!fertig}
              onClick={() => onUebernehmen({ src, alt, unterschrift, nachweis, groesse, ...(masse ?? {}) })}
            >
              {bild ? 'Übernehmen' : 'Einfügen'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
