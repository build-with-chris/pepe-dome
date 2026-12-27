'use client'

/** Mehrfachkarten und Abos kaufen. */

import { useState, type FormEvent } from 'react'
import type { Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { euro } from '@/lib/gutscheine/pakete'
import { AgbHaken, Fehler, KASTEN, KNOPF, KNOPF_ZWEIT, SofortHaken } from './bausteine'
import { Fenster } from './Fenster'
import { KindWahl } from './KindWahl'
import { BEREICHE, type Konto } from './typen'
import { leiteWeiter, useSenden } from './useSenden'

type Produkt = Konto['produkte'][number]

const texte = {
  de: {
    imDome: 'Online kannst du Karten und Abos gerade nicht kaufen. Mehrfachkarten bekommst du bei uns im Dome.',
    imMonat: (preis: string) => `${preis} im Monat`,
    einheiten: (n: number) => (n === 1 ? '1 Kursbesuch' : `${n} Kursbesuche`),
    buchungen: (n: number) => (n === 1 ? '1 Buchung im Monat' : `${n} Buchungen im Monat`),
    unbegrenzt: 'Buchungen ohne Begrenzung',
    alleKurse: 'Gilt für alle eigenen Kurse',
    giltFuer: (bereich: string) => `Gilt für ${bereich}`,
    monate: (n: number) => (n === 1 ? '1 Monat gültig' : `${n} Monate gültig`),
    dreiJahre: 'Gültig bis zum Ende des dritten Jahres nach dem Kaufjahr',
    monatlich: 'Zum Ende jedes bezahlten Monats kündbar',
    mindestens: (n: number) =>
      `Mindestlaufzeit ${n === 1 ? '1 Monat' : `${n} Monate`}, danach zum Ende jedes bezahlten Monats kündbar`,
    kaufen: 'Auswählen',
    verlaengert: 'Das Abo verlängert sich jeden Monat, bis du kündigst.',
    summe: 'Gesamtbetrag',
    zahlen: 'Zahlungspflichtig bestellen',
    moment: 'Einen Moment…',
  },
  en: {
    imDome: 'You cannot buy passes and memberships online right now. Class passes are available from us at the Dome.',
    imMonat: (preis: string) => `${preis} per month`,
    einheiten: (n: number) => (n === 1 ? '1 class' : `${n} classes`),
    buchungen: (n: number) => (n === 1 ? '1 booking per month' : `${n} bookings per month`),
    unbegrenzt: 'Unlimited bookings',
    alleKurse: 'Valid for all our own classes',
    giltFuer: (bereich: string) => `Valid for ${bereich}`,
    monate: (n: number) => (n === 1 ? 'Valid for 1 month' : `Valid for ${n} months`),
    dreiJahre: 'Valid until the end of the third year after the year of purchase',
    monatlich: 'Can be cancelled at the end of each paid month',
    mindestens: (n: number) =>
      `Minimum term ${n === 1 ? '1 month' : `${n} months`}, after that it can be cancelled at the end of each paid month`,
    kaufen: 'Select',
    verlaengert: 'The membership renews every month until you cancel.',
    summe: 'Total',
    zahlen: 'Order and pay',
    moment: 'One moment…',
  },
}

function eckdaten(p: Produkt, lang: Locale): string[] {
  const t = texte[lang]
  const bereich = p.area ? t.giltFuer(BEREICHE[lang][p.area]) : t.alleKurse
  if (p.type === 'KARTE') {
    return [t.einheiten(p.units ?? 0), bereich, p.validityMonths ? t.monate(p.validityMonths) : t.dreiJahre]
  }
  return [
    p.bookingsPerMonth === null ? t.unbegrenzt : t.buchungen(p.bookingsPerMonth),
    bereich,
    p.minMonths > 0 ? t.mindestens(p.minMonths) : t.monatlich,
  ]
}

const preisText = (p: Produkt, lang: Locale) =>
  p.type === 'ABO' ? texte[lang].imMonat(euro(p.priceCent, lang)) : euro(p.priceCent, lang)

export default function Angebote({ lang, konto, onNeu }: { lang: Locale; konto: Konto; onNeu: () => Promise<void> }) {
  const t = texte[lang]
  const [wahl, setWahl] = useState<Produkt | null>(null)
  if (!konto.onlineZahlung) return <p>{t.imDome}</p>
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2">
        {konto.produkte.map((p) => (
          <li key={p.id} className={`${KASTEN} flex flex-col gap-3`}>
            <div>
              <h3 className="font-bold break-words text-[var(--pepe-white)]">{p.name}</h3>
              <p className="text-lg text-[var(--pepe-white)]">{preisText(p, lang)}</p>
            </div>
            {p.description && <p className="text-sm">{p.description}</p>}
            <Eckdaten lang={lang} produkt={p} />
            <button
              type="button"
              onClick={() => setWahl(p)}
              aria-label={`${t.kaufen}: ${p.name}`}
              className={`${KNOPF_ZWEIT} mt-auto`}
            >
              {t.kaufen}
            </button>
          </li>
        ))}
      </ul>
      {wahl && <KaufFenster lang={lang} produkt={wahl} konto={konto} onNeu={onNeu} onClose={() => setWahl(null)} />}
    </>
  )
}

