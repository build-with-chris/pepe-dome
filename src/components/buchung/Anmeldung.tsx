'use client'

/**
 * Anmelden mit Code aus der Mail, beim ersten Mal mit Namen. Wird im
 * Buchungsdialog und auf der Kontoseite benutzt.
 */

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Honeypot, useBotSchutz } from '@/components/newsletter/Honeypot'
import { localizedHref, type Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { Fehler, Feld, KNOPF, KNOPF_TEXT, LINK } from './bausteine'
import { useSenden } from './useSenden'

const texte = {
  de: {
    einleitung:
      'Wir schicken dir einen Code per Mail, ein Passwort brauchst du nicht. Beim ersten Mal entsteht dabei dein Konto.',
    datenschutz: 'Was wir speichern, steht in der ',
    datenschutzLink: 'Datenschutzerklärung',
    email: 'Deine E-Mail-Adresse',
    anfordern: 'Code schicken',
    unterwegs: (an: string) => `Der Code ist unterwegs an ${an}. Schau auch im Spam-Ordner nach.`,
    nochmal: 'Ein neuer Code ist unterwegs. Bitte nimm den aus der letzten Mail.',
    code: 'Code aus der Mail',
    pruefen: 'Anmelden',
    neuerCode: 'Neuen Code schicken',
    andere: 'Andere Adresse verwenden',
    nameIntro: 'Du bist zum ersten Mal hier. Wie heißt du?',
    name: 'Vor- und Nachname',
    weiter: 'Weiter',
    moment: 'Einen Moment…',
  },
  en: {
    einleitung: 'We send you a code by email, you do not need a password. Your account is created the first time.',
    datenschutz: 'You can read what we store in the ',
    datenschutzLink: 'privacy policy',
    email: 'Your email address',
    anfordern: 'Send code',
    unterwegs: (an: string) => `The code is on its way to ${an}. Please check your spam folder too.`,
    nochmal: 'A new code is on its way. Please use the one from the latest email.',
    code: 'Code from the email',
    pruefen: 'Sign in',
    neuerCode: 'Send a new code',
    andere: 'Use a different address',
    nameIntro: 'This is your first time here. What is your name?',
    name: 'First and last name',
    weiter: 'Continue',
    moment: 'One moment…',
  },
}

export default function Anmeldung({
  lang,
  start = 'mail',
  onFertig,
}: {
  lang: Locale
  /** `name`, wenn die Anmeldung steht und nur noch der Name fehlt. */
  start?: 'mail' | 'name'
  onFertig: () => unknown
}) {
  const t = texte[lang]
  const [schritt, setSchritt] = useState<'mail' | 'code' | 'name'>(start)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [erneut, setErneut] = useState(false)
  const { honeypotProps, botFelder } = useBotSchutz()
  const { sendet, fehler, setFehler, sende } = useSenden()

  const fordereAn = () => anfrage('/api/konto/code', { sprache: lang, body: { email, ...botFelder() } })

  function absenden(e: FormEvent) {
    e.preventDefault()
    void sende(async () => {
      if (schritt === 'mail') {
        await fordereAn()
        setErneut(false)
        setSchritt('code')
      } else if (schritt === 'code') {
        const { neu } = await anfrage<{ neu: boolean }>('/api/konto/anmelden', {
          sprache: lang,
          body: { email, code },
        })
        if (neu) setSchritt('name')
        else await onFertig()
      } else {
        await anfrage('/api/konto', { method: 'PATCH', sprache: lang, body: { name, locale: lang } })
        await onFertig()
      }
    })
  }

  return (
    <form onSubmit={absenden} className="relative grid gap-4">
      <Honeypot {...honeypotProps} />
      {schritt === 'mail' && (
        <>
          <p>{t.einleitung}</p>
          <Feld
            key="email"
            label={t.email}
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={200}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <p className="text-sm text-[var(--pepe-t64)]">
            {t.datenschutz}
            <Link href={localizedHref(lang, '/datenschutz')} target="_blank" className={LINK}>
              {t.datenschutzLink}
            </Link>
            .
          </p>
        </>
      )}
      {schritt === 'code' && (
        <>
          <p role="status">{erneut ? t.nochmal : t.unterwegs(email)}</p>
          <Feld
            key="code"
            label={t.code}
            name="code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6,10}"
            required
            autoFocus
            value={code}
            // Beim Einfügen kommen oft Leerzeichen mit.
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))}
          />
        </>
      )}
      {schritt === 'name' && (
        <>
          <p>{t.nameIntro}</p>
          <Feld
            key="name"
            label={t.name}
            name="name"
            autoComplete="name"
            required
            autoFocus
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </>
      )}
      <Fehler text={fehler} />
      <button type="submit" disabled={sendet} className={KNOPF}>
        {sendet ? t.moment : schritt === 'mail' ? t.anfordern : schritt === 'code' ? t.pruefen : t.weiter}
      </button>
      {schritt === 'code' && (
        <div className="flex flex-wrap gap-x-6">
          <button
            type="button"
            disabled={sendet}
            onClick={() =>
              sende(async () => {
                await fordereAn()
                setCode('')
                setErneut(true)
              })
            }
            className={KNOPF_TEXT}
          >
            {t.neuerCode}
          </button>
          <button
            type="button"
            disabled={sendet}
            onClick={() => {
              setFehler(null)
              setCode('')
              setSchritt('mail')
            }}
            className={KNOPF_TEXT}
          >
            {t.andere}
          </button>
        </div>
      )}
    </form>
  )
}
