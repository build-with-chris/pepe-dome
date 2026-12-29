'use client'

/**
 * Teilnehmerliste für den laufenden Kurs. Angezeigt wird immer nur, was der
 * Server bestätigt hat, auch wenn das bei schlechtem Netz länger dauert.
 */

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { anfrage, AnfrageFehler } from '@/lib/buchung/anfrage'
import type { Teilnehmer, TerminDetail } from '@/lib/buchung/trainerbereich'
import { berlinUhrzeit, datumText } from '@/lib/buchung/zeit'
import GastFormular from './GastFormular'
import TeilnehmerZeile from './TeilnehmerZeile'
import TerminAktionen from './TerminAktionen'

const NEU_LADEN_MS = 30_000

function beobachteNetz(melde: () => void) {
  window.addEventListener('online', melde)
  window.addEventListener('offline', melde)
  return () => {
    window.removeEventListener('online', melde)
    window.removeEventListener('offline', melde)
  }
}

const istOffline = (e: unknown) => e instanceof AnfrageFehler && e.code === 'OFFLINE'

export default function Teilnehmerliste({ start }: { start: TerminDetail }) {
  const [termin, setTermin] = useState(start)
  const [unterbrochen, setUnterbrochen] = useState(false)
  const [ladeFehler, setLadeFehler] = useState<string | null>(null)
  const netz = useSyncExternalStore(
    beobachteNetz,
    () => navigator.onLine,
    () => true
  )
  // Eine Liste, die vor einer Änderung angefragt wurde, würde den neuen Stand
  // überschreiben. Jede Anfrage bekommt deshalb eine Nummer, nur die letzte
  // zählt, und solange etwas gespeichert wird, gar keine.
  const nummer = useRef(0)
  const speichernd = useRef(0)

  const laden = useCallback(async () => {
    const meine = ++nummer.current
    try {
      const neu = await anfrage<TerminDetail>(`/api/trainer/termine/${start.id}`)
      setUnterbrochen(false)
      setLadeFehler(null)
      if (meine === nummer.current && speichernd.current === 0) setTermin(neu)
    } catch (e) {
      if (istOffline(e)) setUnterbrochen(true)
      else setLadeFehler(e instanceof Error ? e.message : 'Bitte lade die Seite neu.')
    }
  }, [start.id])

  useEffect(() => {
    const wennSichtbar = () => {
      if (document.visibilityState === 'visible') void laden()
    }
    const takt = setInterval(wennSichtbar, NEU_LADEN_MS)
    document.addEventListener('visibilitychange', wennSichtbar)
    window.addEventListener('online', wennSichtbar)
    return () => {
      clearInterval(takt)
      document.removeEventListener('visibilitychange', wennSichtbar)
      window.removeEventListener('online', wennSichtbar)
    }
  }, [laden])

  /** Speichert, übernimmt die Antwort über `uebernimm` und lädt danach neu. */
  async function speichere<T>(url: string, body: unknown, uebernimm?: (antwort: T) => void): Promise<T> {
    nummer.current += 1
    speichernd.current += 1
    try {
      const antwort = await anfrage<T>(url, { body })
      setUnterbrochen(false)
      uebernimm?.(antwort)
      return antwort
    } catch (e) {
      if (istOffline(e)) setUnterbrochen(true)
      throw e
    } finally {
      speichernd.current -= 1
      void laden()
    }
  }

  const aendere = (id: string, was: 'anwesenheit' | 'partner' | 'bezahlt', body: unknown) =>
    speichere<Teilnehmer>(`/api/trainer/buchungen/${id}/${was}`, body, (neu) =>
      setTermin((alt) => ({ ...alt, teilnehmer: alt.teilnehmer.map((t) => (t.id === neu.id ? neu : t)) }))
    )

  const beginn = new Date(termin.beginn)
  const da = termin.teilnehmer.filter((t) => t.anwesenheit === 'ANWESEND').length

  return (
    <>
      {(!netz || unterbrochen) && (
        <p role="alert" className="sticky top-0 z-10 -mx-4 mb-4 bg-amber-300 px-4 py-3 text-base font-semibold text-black">
          Keine Verbindung. Änderungen werden nicht gespeichert.
        </p>
      )}

      <Link
        href="/trainer"
        className="inline-flex min-h-11 items-center text-base text-pepe-accent-text underline underline-offset-4"
      >
        Alle Kurse
      </Link>
      <h1 className="mt-2 text-2xl font-semibold text-white">{termin.kurs}</h1>
      <p className="mt-1 text-base text-white/80">
        {datumText(beginn, 'de', true)}, {berlinUhrzeit(beginn)} bis {berlinUhrzeit(new Date(termin.ende))} Uhr
      </p>
      {termin.trainer && <p className="text-base text-white/60">{termin.trainer}</p>}
      {termin.hinweis && <p className="mt-2 text-base text-white/80">Hinweis: {termin.hinweis}</p>}

      <p className="mt-4 text-lg font-medium text-white">
        {termin.angemeldet} von {termin.plaetze} angemeldet, {da} da
      </p>
      {termin.gehalten > 0 && (
        <p className="text-sm text-white/70">
          {termin.gehalten === 1 ? '1 weiterer Platz ist' : `${termin.gehalten} weitere Plätze sind`} gerade für eine
          Zahlung oder die Warteliste freigehalten.
        </p>
      )}
      {termin.warteliste > 0 && <p className="text-sm text-white/70">{termin.warteliste} auf der Warteliste</p>}
      <p className="text-sm text-white/60">Stand {berlinUhrzeit(new Date(termin.geladen))} Uhr</p>

      <TerminAktionen termin={termin} />

      {ladeFehler && (
        <p role="alert" className="mt-4 rounded-lg border border-red-400/50 bg-red-500/10 p-3 text-base text-red-100">
          Die Liste konnte nicht neu geladen werden. {ladeFehler}
        </p>
      )}
      {termin.abgesagt ? (
        <p className="mt-4 rounded-lg border border-red-400/50 bg-red-500/10 p-3 text-base text-red-100">
          Dieser Termin ist abgesagt. Hier lässt sich nichts mehr eintragen.
        </p>
      ) : (
        termin.zuFrueh &&
        termin.darfAendern && (
          <p className="mt-4 rounded-lg border border-white/20 bg-white/[0.04] p-3 text-base text-white/80">
            Die Anwesenheit kannst du erst am Kurstag eintragen, also ab {datumText(beginn, 'de', true)}.
          </p>
        )
      )}

      {termin.teilnehmer.length === 0 ? (
        <p className="mt-6 text-base text-white/70">Noch niemand angemeldet.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {termin.teilnehmer.map((t) => (
            <TeilnehmerZeile
              key={t.id}
              teilnehmer={t}
              darfAendern={termin.darfAendern && !termin.abgesagt}
              zuFrueh={termin.zuFrueh}
              aendere={aendere}
            />
          ))}
        </ul>
      )}

      {termin.gastMoeglich && (
        <GastFormular
          angemeldet={termin.angemeldet}
          plaetze={termin.plaetze}
          darfUeberbuchen={termin.darfUeberbuchen}
          eintragen={(gast) => speichere<{ id: string }>(`/api/trainer/termine/${termin.id}/gast`, gast)}
        />
      )}
    </>
  )
}