function Eckdaten({ lang, produkt }: { lang: Locale; produkt: Produkt }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {eckdaten(produkt, lang).map((zeile) => (
        <li key={zeile}>{zeile}</li>
      ))}
    </ul>
  )
}

function KaufFenster({
  lang,
  produkt,
  konto,
  onNeu,
  onClose,
}: {
  lang: Locale
  produkt: Produkt
  konto: Konto
  onNeu: () => Promise<void>
  onClose: () => void
}) {
  const t = texte[lang]
  const abo = produkt.type === 'ABO'
  const fuerKind = abo && produkt.area === 'KINDER'
  const [kind, setKind] = useState<string | null>(konto.kinder.length === 1 ? konto.kinder[0].id : null)
  const [agb, setAgb] = useState(false)
  const [sofort, setSofort] = useState(false)
  const { sendet, fehler, sende } = useSenden()

  function absenden(e: FormEvent) {
    e.preventDefault()
    void sende(async () => {
      const { weiter } = await anfrage<{ weiter: string }>(abo ? '/api/konto/abo' : '/api/konto/karte', {
        sprache: lang,
        body: { productId: produkt.id, agb: true, sofort: true, ...(fuerKind ? { participantId: kind } : {}) },
      })
      await leiteWeiter(weiter)
    })
  }

  return (
    <Fenster lang={lang} titel={produkt.name} onClose={onClose}>
      <div className="grid gap-5">
        <Eckdaten lang={lang} produkt={produkt} />
        {fuerKind && (
          <KindWahl
            lang={lang}
            kinder={konto.kinder}
            kind={kind}
            gesperrt={sendet}
            onWahl={async (id) => {
              if (!konto.kinder.some((k) => k.id === id)) await onNeu()
              setKind(id)
            }}
          />
        )}
        {(!fuerKind || kind) && (
          <form onSubmit={absenden} className="grid gap-4">
            <AgbHaken lang={lang} wert={agb} onWert={setAgb} />
            <SofortHaken lang={lang} wert={sofort} onWert={setSofort} />
            <div className="grid gap-3 border-t border-[var(--pepe-line)] pt-4">
              <p className="flex items-baseline justify-between gap-4">
                <span>{t.summe}</span>
                <strong className="text-xl text-[var(--pepe-white)]">{preisText(produkt, lang)}</strong>
              </p>
              {abo && <p className="text-sm">{t.verlaengert}</p>}
              <Fehler text={fehler} />
              <button type="submit" disabled={sendet} className={KNOPF}>
                {sendet ? t.moment : t.zahlen}
              </button>
            </div>
          </form>
        )}
      </div>
    </Fenster>
  )
}
