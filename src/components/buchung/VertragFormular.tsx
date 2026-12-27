'use client'

import { useId, useState, type FormEvent } from 'react'
import { Honeypot, useBotSchutz } from '@/components/newsletter/Honeypot'
import type { Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { datumText, terminText } from '@/lib/buchung/zeit'
import { BESCHRIFTUNG, EINGABE, Erfolg, Fehler, Feld, HAKEN, KASTEN, KNOPF, WAHL } from './bausteine'
import { useSenden } from './useSenden'

type Art = 'KUENDIGUNG' | 'KUENDIGUNG_WICHTIGER_GRUND' | 'WIDERRUF'

const texte = {
  de: {
    worum: 'Was möchtest du erklären?',
    arten: {
      KUENDIGUNG: 'Kündigung',
      KUENDIGUNG_WICHTIGER_GRUND: 'Kündigung aus wichtigem Grund',
      WIDERRUF: 'Widerruf',
    } satisfies Record<Art, string>,
    name: 'Vor- und Nachname',
    email: 'E-Mail-Adresse',
    emailHinweis: 'Dorthin schicken wir die Bestätigung. Nimm am besten die Adresse, mit der du gebucht hast.',
    vertrag: 'Um welchen Vertrag geht es?',
    vertragHinweis: 'Zum Beispiel der Name des Abos oder der Karte und das Datum des Kaufs.',
    grund: 'Grund der Kündigung',
    zum: 'Kündigen zum (freiwillig)',
    zumHinweis: 'Lässt du das Feld leer, gilt der nächstmögliche Zeitpunkt.',
    kuendigen: 'Jetzt kündigen',
    widerrufen: 'Widerruf bestätigen',
    moment: 'Wird gesendet…',
    fertig: { KUENDIGUNG: 'Deine Kündigung ist eingegangen', WIDERRUF: 'Dein Widerruf ist eingegangen' },
    eingang: (zeit: string) => `Eingang: ${zeit}`,
    mail: (an: string) => `Du bekommst dazu eine Bestätigung per Mail an ${an}.`,
  },
  en: {
    worum: 'What would you like to declare?',
    arten: {
      KUENDIGUNG: 'Cancellation',
      KUENDIGUNG_WICHTIGER_GRUND: 'Cancellation for good cause',
      WIDERRUF: 'Withdrawal',
    } satisfies Record<Art, string>,
    name: 'First and last name',
    email: 'Email address',
    emailHinweis: 'We send the confirmation to this address. Ideally use the one you booked with.',
    vertrag: 'Which contract is this about?',
    vertragHinweis: 'For example the name of the membership or pass and the date of purchase.',
    grund: 'Reason for cancelling',
    zum: 'Cancel as of (optional)',
    zumHinweis: 'If you leave this empty, the earliest possible date applies.',
    kuendigen: 'Cancel now',
    widerrufen: 'Confirm withdrawal',
    moment: 'Sending…',
    fertig: { KUENDIGUNG: 'We have received your cancellation', WIDERRUF: 'We have received your withdrawal' },
    eingang: (zeit: string) => `Received: ${zeit}`,
    mail: (an: string) => `You will get a confirmation by email at ${an}.`,
  },
}

export default function VertragFormular({ lang, start }: { lang: Locale; start: Art }) {
  const t = texte[lang]
  const gruppe = useId()
  const grundId = useId()
  const [art, setArt] = useState<Art>(start)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [vertrag, setVertrag] = useState('')
  const [grund, setGrund] = useState('')
  const [zum, setZum] = useState('')
  const [eingang, setEingang] = useState<string | null>(null)
  const { honeypotProps, botFelder } = useBotSchutz()
  const { sendet, fehler, sende } = useSenden()
  const widerruf = art === 'WIDERRUF'

  function absenden(e: FormEvent) {
    e.preventDefault()
    void sende(async () => {
      const antwort = await anfrage<{ eingang: string }>('/api/vertrag', {
        sprache: lang,
        body: {
          type: art,
          name,
          email,
          contract: vertrag,
          reason: art === 'KUENDIGUNG_WICHTIGER_GRUND' ? grund : null,
          // Steht so in der Bestätigung und im Admin, deshalb ausgeschrieben.
          wantedDate: !widerruf && zum ? datumText(new Date(`${zum}T12:00:00Z`)) : null,
          website: botFelder().website,
        },
      })
      setEingang(antwort.eingang)
    })
  }

  if (eingang) {
    return (
      <Erfolg titel={t.fertig[widerruf ? 'WIDERRUF' : 'KUENDIGUNG']}>
        <p>{t.eingang(terminText(new Date(eingang), lang))}</p>
        <p>{t.mail(email)}</p>
      </Erfolg>
    )
  }

  return (
    <form onSubmit={absenden} className={`${KASTEN} relative grid gap-5 sm:p-7`}>
      <Honeypot {...honeypotProps} />
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-bold text-[var(--pepe-white)]">{t.worum}</legend>
        {(Object.keys(t.arten) as Art[]).map((a) => (
          <label key={a} className={WAHL}>
            <input type="radio" name={gruppe} checked={a === art} onChange={() => setArt(a)} className={HAKEN} />
            {t.arten[a]}
          </label>
        ))}
      </fieldset>
      <Feld
        label={t.name}
        autoComplete="name"
        required
        maxLength={100}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Feld
        label={t.email}
        hinweis={t.emailHinweis}
        type="email"
        autoComplete="email"
        required
        maxLength={200}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Feld
        label={t.vertrag}
        hinweis={t.vertragHinweis}
        required
        maxLength={200}
        value={vertrag}
        onChange={(e) => setVertrag(e.target.value)}
      />
      {art === 'KUENDIGUNG_WICHTIGER_GRUND' && (
        <div>
          <label htmlFor={grundId} className={BESCHRIFTUNG}>
            {t.grund}
          </label>
          <textarea
            id={grundId}
            required
            rows={4}
            maxLength={1000}
            value={grund}
            onChange={(e) => setGrund(e.target.value)}
            className={EINGABE}
          />
        </div>
      )}
      {!widerruf && (
        <Feld label={t.zum} hinweis={t.zumHinweis} type="date" value={zum} onChange={(e) => setZum(e.target.value)} />
      )}
      <Fehler text={fehler} />
      <button type="submit" disabled={sendet} className={KNOPF}>
        {sendet ? t.moment : widerruf ? t.widerrufen : t.kuendigen}
      </button>
    </form>
  )
}
