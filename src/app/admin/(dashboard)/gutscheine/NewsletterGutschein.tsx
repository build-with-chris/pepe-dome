'use client'

/** Abendkasse: Code aus der Newsletter-Mail eintippen, Stand sehen, einlösen. */

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { datumKurz, euro } from '@/lib/gutscheine/pakete'

type Stand =
  | { lage: 'UNBEKANNT' }
  | {
      lage: 'GUELTIG' | 'ABGELAUFEN' | 'EINGELOEST'
      code: string
      betragCent: number
      mindestCent: number
      gueltigBis: string
      eingeloestAm: string | null
    }

function standText(s: Stand): string {
  if (s.lage === 'UNBEKANNT') return 'Diesen Code gibt es nicht. Bitte noch einmal vergleichen.'
  if (s.lage === 'EINGELOEST') {
    const am = s.eingeloestAm
      ? new Date(s.eingeloestAm).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' })
      : ''
    return `${s.code} wurde schon eingelöst, am ${am} Uhr.`
  }
  if (s.lage === 'ABGELAUFEN') return `${s.code} war nur bis ${datumKurz(s.gueltigBis)} gültig.`
  return `${s.code} ist gültig: ${euro(s.betragCent)} Rabatt auf ein Ticket ab ${euro(s.mindestCent)}, bis ${datumKurz(s.gueltigBis)}.`
}

export default function NewsletterGutschein() {
  const [code, setCode] = useState('')
  const [stand, setStand] = useState<Stand | null>(null)
  const [erledigt, setErledigt] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)

  async function sende(einloesen: boolean, wert: string) {
    setLaeuft(true)
    setFehler(null)
    setErledigt(false)
    try {
      const res = await fetch('/api/admin/willkommensgutscheine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: wert, einloesen }),
      })
      const body = await res.json().catch(() => null)
      setStand(body?.stand ?? null)
      if (!res.ok) throw new Error(body?.error ?? 'Das hat nicht geklappt')
      setErledigt(einloesen)
      if (einloesen) setCode('')
    } catch (error) {
      setFehler(error instanceof Error ? error.message : 'Das hat nicht geklappt')
    } finally {
      setLaeuft(false)
    }
  }

  function absenden(e: FormEvent) {
    e.preventDefault()
    void sende(false, code)
  }

  return (
    <section className="space-y-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Newsletter-Gutschein einlösen</h2>
        <p className="mt-1 text-sm text-white/60">
          5 € Rabatt auf ein Ticket ab 15 €, nur an der Abendkasse. Der Code beginnt mit WK.
        </p>
      </div>
      <form onSubmit={absenden} className="flex flex-wrap gap-3">
        <Input
          aria-label="Code des Newsletter-Gutscheins"
          placeholder="WK-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setStand(null)
            setErledigt(false)
            setFehler(null)
          }}
          className="max-w-xs font-mono"
        />
        <Button type="submit" variant="secondary" disabled={laeuft || !code.trim()}>
          Code prüfen
        </Button>
      </form>
      <div role="status" className="space-y-3 text-sm">
        {fehler && <p className="text-red-300">{fehler}</p>}
        {erledigt && stand && stand.lage !== 'UNBEKANNT' ? (
          <p className="text-emerald-200">
            Eingelöst. Zieh jetzt {euro(stand.betragCent)} vom Ticketpreis ab.
          </p>
        ) : (
          stand && <p className={stand.lage === 'GUELTIG' ? 'text-emerald-200' : 'text-amber-200'}>{standText(stand)}</p>
        )}
        {stand?.lage === 'GUELTIG' && (
          <Button variant="primary" disabled={laeuft} onClick={() => void sende(true, stand.code)}>
            Jetzt einlösen
          </Button>
        )}
      </div>
    </section>
  )
}
