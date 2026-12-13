'use client'

/**
 * Bestellformular für Gutscheine: Paket, Widmung, Kontakt, Bestellknopf.
 *
 * Nach dem Absenden zeigt es die Bankdaten an derselben Stelle. Die stehen
 * auch in der Mail, aber wer gleich überweisen will, muss nicht ins Postfach.
 */

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Honeypot, useBotSchutz } from '@/components/newsletter/Honeypot'
import { localizedHref, type Locale } from '@/i18n/config'
import {
  MAX_GRUSS,
  MAX_NAME,
  PAKETE,
  REGULAER_CENT,
  euro,
  vorteil,
  type Ticketzahl,
} from '@/lib/gutscheine/pakete'

type Texte = {
  paket: string
  tickets: (n: number) => string
  statt: (preis: string) => string
  proTicket: (preis: string) => string
  regulaer: (preis: string) => string
  widmung: string
  widmungHinweis: string
  fuer: string
  gruss: string
  von: string
  kontakt: string
  name: string
  email: string
  emailHinweis: string
  /** Text, Linktext AGB, Text, Linktext Datenschutz, Text. */
  zustimmung: [string, string, string, string, string]
  summe: string
  zahlart: string
  bestellen: string
  sendet: string
  fehler: string
  dankeTitel: string
  danke: (betrag: string) => string
  inhaber: string
  iban: string
  betrag: string
  zweck: string
  mailHinweis: string
  zweckHinweis: string
}

const texte: Record<Locale, Texte> = {
  de: {
    paket: 'Paket',
    tickets: (n) => `${n} Tickets`,
    statt: (preis) => `statt ${preis}`,
    proTicket: (preis) => `${preis} pro Ticket`,
    regulaer: (preis) => `Ein reguläres Ticket kostet ${preis}.`,
    widmung: 'Widmung auf dem Gutschein',
    widmungHinweis:
      'Freiwillig. Leere Felder bleiben auf dem Gutschein einfach weg. Der Name ist nur eine Widmung, die Tickets sind an niemanden gebunden.',
    fuer: 'Für',
    gruss: 'Gruß',
    von: 'Von',
    kontakt: 'Deine Angaben',
    name: 'Dein Name',
    email: 'Deine E-Mail-Adresse',
    emailHinweis: 'Dorthin schicken wir die Bankdaten und später den Gutschein.',
    zustimmung: [
      'Ich habe die ',
      'AGB',
      ' mit der Widerrufsbelehrung gelesen und stimme ihnen zu. Die ',
      'Datenschutzerklärung',
      ' habe ich zur Kenntnis genommen.',
    ],
    summe: 'Gesamtbetrag',
    zahlart: 'Zahlung per Überweisung (Vorauskasse)',
    bestellen: 'Zahlungspflichtig bestellen',
    sendet: 'Bestellung wird gesendet…',
    fehler: 'Die Bestellung hat nicht geklappt. Bitte versuch es noch einmal.',
    dankeTitel: 'Danke für deine Bestellung',
    danke: (betrag) => `Bitte überweise ${betrag} auf dieses Konto:`,
    inhaber: 'Kontoinhaber',
    iban: 'IBAN',
    betrag: 'Betrag',
    zweck: 'Verwendungszweck',
    zweckHinweis:
      'Bitte gib den Verwendungszweck genau so an. Darüber ordnen wir deine Zahlung der Bestellung zu.',
    mailHinweis:
      'Diese Angaben haben wir dir auch per Mail geschickt. Sobald das Geld bei uns eingegangen ist, kommt der Gutschein als PDF.',
  },
  en: {
    paket: 'Package',
    tickets: (n) => `${n} tickets`,
    statt: (preis) => `instead of ${preis}`,
    proTicket: (preis) => `${preis} per ticket`,
    regulaer: (preis) => `A regular ticket costs ${preis}.`,
    widmung: 'Dedication on the voucher',
    widmungHinweis:
      'Optional. Empty fields are simply left off the voucher. The name is only a dedication, the tickets are not tied to anyone.',
    fuer: 'For',
    gruss: 'Greeting',
    von: 'From',
    kontakt: 'Your details',
    name: 'Your name',
    email: 'Your email address',
    emailHinweis: 'We send the bank details and later the voucher to this address.',
    zustimmung: [
      'I have read the ',
      'terms and conditions',
      ' including the right of withdrawal and agree to them. I have taken note of the ',
      'privacy policy',
      '.',
    ],
    summe: 'Total',
    zahlart: 'Payment by bank transfer in advance',
    bestellen: 'Order with obligation to pay',
    sendet: 'Sending your order…',
    fehler: 'Your order did not go through. Please try again.',
    dankeTitel: 'Thank you for your order',
    danke: (betrag) => `Please transfer ${betrag} to this account:`,
    inhaber: 'Account holder',
    iban: 'IBAN',
    betrag: 'Amount',
    zweck: 'Reference',
    zweckHinweis:
      'Please use the reference exactly as shown. It is how we match your payment to your order.',
    mailHinweis:
      'We have also sent these details to you by email. As soon as your payment has arrived, the voucher follows as a PDF.',
  },
}

