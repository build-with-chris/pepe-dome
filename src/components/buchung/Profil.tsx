'use client'

import { useState, type FormEvent } from 'react'
import type { Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { Fehler, Feld, HAKEN, KNOPF_ZWEIT } from './bausteine'
import { TELEFON } from './KindWahl'
import type { Konto } from './typen'
import { useSenden } from './useSenden'

const texte = {
  de: {
    email: 'E-Mail-Adresse',
    name: 'Vor- und Nachname',
    telefon: 'Telefon (freiwillig)',
    notfall: 'Telefonnummer für den Notfall',
    erinnerung: 'Erinnere mich per Mail an gebuchte Kurse',
    speichern: 'Speichern',
    moment: 'Einen Moment…',
    gespeichert: 'Gespeichert.',
  },
  en: {
    email: 'Email address',
    name: 'First and last name',
    telefon: 'Phone (optional)',
    notfall: 'Emergency phone number',
    erinnerung: 'Remind me by email about booked classes',
    speichern: 'Save',
    moment: 'One moment…',
    gespeichert: 'Saved.',
  },
}

export default function Profil({ lang, konto, onNeu }: { lang: Locale; konto: Konto; onNeu: () => Promise<void> }) {
  const t = texte[lang]
  const { kunde } = konto
  const mitKindern = konto.kinder.length > 0
  const [name, setName] = useState(kunde.name)
  const [telefon, setTelefon] = useState(kunde.phone ?? '')
  const [notfall, setNotfall] = useState(kunde.emergencyPhone ?? '')
  const [erinnerung, setErinnerung] = useState(kunde.reminders)
  const [gespeichert, setGespeichert] = useState(false)
  const { sendet, fehler, sende } = useSenden()

  function absenden(e: FormEvent) {
    e.preventDefault()
    setGespeichert(false)
    void sende(async () => {
      await anfrage('/api/konto', {
        method: 'PATCH',
        sprache: lang,
        body: {
          name,
          phone: telefon.trim() || null,
          ...(mitKindern ? { emergencyPhone: notfall } : {}),
          reminders: erinnerung,
        },
      })
      setGespeichert(true)
      await onNeu()
    })
  }

  return (
    <form onSubmit={absenden} onChange={() => setGespeichert(false)} className="grid gap-4">
      <p className="break-words">
        {t.email}: <span className="text-[var(--pepe-white)]">{kunde.email}</span>
      </p>
      <Feld
        label={t.name}
        autoComplete="name"
        required
        maxLength={100}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Feld
        label={t.telefon}
        type="tel"
        autoComplete="tel"
        pattern={TELEFON}
        value={telefon}
        onChange={(e) => setTelefon(e.target.value)}
      />
      {mitKindern && (
        <Feld
          label={t.notfall}
          type="tel"
          required
          pattern={TELEFON}
          value={notfall}
          onChange={(e) => setNotfall(e.target.value)}
        />
      )}
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={erinnerung}
          onChange={(e) => setErinnerung(e.target.checked)}
          className={HAKEN}
        />
        {t.erinnerung}
      </label>
      <Fehler text={fehler} />
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={sendet} className={KNOPF_ZWEIT}>
          {sendet ? t.moment : t.speichern}
        </button>
        <p role="status">{gespeichert && t.gespeichert}</p>
      </div>
    </form>
  )
}
