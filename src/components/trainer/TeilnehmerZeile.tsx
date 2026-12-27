'use client'

import { useState } from 'react'
import type { Teilnehmer } from '@/lib/buchung/trainerbereich'
import { euro } from '@/lib/gutscheine/pakete'

type Anwesenheit = Teilnehmer['anwesenheit']

const ANWESENHEIT: Record<Anwesenheit, string> = {
  OFFEN: 'noch offen',
  ANWESEND: 'da',
  NICHT_ERSCHIENEN: 'nicht da',
}

const PARTNER_STATUS: Record<NonNullable<Teilnehmer['partner']>['status'], string> = {
  AUSSTEHEND: 'Check-in noch nicht geprüft',
  BILDSCHIRM_GESEHEN: 'Check-in-Bildschirm gesehen',
  VOM_PARTNER_BESTAETIGT: 'Vom Partner bestätigt',
  FEHLGESCHLAGEN: 'Check-in beim Partner fehlgeschlagen',
}

const KNOPF =
  'min-h-14 rounded-lg border-2 px-3 text-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
const KNOPF_KLEIN =
  'min-h-11 rounded-lg border px-4 text-base font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50'
const RUHIG = 'border-white/30 text-white hover:bg-white/10'

export default function TeilnehmerZeile({
  teilnehmer: t,
  darfAendern,
  zuFrueh,
  aendere,
}: {
  teilnehmer: Teilnehmer
  darfAendern: boolean
  zuFrueh: boolean
  aendere: (id: string, was: 'anwesenheit' | 'partner' | 'bezahlt', body: unknown) => Promise<Teilnehmer>
}) {
  const [laeuft, setLaeuft] = useState(false)
  const [gespeichert, setGespeichert] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)

  async function sende(was: 'anwesenheit' | 'partner' | 'bezahlt', body: unknown) {
    setLaeuft(true)
    setGespeichert(false)
    setFehler(null)
    try {
      await aendere(t.id, was, body)
      setGespeichert(true)
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
    } finally {
      setLaeuft(false)
    }
  }

  const anwesenheitsKnopf = (wert: Anwesenheit, text: string, aktivFarbe: string) => {
    const aktiv = t.anwesenheit === wert
    return (
      <button
        type="button"
        aria-pressed={aktiv}
        aria-label={`${t.name}: ${text}`}
        disabled={laeuft || zuFrueh}
        onClick={() => sende('anwesenheit', { anwesenheit: aktiv ? 'OFFEN' : wert })}
        className={`${KNOPF} ${aktiv ? aktivFarbe : RUHIG}`}
      >
        {aktiv && <span aria-hidden="true">✓ </span>}
        {text}
      </button>
    )
  }

  const karte =
    t.karteFrei === null
      ? null
      : t.anwesenheit === 'ANWESEND'
        ? `1 Einheit entwertet, noch ${t.karteFrei} frei.`
        : `Auf der Karte noch ${t.karteFrei} frei.`

  return (
    <li className="rounded-xl border border-white/[0.12] bg-white/[0.03] p-4">
      <h2 className="break-words text-xl font-semibold text-white">
        {t.name}
        {t.kind?.alter != null && <span className="font-normal text-white/70">, etwa {t.kind.alter} Jahre</span>}
      </h2>
      {t.kind && (
        <div className="mt-1 text-base text-white/80">
          {t.kind.eltern && <p>Elternteil: {t.kind.eltern}</p>}
          {t.kind.notfall ? (
            <p>
              Notfallnummer:{' '}
              <a
                href={`tel:${t.kind.notfall.replace(/[^+\d]/g, '')}`}
                className="inline-flex min-h-11 items-center font-semibold text-pepe-accent-text underline underline-offset-4"
              >
                {t.kind.notfall}
              </a>
            </p>
          ) : (
            <p className="text-amber-200">Keine Notfallnummer hinterlegt</p>
          )}
        </div>
      )}
      <ul aria-label="Buchungsart" className="mt-2 flex flex-wrap gap-2">
        {t.marken.map((m) => (
          <li key={m} className="rounded-md border border-white/20 px-2 py-0.5 text-sm text-white/80">
            {m}
          </li>
        ))}
      </ul>

      {darfAendern ? (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {anwesenheitsKnopf('ANWESEND', 'Da', 'border-emerald-300 bg-emerald-300 text-black')}
          {anwesenheitsKnopf('NICHT_ERSCHIENEN', 'Nicht da', 'border-amber-200 bg-amber-200 text-black')}
        </div>
      ) : (
        <p className="mt-3 text-base text-white/80">Anwesenheit: {ANWESENHEIT[t.anwesenheit]}</p>
      )}

      <p role="status" className="mt-2 min-h-6 text-base text-white/80">
        {laeuft ? 'Wird gespeichert.' : [gespeichert && 'Gespeichert.', karte].filter(Boolean).join(' ')}
      </p>
      {fehler && (
        <p role="alert" className="mt-1 text-base font-medium text-red-300">
          {fehler}
        </p>
      )}

      {t.vorOrt && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <p className="text-base text-white">
            {t.vorOrt.bezahlt ? 'Vor Ort bezahlt' : 'Vor Ort bezahlen'}: {euro(t.vorOrt.betragCent)}
          </p>
          {darfAendern && (
            <button
              type="button"
              disabled={laeuft}
              aria-label={`${t.name}: ${t.vorOrt.bezahlt ? 'Zahlung zurücknehmen' : 'Bezahlt'}`}
              onClick={() => sende('bezahlt', { bezahlt: !t.vorOrt?.bezahlt })}
              className={`${KNOPF_KLEIN} ${RUHIG}`}
            >
              {t.vorOrt.bezahlt ? 'Zahlung zurücknehmen' : 'Bezahlt'}
            </button>
          )}
        </div>
      )}

      {t.partner && (
        <div className="mt-3 border-t border-white/10 pt-3">
          <p className="text-base text-white">{PARTNER_STATUS[t.partner.status]}</p>
          {t.partner.status !== 'VOM_PARTNER_BESTAETIGT' && (
            <>
              <p className="mt-1 text-sm text-white/70">
                {t.partner.name} zahlt nur, wenn der Gast selbst in der App eincheckt. Dein Vermerk hier ersetzt das
                nicht.
              </p>
              {darfAendern && (
                <button
                  type="button"
                  disabled={laeuft}
                  aria-pressed={t.partner.status === 'BILDSCHIRM_GESEHEN'}
                  aria-label={`${t.name}: Check-in-Bildschirm gesehen`}
                  onClick={() =>
                    sende('partner', {
                      status: t.partner?.status === 'BILDSCHIRM_GESEHEN' ? 'AUSSTEHEND' : 'BILDSCHIRM_GESEHEN',
                    })
                  }
                  className={`${KNOPF_KLEIN} mt-3 ${
                    t.partner.status === 'BILDSCHIRM_GESEHEN' ? 'border-emerald-300 bg-emerald-300 text-black' : RUHIG
                  }`}
                >
                  {t.partner.status === 'BILDSCHIRM_GESEHEN' && <span aria-hidden="true">✓ </span>}
                  Check-in-Bildschirm gesehen
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  )
}
