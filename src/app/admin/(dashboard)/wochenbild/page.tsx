'use client'

import { useEffect, useMemo, useState } from 'react'
import { AdminCard } from '@/components/admin/AdminCard'
import { CopyButton } from '@/components/admin/CopyField'
import { PageHeader } from '@/components/admin/PageHeader'
import { Input } from '@/components/ui/Input'
import { formatEventDateRange } from '@/lib/event-window'
import { formatTimeRange } from '@/lib/event-time'
import {
  MAX_TERMINE_IM_BILD,
  heuteInMuenchen,
  istTag,
  wochenbildText,
  type WochenbildTermin,
} from '@/lib/wochenbild/termine'

/**
 * Wochenbild für den WhatsApp-Kanal.
 *
 * Gespeichert wird nichts. Bild und Text entstehen aus den Terminen, eine
 * Korrektur gehört deshalb ans Event.
 */
export default function WochenbildPage() {
  const [start, setStart] = useState(() => heuteInMuenchen())
  const [termine, setTermine] = useState<WochenbildTermin[]>([])
  const [geladenFuer, setGeladenFuer] = useState('')
  const [fehlerFuer, setFehlerFuer] = useState('')
  const [abgewaehlt, setAbgewaehlt] = useState<Set<string>>(new Set())
  const [bildStatus, setBildStatus] = useState<{ url: string; ok: boolean } | null>(null)

  useEffect(() => {
    if (!istTag(start)) return
    const abbruch = new AbortController()

    fetch(`/api/admin/wochenbild?start=${start}`, { signal: abbruch.signal })
      .then((antwort) => {
        if (!antwort.ok) throw new Error(String(antwort.status))
        return antwort.json()
      })
      .then((daten: { termine: WochenbildTermin[] }) => {
        setTermine(daten.termine)
        setGeladenFuer(start)
        setFehlerFuer('')
      })
      .catch(() => {
        if (!abbruch.signal.aborted) setFehlerFuer(start)
      })

    return () => abbruch.abort()
  }, [start])

  const gueltig = istTag(start)
  const fehler = gueltig && fehlerFuer === start
  // Beim Wechsel des Startdatums gehören die Termine kurz noch zum alten Tag.
  const aktuell = gueltig && geladenFuer === start && !fehler

  const gewaehlt = useMemo(
    () => termine.filter((termin) => !abgewaehlt.has(termin.id)),
    [termine, abgewaehlt]
  )
  const text = aktuell ? wochenbildText(gewaehlt, start) : ''
  const bildUrl =
    aktuell && gewaehlt.length > 0
      ? `/api/admin/wochenbild/bild?start=${start}&ids=${gewaehlt.map((t) => t.id).join(',')}`
      : null
  const bildFertig = bildStatus !== null && bildStatus.url === bildUrl
  const bildOk = bildFertig && bildStatus.ok

  function umschalten(id: string) {
    setAbgewaehlt((alt) => {
      const neu = new Set(alt)
      if (!neu.delete(id)) neu.add(id)
      return neu
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wochenbild"
        description="Die Termine der nächsten 14 Tage als Bild und Text für den WhatsApp-Kanal."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <AdminCard title="Termine">
            <label htmlFor="start" className="mb-1.5 block text-[13px] text-white/70">
              Ab welchem Tag?
            </label>
            <Input
              id="start"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="max-w-[200px]"
            />

            <div className="mt-5 space-y-1">
              {fehler && (
                <p role="alert" className="text-[13px] text-red-400">
                  Die Termine konnten nicht geladen werden. Bitte die Seite neu laden.
                </p>
              )}
              {!gueltig && <p className="text-[13px] text-white/50">Bitte ein Datum wählen.</p>}
              {gueltig && !aktuell && !fehler && (
                <p className="text-[13px] text-white/50">Termine werden geladen …</p>
              )}
              {aktuell && termine.length === 0 && (
                <p className="text-[13px] text-white/50">
                  In diesen 14 Tagen gibt es keine veröffentlichten Termine.
                </p>
              )}
              {aktuell &&
                termine.map((termin) => (
                  <label
                    key={termin.id}
                    className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-white/[0.04]"
                  >
                    <input
                      type="checkbox"
                      checked={!abgewaehlt.has(termin.id)}
                      onChange={() => umschalten(termin.id)}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#016dca]"
                    />
                    <span className="min-w-0">
                      <span className="block text-[14px] text-white/90">{termin.title}</span>
                      <span className="block text-[12px] text-white/50">
                        {[
                          formatEventDateRange(termin, 'de-DE'),
                          formatTimeRange(termin.time, termin.endTime),
                          termin.soldOut ? 'ausverkauft' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </label>
                ))}
            </div>

            {aktuell && gewaehlt.length > MAX_TERMINE_IM_BILD && (
              <p className="mt-4 text-[12px] leading-relaxed text-amber-400/90">
                Ins Bild passen {MAX_TERMINE_IM_BILD} Termine. Die späteren stehen dort nur als
                Hinweis, im Text stehen alle.
              </p>
            )}
          </AdminCard>

          <AdminCard title="Text" action={<CopyButton text={text} label="Text kopieren" />}>
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-white/[0.08] bg-black/40 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-white/80">
              {text || 'Kein Termin ausgewählt.'}
            </pre>
          </AdminCard>
        </div>

        <AdminCard
          title="Bild"
          className="self-start"
          action={
            bildUrl && bildOk ? (
              <a
                href={bildUrl}
                download={`pepe-dome-${start}.png`}
                className="rounded-md bg-[#016dca] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#0160b3]"
              >
                Herunterladen
              </a>
            ) : null
          }
        >
          {bildUrl ? (
            <>
              {!bildFertig && (
                <p className="mb-3 text-[13px] text-white/50">Bild wird erstellt …</p>
              )}
              {bildFertig && !bildOk && (
                <p role="alert" className="mb-3 text-[13px] text-red-400">
                  Das Bild konnte nicht erstellt werden.
                </p>
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={bildUrl}
                src={bildUrl}
                alt={`Wochenbild mit den ausgewählten Terminen (${gewaehlt.length})`}
                width={1080}
                height={1920}
                onLoad={() => setBildStatus({ url: bildUrl, ok: true })}
                onError={() => setBildStatus({ url: bildUrl, ok: false })}
                className="h-auto w-full rounded-lg border border-white/[0.08]"
              />
            </>
          ) : (
            <p className="text-[13px] text-white/50">Mindestens einen Termin auswählen.</p>
          )}
        </AdminCard>
      </div>
    </div>
  )
}