type Bestaetigung = {
  number: string
  tickets: number
  priceCent: number
  konto: { inhaber: string; iban: string }
}

const feld =
  'w-full rounded-lg border border-[var(--pepe-line)] bg-[var(--pepe-surface)] px-4 py-3 text-[var(--pepe-white)] placeholder:text-[var(--pepe-t48)] focus:border-[var(--pepe-gold)] focus:outline-none'
const beschriftung = 'mb-2 block text-sm font-medium text-[var(--pepe-t80)]'
const karte = 'rounded-2xl border border-[var(--pepe-line)] bg-[var(--pepe-ink)] p-6 md:p-8'

export default function GutscheinBestellung({ lang }: { lang: Locale }) {
  const t = texte[lang]
  const { honeypotProps, botFelder } = useBotSchutz()

  const [tickets, setTickets] = useState<Ticketzahl>(PAKETE[0].tickets)
  const [fuer, setFuer] = useState('')
  const [gruss, setGruss] = useState('')
  const [von, setVon] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [einverstanden, setEinverstanden] = useState(false)
  const [sendet, setSendet] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [fertig, setFertig] = useState<Bestaetigung | null>(null)

  // Die Bestätigung ist viel kürzer als das Formular. Ohne das hier stünde
  // man nach dem Absenden unterhalb davon und sähe die Bankdaten nicht.
  const bestaetigung = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!fertig) return
    bestaetigung.current?.scrollIntoView({ block: 'start' })
    bestaetigung.current?.focus({ preventScroll: true })
  }, [fertig])

  const preisCent = PAKETE.find((paket) => paket.tickets === tickets)?.preisCent ?? 0

  async function absenden(event: FormEvent) {
    event.preventDefault()
    setSendet(true)
    setFehler(null)
    try {
      const res = await fetch('/api/gutscheine/bestellen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tickets,
          buyerName: name,
          buyerEmail: email,
          locale: lang,
          fuer,
          gruss,
          von,
          einverstanden,
          ...botFelder(),
        }),
      })
      const body = await res.json().catch(() => null)
      if (!res.ok || !body?.data) {
        const detail = body?.error?.details?.[0]?.message
        throw new Error(detail ?? (res.status === 429 ? body?.error?.message : null) ?? t.fehler)
      }
      setFertig(body.data as Bestaetigung)
    } catch (error) {
      setFehler(error instanceof Error ? error.message : t.fehler)
    } finally {
      setSendet(false)
    }
  }

  if (fertig) {
    const betrag = euro(fertig.priceCent, lang)
    return (
      <div ref={bestaetigung} tabIndex={-1} className={`${karte} scroll-mt-28 outline-none`} role="status">
        <h2 className="text-2xl font-bold text-[var(--pepe-white)]">{t.dankeTitel}</h2>
        <p className="mt-4 text-[var(--pepe-t80)]">{t.danke(betrag)}</p>
        <dl className="mt-6 space-y-4">
          {(
            [
              [t.inhaber, fertig.konto.inhaber],
              [t.iban, fertig.konto.iban],
              [t.betrag, betrag],
              [t.zweck, fertig.number],
            ] as const
          ).map(([links, rechts]) => (
            <div key={links}>
              <dt className="text-xs font-bold uppercase tracking-wider text-[var(--pepe-accent-text)]">
                {links}
              </dt>
              <dd className="mt-1 select-all font-mono text-lg text-[var(--pepe-white)]">
                {rechts}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-[var(--pepe-t64)]">{t.zweckHinweis}</p>
        <p className="mt-3 text-sm text-[var(--pepe-t64)]">{t.mailHinweis}</p>
      </div>
    )
  }

  return (
    <form onSubmit={absenden} className={`${karte} relative grid gap-8`}>
      <Honeypot {...honeypotProps} />

      <fieldset>
        <legend className="mb-3 text-lg font-bold text-[var(--pepe-white)]">{t.paket}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {PAKETE.map((paket) => {
            const gewaehlt = paket.tickets === tickets
            const { regulaerCent, proTicketCent } = vorteil(paket)
            return (
              <label
                key={paket.tickets}
                className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                  gewaehlt
                    ? 'border-[var(--pepe-gold)] bg-[var(--pepe-gold)]/10'
                    : 'border-[var(--pepe-line)] hover:border-[var(--pepe-line-light)]'
                }`}
              >
                <input
                  type="radio"
                  name="paket"
                  value={paket.tickets}
                  checked={gewaehlt}
                  onChange={() => setTickets(paket.tickets)}
                  className="sr-only"
                />
                <span className="block text-xl font-bold text-[var(--pepe-white)]">
                  {t.tickets(paket.tickets)}
                </span>
                <span className="mt-1 block text-[var(--pepe-t80)]">
                  <span className="font-semibold text-[var(--pepe-white)]">
                    {euro(paket.preisCent, lang)}
                  </span>{' '}
                  {t.statt(euro(regulaerCent, lang))}
                </span>
                <span className="mt-1 block text-sm text-[var(--pepe-accent-text)]">
                  {t.proTicket(euro(proTicketCent, lang))}
                </span>
              </label>
            )
          })}
        </div>
        <p className="mt-3 text-sm text-[var(--pepe-t64)]">
          {t.regulaer(euro(REGULAER_CENT, lang))}
        </p>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-1 text-lg font-bold text-[var(--pepe-white)]">{t.widmung}</legend>
        <p className="text-sm text-[var(--pepe-t64)]">{t.widmungHinweis}</p>
        <div>
          <label htmlFor="g-fuer" className={beschriftung}>
            {t.fuer}
          </label>
          <input
            id="g-fuer"
            type="text"
            maxLength={MAX_NAME}
            value={fuer}
            onChange={(e) => setFuer(e.target.value)}
            className={feld}
          />
        </div>
        <div>
          <label htmlFor="g-gruss" className={beschriftung}>
            {t.gruss}
          </label>
          <textarea
            id="g-gruss"
            rows={3}
            maxLength={MAX_GRUSS}
            value={gruss}
            onChange={(e) => setGruss(e.target.value)}
            className={feld}
          />
          <p className="mt-1 text-right text-xs text-[var(--pepe-t48)]">
            {gruss.length} / {MAX_GRUSS}
          </p>
        </div>
        <div>
          <label htmlFor="g-von" className={beschriftung}>
            {t.von}
          </label>
          <input
            id="g-von"
            type="text"
            maxLength={MAX_NAME}
            value={von}
            onChange={(e) => setVon(e.target.value)}
            className={feld}
          />
        </div>
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-1 text-lg font-bold text-[var(--pepe-white)]">{t.kontakt}</legend>
        <div>
          <label htmlFor="g-name" className={beschriftung}>
            {t.name}
          </label>
          <input
            id="g-name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={feld}
          />
        </div>
        <div>
          <label htmlFor="g-email" className={beschriftung}>
            {t.email}
          </label>
          <input
            id="g-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={feld}
          />
          <p className="mt-1 text-xs text-[var(--pepe-t48)]">{t.emailHinweis}</p>
        </div>
      </fieldset>

      <div className="flex items-start gap-3">
        <input
          id="g-einverstanden"
          type="checkbox"
          required
          checked={einverstanden}
          onChange={(e) => setEinverstanden(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-[var(--pepe-line)] bg-[var(--pepe-surface)]"
        />
        <label htmlFor="g-einverstanden" className="text-sm text-[var(--pepe-t64)]">
          {t.zustimmung[0]}
          <Link
            href={`${localizedHref(lang, '/agb')}#gutscheine`}
            target="_blank"
            className="text-[var(--pepe-accent-text)] underline"
          >
            {t.zustimmung[1]}
          </Link>
          {t.zustimmung[2]}
          <Link
            href={localizedHref(lang, '/datenschutz')}
            target="_blank"
            className="text-[var(--pepe-accent-text)] underline"
          >
            {t.zustimmung[3]}
          </Link>
          {t.zustimmung[4]}
        </label>
      </div>

      <div className="border-t border-[var(--pepe-line)] pt-6">
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-[var(--pepe-t80)]">
            {t.summe}: {t.tickets(tickets)}
          </span>
          <strong className="text-2xl text-[var(--pepe-white)]">{euro(preisCent, lang)}</strong>
        </div>
        <p className="mt-1 text-sm text-[var(--pepe-t64)]">{t.zahlart}</p>

        {fehler && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-[var(--pepe-error)]/30 bg-[var(--pepe-error)]/10 p-3 text-sm text-[var(--pepe-error)]"
          >
            {fehler}
          </p>
        )}

        <button
          type="submit"
          disabled={sendet}
          className="mt-5 w-full rounded-full bg-[var(--pepe-gold)] px-6 py-3.5 text-base font-semibold text-white transition-colors hover:bg-[var(--pepe-gold-hover)] disabled:opacity-60"
        >
          {sendet ? t.sendet : t.bestellen}
        </button>
      </div>
    </form>
  )
}
