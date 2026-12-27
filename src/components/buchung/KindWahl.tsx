'use client'

import { useId, useState, type FormEvent } from 'react'
import type { Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { BESCHRIFTUNG, EINGABE, Fehler, Feld, HAKEN, KNOPF_TEXT, KNOPF_ZWEIT, WAHL } from './bausteine'
import type { Kind } from './typen'
import { useSenden } from './useSenden'

/** Muster für Telefonnummern, wie in src/lib/buchung/eingaben.ts. */
export const TELEFON = '[+0-9][0-9 \\/\\(\\)\\-]{5,24}'

const texte = {
  de: {
    wer: 'Für welches Kind?',
    werAlle: 'Für wen ist der Platz?',
    ich: 'Für mich',
    neuAlle: 'Für ein Kind buchen',
    neu: 'Weiteres Kind anlegen',
    intro: 'Dieses Angebot ist für Kinder. Trag dein Kind einmal ein, danach steht es hier zur Auswahl.',
    vorname: 'Vorname des Kindes',
    jahr: 'Geburtsjahr',
    waehlen: 'Bitte wählen',
    notfall: 'Telefonnummer für den Notfall',
    notfallHinweis: 'Unter dieser Nummer erreichen wir dich während des Kurses.',
    speichern: 'Kind speichern',
    moment: 'Einen Moment…',
  },
  en: {
    wer: 'Which child is this for?',
    werAlle: 'Who is this place for?',
    ich: 'For me',
    neuAlle: 'Book for a child',
    neu: 'Add another child',
    intro: 'This offer is for children. Enter your child once, then you can select them here.',
    vorname: "Child's first name",
    jahr: 'Year of birth',
    waehlen: 'Please choose',
    notfall: 'Emergency phone number',
    notfallHinweis: 'We use this number to reach you during the class.',
    speichern: 'Save child',
    moment: 'One moment…',
  },
}

export function KindFormular({
  lang,
  notfall,
  onAngelegt,
}: {
  lang: Locale
  /** Schon hinterlegte Nummer, damit man sie nicht noch einmal tippt. */
  notfall?: string | null
  onAngelegt: (id: string) => unknown
}) {
  const t = texte[lang]
  const jahrId = useId()
  const [firstName, setFirstName] = useState('')
  const [jahr, setJahr] = useState('')
  const [telefon, setTelefon] = useState(notfall ?? '')
  const { sendet, fehler, sende } = useSenden()
  const heuer = new Date().getFullYear()

  function absenden(e: FormEvent) {
    e.preventDefault()
    void sende(async () => {
      const { id } = await anfrage<{ id: string }>('/api/konto/kinder', {
        sprache: lang,
        body: { firstName, birthYear: Number(jahr), emergencyPhone: telefon },
      })
      await onAngelegt(id)
    })
  }

  return (
    <form onSubmit={absenden} className="grid gap-4">
      <Feld
        label={t.vorname}
        required
        maxLength={60}
        autoComplete="off"
        value={firstName}
        onChange={(e) => setFirstName(e.target.value)}
      />
      <div>
        <label htmlFor={jahrId} className={BESCHRIFTUNG}>
          {t.jahr}
        </label>
        <select id={jahrId} required value={jahr} onChange={(e) => setJahr(e.target.value)} className={EINGABE}>
          <option value="">{t.waehlen}</option>
          {Array.from({ length: 19 }, (_, i) => heuer - i).map((j) => (
            <option key={j} value={j}>
              {j}
            </option>
          ))}
        </select>
      </div>
      <Feld
        label={t.notfall}
        hinweis={t.notfallHinweis}
        type="tel"
        autoComplete="tel"
        required
        pattern={TELEFON}
        value={telefon}
        onChange={(e) => setTelefon(e.target.value)}
      />
      <Fehler text={fehler} />
      <button type="submit" disabled={sendet} className={KNOPF_ZWEIT}>
        {sendet ? t.moment : t.speichern}
      </button>
    </form>
  )
}

/**
 * Kind auswählen oder anlegen. `onWahl` bekommt auch das neu angelegte Kind.
 * Mit `auchIch` steht die angemeldete Person selbst mit zur Wahl, dann mit null.
 */
export function KindWahl({
  lang,
  kinder,
  kind,
  gesperrt = false,
  auchIch = false,
  onWahl,
}: {
  lang: Locale
  kinder: Kind[]
  kind: string | null
  gesperrt?: boolean
  auchIch?: boolean
  onWahl: (id: string | null) => unknown
}) {
  const t = texte[lang]
  const name = useId()
  const [neu, setNeu] = useState(false)

  if (kinder.length === 0 && !auchIch) {
    return (
      <div className="grid gap-4">
        <p>{t.intro}</p>
        <KindFormular lang={lang} onAngelegt={onWahl} />
      </div>
    )
  }
  return (
    <div className="grid gap-2">
      <fieldset disabled={gesperrt} className="grid gap-2">
        <legend className="mb-2 font-bold text-[var(--pepe-white)]">{auchIch ? t.werAlle : t.wer}</legend>
        {auchIch && (
          <label className={WAHL}>
            <input
              type="radio"
              name={name}
              checked={kind === null}
              onChange={() => void onWahl(null)}
              className={HAKEN}
            />
            <span>{t.ich}</span>
          </label>
        )}
        {kinder.map((k) => (
          <label key={k.id} className={WAHL}>
            <input
              type="radio"
              name={name}
              checked={k.id === kind}
              onChange={() => void onWahl(k.id)}
              className={HAKEN}
            />
            <span className="min-w-0 break-words">
              {k.firstName} ({k.birthYear})
            </span>
          </label>
        ))}
      </fieldset>
      {neu ? (
        <KindFormular
          lang={lang}
          onAngelegt={async (id) => {
            await onWahl(id)
            setNeu(false)
          }}
        />
      ) : (
        <button type="button" disabled={gesperrt} onClick={() => setNeu(true)} className={KNOPF_TEXT}>
          {auchIch && kinder.length === 0 ? t.neuAlle : t.neu}
        </button>
      )}
    </div>
  )
}
