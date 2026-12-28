'use client'

/** Lädt das Konto, zeigt sonst die Anmeldung und wartet nach einem Kauf auf die Zahlung. */

import { useCallback, useEffect, useState } from 'react'
import type { Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { terminText } from '@/lib/buchung/zeit'
import { kursText } from '@/lib/kurse-en'
import Anmeldung from './Anmeldung'
import { Erfolg, Fehler, KASTEN, KNOPF_ZWEIT } from './bausteine'
import KontoInhalt from './KontoInhalt'
import type { Konto } from './typen'

/** Zehnmal alle zwei Sekunden, also rund 20 Sekunden. */
const VERSUCHE = 10
const PAUSE_MS = 2000

const texte = {
  de: {
    laedt: 'Dein Konto wird geladen…',
    nochmal: 'Noch einmal versuchen',
    anmelden: 'Anmelden',
    pruefung: 'Danke. Wir prüfen gerade deine Zahlung. Das dauert meist nur ein paar Sekunden.',
    offen:
      'Deine Zahlung ist bei uns noch nicht bestätigt. Das kann ein paar Minuten dauern. Bitte bezahl nicht noch einmal, sondern schau gleich wieder hier nach.',
    gebucht: 'Bezahlt. Dein Platz ist gebucht',
    gebuchtText: 'Die Bestätigung kommt auch per Mail.',
    kalender: 'Kalenderdatei laden',
    kauf: 'Deine Zahlung ist da',
    kaufText: 'Was du gekauft hast, findest du hier in deinem Konto.',
    erstattet: 'Deine Zahlung wurde erstattet',
    erstattetText: 'Wenn du Fragen dazu hast, schreib uns an info@pepe-dome.de.',
    abo: 'Dein Abo läuft',
    aboText: 'Du kannst ab jetzt damit buchen.',
  },
  en: {
    laedt: 'Loading your account…',
    nochmal: 'Try again',
    anmelden: 'Sign in',
    pruefung: 'Thank you. We are checking your payment. This usually takes only a few seconds.',
    offen:
      'Your payment has not been confirmed yet. This can take a few minutes. Please do not pay again, just check back here shortly.',
    gebucht: 'Paid. Your place is booked',
    gebuchtText: 'We will also send you a confirmation by email.',
    kalender: 'Download calendar file',
    kauf: 'We have received your payment',
    kaufText: 'You can find your purchase here in your account.',
    erstattet: 'Your payment has been refunded',
    erstattetText: 'If you have any questions, write to us at info@pepe-dome.de.',
    abo: 'Your membership is active',
    aboText: 'You can use it to book from now on.',
  },
}

type Antwort = { email: string; konto: Konto | null } | null

export default function KontoSeite({
  lang,
  kauf,
  abo,
}: {
  lang: Locale
  /** Ids aus der Adresse, wenn jemand von der Bezahlseite zurückkommt. */
  kauf: string | null
  abo: string | null
}) {
  const t = texte[lang]
  const [antwort, setAntwort] = useState<Antwort | undefined>(undefined)
  const [fehler, setFehler] = useState<string | null>(null)
  const [versuche, setVersuche] = useState(0)

  const lade = useCallback(async () => {
    try {
      setAntwort(await anfrage<Antwort>('/api/konto', { sprache: lang }))
      setFehler(null)
    } catch (e) {
      setFehler((e as Error).message)
    }
  }, [lang])
  useEffect(() => {
    void lade()
  }, [lade])

  const konto = antwort?.konto ?? null
  const zahlung = konto?.zahlungen.find((z) => z.id === kauf)
  const platz = zahlung?.buchungId ? konto?.kommend.find((b) => b.id === zahlung.buchungId) : undefined
  const aboLaeuft = Boolean(konto?.abos.some((a) => a.id === abo && a.status === 'AKTIV'))
  const da = Boolean(zahlung) || aboLaeuft
  const wartet = Boolean(konto && (kauf || abo) && !da)

  useEffect(() => {
    if (!wartet || versuche >= VERSUCHE) return
    const uhr = setTimeout(async () => {
      await lade()
      setVersuche((n) => n + 1)
    }, PAUSE_MS)
    return () => clearTimeout(uhr)
  }, [wartet, versuche, lade])

  // Ist die Zahlung da, soll ein Neuladen sie nicht noch einmal melden.
  useEffect(() => {
    if (da) window.history.replaceState(null, '', window.location.pathname)
  }, [da])

  if (antwort === undefined) {
    return fehler ? (
      <div className="grid justify-items-start gap-4">
        <Fehler text={fehler} />
        <button type="button" onClick={() => void lade()} className={KNOPF_ZWEIT}>
          {t.nochmal}
        </button>
      </div>
    ) : (
      <p role="status" className="text-[var(--pepe-t80)]">
        {t.laedt}
      </p>
    )
  }

  if (!konto) {
    return (
      <div className={`${KASTEN} mx-auto max-w-[32rem] text-[var(--pepe-t80)] sm:p-7`}>
        <h2 className="mb-4 text-xl font-bold text-[var(--pepe-white)]">{t.anmelden}</h2>
        <Anmeldung lang={lang} start={antwort ? 'name' : 'mail'} onFertig={lade} />
      </div>
    )
  }

  return (
    <div className="grid gap-10 text-[var(--pepe-t80)]">
      {zahlung && platz && (
        <Erfolg titel={t.gebucht}>
          <p className="font-semibold text-[var(--pepe-white)]">
            {kursText(platz.kurs, lang)}, {terminText(new Date(platz.beginn), lang)}
          </p>
          <p>{t.gebuchtText}</p>
          <div className="mt-2">
            <a href={`/api/buchung/buchungen/${platz.id}/kalender`} className={KNOPF_ZWEIT}>
              {t.kalender}
            </a>
          </div>
        </Erfolg>
      )}
      {zahlung && !platz && (
        <Erfolg titel={zahlung.status === 'ERSTATTET' ? t.erstattet : t.kauf}>
          <p>{zahlung.status === 'ERSTATTET' ? t.erstattetText : t.kaufText}</p>
        </Erfolg>
      )}
      {aboLaeuft && (
        <Erfolg titel={t.abo}>
          <p>{t.aboText}</p>
        </Erfolg>
      )}
      {wartet && (
        <div role="status" className={`${KASTEN} grid justify-items-start gap-4`}>
          <p>{versuche < VERSUCHE ? t.pruefung : t.offen}</p>
          {versuche >= VERSUCHE && (
            <button type="button" onClick={() => setVersuche(0)} className={KNOPF_ZWEIT}>
              {t.nochmal}
            </button>
          )}
        </div>
      )}
      <Fehler text={fehler} />
      <KontoInhalt lang={lang} konto={konto} onNeu={lade} />
    </div>
  )
}
