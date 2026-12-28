'use client'

import { useId, useState, type FormEvent } from 'react'
import type { Locale } from '@/i18n/config'
import type { Tarif } from '@/lib/buchung/tarife'
import { terminText } from '@/lib/buchung/zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { kursText } from '@/lib/kurse-en'
import { EVERSPORTS_UEBERSICHT } from '@/lib/eversports'
import { AgbHaken, HAKEN, KNOPF, KNOPF_ZWEIT, LINK, WAHL } from './bausteine'
import type { TerminAntwort } from './typen'

const texte = {
  de: {
    wie: 'Wie möchtest du bezahlen?',
    ABO: 'Mit deinem Abo',
    KARTE: 'Mit deiner Mehrfachkarte',
    ONLINE: 'Jetzt online bezahlen',
    VOR_ORT: 'Vor Ort bezahlen',
    onlineArten: 'PayPal, Karte oder Apple Pay',
    kostenlos: 'Kostenlos',
    unbegrenzt: 'ohne Begrenzung',
    aboFrei: (n: number) => (n === 1 ? 'noch 1 Buchung in diesem Monat' : `noch ${n} Buchungen in diesem Monat`),
    karteFrei: (n: number) => `noch ${n} frei`,
    keine: 'Diesen Kurs buchst du zurzeit noch über Eversports. Bei Fragen schreib uns an',
    eversports: 'Bei Eversports buchen',
    neuesFenster: 'öffnet eine andere Website',
    absageBis: (bis: string) => `Du kannst bis ${bis} kostenlos absagen.`,
    fristVorbei: 'Die Frist für eine kostenlose Absage ist schon vorbei. Buch bitte nur, wenn du sicher kommst.',
    keinGeld: 'Sagst du ab, bekommst du dein Geld nicht zurück.',
    summe: 'Gesamtbetrag',
    zahlen: 'Zahlungspflichtig buchen',
    buchen: 'Platz buchen',
    moment: 'Einen Moment…',
  },
  en: {
    wie: 'How would you like to pay?',
    ABO: 'With your membership',
    KARTE: 'With your class pass',
    ONLINE: 'Pay online now',
    VOR_ORT: 'Pay on site',
    onlineArten: 'PayPal, card or Apple Pay',
    kostenlos: 'Free',
    unbegrenzt: 'unlimited',
    aboFrei: (n: number) => (n === 1 ? '1 booking left this month' : `${n} bookings left this month`),
    karteFrei: (n: number) => (n === 1 ? '1 credit left' : `${n} credits left`),
    keine: 'For now, this class is still booked via Eversports. If you have questions, write to us at',
    eversports: 'Book on Eversports',
    neuesFenster: 'opens another website',
    absageBis: (bis: string) => `You can cancel free of charge until ${bis}.`,
    fristVorbei: 'The free cancellation period is already over. Please only book if you are sure you will come.',
    keinGeld: 'If you cancel, you will not get your money back.',
    summe: 'Total',
    zahlen: 'Book and pay',
    buchen: 'Book place',
    moment: 'One moment…',
  },
}

const schluessel = (t: Tarif) => `${t.art}:${t.id}`

/** Ohne Einzelpreis lässt sich ein Kurs hier noch nicht buchen, etwa der Kinderkurs. */
export function NochBeiEversports({ lang }: { lang: Locale }) {
  const t = texte[lang]
  return (
    <div className="grid justify-items-start gap-4">
      <p>
        {t.keine}{' '}
        <a href="mailto:info@pepe-dome.de" className={LINK}>
          info@pepe-dome.de
        </a>
        .
      </p>
      <a href={EVERSPORTS_UEBERSICHT} target="_blank" rel="noopener noreferrer" className={KNOPF_ZWEIT}>
        {t.eversports} <span aria-hidden="true">↗</span>
        <span className="sr-only">, {t.neuesFenster}</span>
      </a>
    </div>
  )
}

/** Bezahlart, Zustimmung und Knopf. Gesendet wird im Dialog darüber. */
export default function BuchenFormular({
  lang,
  termin,
  sendet,
  onBuche,
}: {
  lang: Locale
  termin: TerminAntwort['termin']
  sendet: boolean
  onBuche: (tarif: Tarif) => void
}) {
  const t = texte[lang]
  const name = useId()
  const [wahl, setWahl] = useState('')
  const [agb, setAgb] = useState(false)
  // Verschwindet die gewählte Bezahlart beim Nachladen, gilt wieder die erste.
  const tarif = termin.tarife.find((x) => schluessel(x) === wahl) ?? termin.tarife[0]

  if (!tarif) return <NochBeiEversports lang={lang} />

  const zusatz = (x: Tarif) => {
    if (x.art === 'ABO') return x.frei == null ? t.unbegrenzt : t.aboFrei(x.frei)
    if (x.art === 'KARTE') return t.karteFrei(x.frei ?? 0)
    return euro(x.priceCent, lang)
  }
  const bis = new Date(termin.kostenlosBis)
  const nochKostenlos = bis > new Date()

  function absenden(e: FormEvent) {
    e.preventDefault()
    onBuche(tarif)
  }

  return (
    <form onSubmit={absenden} className="grid gap-5">
      <fieldset className="grid gap-2" disabled={sendet}>
        <legend className="mb-2 font-bold text-[var(--pepe-white)]">{t.wie}</legend>
        {termin.tarife.map((x) => (
          <label key={schluessel(x)} className={WAHL}>
            <input
              type="radio"
              name={name}
              checked={x === tarif}
              onChange={() => setWahl(schluessel(x))}
              className={HAKEN}
            />
            <span className="min-w-0 flex-1 break-words">
              <span className="block font-semibold">
                {x.art === 'VOR_ORT' && x.priceCent === 0 ? t.kostenlos : t[x.art]}
              </span>
              <span className="block text-sm text-[var(--pepe-t80)]">
                {kursText(x.name, lang)}, {zusatz(x)}
              </span>
              {x.art === 'ONLINE' && (
                <span className="block text-sm text-[var(--pepe-t80)]">{t.onlineArten}</span>
              )}
            </span>
          </label>
        ))}
      </fieldset>

      <p className="text-sm">
        {nochKostenlos ? t.absageBis(terminText(bis, lang)) : t.fristVorbei}
        {!nochKostenlos && tarif.art === 'ONLINE' && ` ${t.keinGeld}`}
      </p>
      <AgbHaken lang={lang} wert={agb} onWert={setAgb} />

      <div className="grid gap-3 border-t border-[var(--pepe-line)] pt-4">
        {tarif.priceCent > 0 && (
          <p className="flex items-baseline justify-between gap-4">
            <span>{t.summe}</span>
            <strong className="text-xl text-[var(--pepe-white)]">{euro(tarif.priceCent, lang)}</strong>
          </p>
        )}
        <button type="submit" disabled={sendet} className={KNOPF}>
          {sendet ? t.moment : tarif.priceCent > 0 ? t.zahlen : t.buchen}
        </button>
      </div>
    </form>
  )
}
