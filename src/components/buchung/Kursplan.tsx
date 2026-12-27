'use client'

/**
 * Kursplan: immer sieben Tage ab heute, wochenweise weiter. So steht nie ein
 * vergangener Tag darin, und auch am Sonntag ist die erste Seite nicht leer.
 *
 * Kurse von Partnern stehen mit im Plan, führen aber direkt zu deren Anmeldung.
 */

import { useId, useRef, useState } from 'react'
import type { CourseArea } from '@prisma/client'
import type { Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { berlinTag, berlinUhrzeit, plusTage, wochentag, type Tag } from '@/lib/buchung/zeit'
import { kursText } from '@/lib/kurse-en'
import type { PartnerTermin } from '@/lib/partner-kurse'
import { istSchulfrei } from '@/lib/schulferien'
import { BESCHRIFTUNG, EINGABE, Fehler, KNOPF_ZWEIT } from './bausteine'
import BuchungsDialog from './BuchungsDialog'
import { BEREICHE, LAGE_FARBE, lageText, type Termin } from './typen'

const texte = {
  de: {
    zurueck: 'Woche zurück',
    vor: 'Woche vor',
    zeitraum: (von: string, bis: string) => `${von} bis ${bis}`,
    bereich: 'Bereich',
    alle: 'Alle',
    trainer: 'Trainer:in',
    alleTrainer: 'Alle Trainer:innen',
    laedt: 'Die Woche wird geladen…',
    leer: 'In dieser Woche stehen keine Kurse im Plan. Schau gern in einer anderen Woche.',
    leerFilter: 'Für deine Auswahl gibt es in dieser Woche keinen Kurs.',
    zuruecksetzen: 'Alle Kurse zeigen',
    heute: 'Heute',
    zeit: (von: string, bis: string) => `${von} bis ${bis} Uhr`,
    mit: 'mit',
    partner: 'Beim Partner buchen',
    partnerHinweis: 'Termine und Plätze siehst du dort',
    neuesFenster: 'öffnet eine andere Website',
    ferien: (kurse: string) => `In den bayerischen Schulferien findet nicht statt: ${kurse}.`,
  },
  en: {
    zurueck: 'Previous week',
    vor: 'Next week',
    zeitraum: (von: string, bis: string) => `${von} to ${bis}`,
    bereich: 'Type of class',
    alle: 'All',
    trainer: 'Trainer',
    alleTrainer: 'All trainers',
    laedt: 'Loading the week…',
    leer: 'There are no classes this week. Have a look at another one.',
    leerFilter: 'There is no class for your selection this week.',
    zuruecksetzen: 'Show all classes',
    heute: 'Today',
    zeit: (von: string, bis: string) => `${von} to ${bis}`,
    mit: 'with',
    partner: 'Book with our partner',
    partnerHinweis: 'Dates and places are shown there',
    neuesFenster: 'opens another website',
    ferien: (kurse: string) => `Not running during the Bavarian school holidays: ${kurse}.`,
  },
}

const tagText = (tag: Tag, lang: Locale, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'de-DE', { ...o, timeZone: 'UTC' }).format(
    new Date(`${tag}T12:00:00Z`)
  )
const TAG_MONAT = { day: 'numeric', month: 'long' } as const

export default function Kursplan({
  lang,
  heute,
  ersteWoche,
  wochenVoraus,
  startTermin,
  partner = [],
}: {
  lang: Locale
  heute: Tag
  ersteWoche: Termin[]
  /** So weit im Voraus gibt es Termine, weiter lässt sich nicht blättern. */
  wochenVoraus: number
  /** Aus ?termin=, etwa über einen Link in einer Mail. */
  startTermin: string | null
  /** Wöchentliche Kurse, die ein Partner selbst verkauft. */
  partner?: PartnerTermin[]
}) {
  const t = texte[lang]
  const trainerId = useId()
  const [woche, setWoche] = useState(0)
  const [termine, setTermine] = useState(ersteWoche)
  const [laedt, setLaedt] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [bereich, setBereich] = useState<CourseArea | null>(null)
  const [trainer, setTrainer] = useState('')
  const [offen, setOffen] = useState(startTermin)
  const nummer = useRef(0)

  async function ladeWoche(neu: number) {
    const meine = ++nummer.current
    setLaedt(true)
    setFehler(null)
    try {
      const geladen = await anfrage<Termin[]>(`/api/buchung/termine?von=${plusTage(heute, neu * 7)}&tage=7`, {
        sprache: lang,
      })
      if (meine !== nummer.current) return
      setTermine(geladen)
      setWoche(neu)
    } catch (e) {
      if (meine === nummer.current) setFehler((e as Error).message)
    } finally {
      if (meine === nummer.current) setLaedt(false)
    }
  }

  /** Der offene Termin steht in der Adresse, damit man ihn neu laden und teilen kann. */
  function zeige(id: string | null) {
    setOffen(id)
    window.history.replaceState(null, '', `${window.location.pathname}${id ? `?termin=${id}` : ''}`)
  }

  const tage = Array.from({ length: 7 }, (_, i) => plusTage(heute, woche * 7 + i))
  const sichtbar = termine.filter((x) => (!bereich || x.area === bereich) && (!trainer || x.trainer === trainer))
  const sichtbarePartner = partner.filter(
    (x) =>
      (!bereich || bereich === 'AKROBATIK' || (bereich === 'KINDER' && x.fuerKinder)) &&
      (!trainer || x.anbieter === trainer)
  )
  const partnerAm = (tag: Tag) =>
    sichtbarePartner.filter((x) => x.weekday === wochentag(tag) && !(x.nurSchultage && istSchulfrei(tag)))
  const pausiert = [
    ...new Set(
      sichtbarePartner
        .filter((x) => x.nurSchultage && tage.some((tag) => x.weekday === wochentag(tag) && istSchulfrei(tag)))
        .map((x) => `${kursText(x.kurs, lang)} (${x.anbieter})`)
    ),
  ]
  const alleTrainer = [
    ...new Set([...termine.map((x) => x.trainer), ...partner.map((x) => x.anbieter), ...(trainer ? [trainer] : [])]),
  ].sort()
  const bereiche = Object.entries(BEREICHE[lang]) as [CourseArea, string][]

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="w-full text-xl font-bold text-[var(--pepe-white)] sm:w-auto" aria-live="polite">
          {t.zeitraum(tagText(tage[0], lang, TAG_MONAT), tagText(tage[6], lang, TAG_MONAT))}
        </h2>
        <div className="flex gap-3">
          <button
            type="button"
            disabled={laedt || woche === 0}
            onClick={() => void ladeWoche(woche - 1)}
            className={KNOPF_ZWEIT}
          >
            {t.zurueck}
          </button>
          <button
            type="button"
            disabled={laedt || woche >= wochenVoraus}
            onClick={() => void ladeWoche(woche + 1)}
            className={KNOPF_ZWEIT}
          >
            {t.vor}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div role="group" aria-label={t.bereich}>
          <p className={BESCHRIFTUNG}>{t.bereich}</p>
          <div className="flex flex-wrap gap-2">
            {([[null, t.alle], ...bereiche] as [CourseArea | null, string][]).map(([wert, text]) => (
              <button
                key={text}
                type="button"
                aria-pressed={bereich === wert}
                onClick={() => setBereich(wert)}
                className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                  bereich === wert
                    ? 'border-[var(--pepe-gold)] bg-[var(--pepe-gold)] text-white underline underline-offset-4'
                    : 'border-[var(--pepe-line-light)] text-[var(--pepe-t80)] hover:bg-white/5'
                }`}
              >
                {text}
              </button>
            ))}
          </div>
        </div>
        <div className="w-full sm:w-64">
          <label htmlFor={trainerId} className={BESCHRIFTUNG}>
            {t.trainer}
          </label>
          <select id={trainerId} value={trainer} onChange={(e) => setTrainer(e.target.value)} className={EINGABE}>
            <option value="">{t.alleTrainer}</option>
            {alleTrainer.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <Fehler text={fehler} />
      {laedt && (
        <p role="status" className="text-[var(--pepe-t80)]">
          {t.laedt}
        </p>
      )}

      {pausiert.length > 0 && <p className="text-[var(--pepe-t80)]">{t.ferien(pausiert.join(', '))}</p>}

      {sichtbar.length + tage.flatMap(partnerAm).length === 0 ? (
        <div className="grid justify-items-start gap-4 rounded-xl border border-[var(--pepe-line)] bg-[var(--pepe-ink)] p-6 text-[var(--pepe-t80)]">
          <p>{bereich || trainer ? t.leerFilter : t.leer}</p>
          {(bereich || trainer) && (
            <button
              type="button"
              onClick={() => {
                setBereich(null)
                setTrainer('')
              }}
              className={KNOPF_ZWEIT}
            >
              {t.zuruecksetzen}
            </button>
          )}
        </div>
      ) : (
        <ol aria-busy={laedt} className={`grid gap-6 lg:grid-cols-7 lg:gap-3 ${laedt ? 'opacity-60' : ''}`}>
          {tage.map((tag) => {
            // Eigene und Partnerkurse zusammen nach Uhrzeit.
            const amTag = [
              ...sichtbar
                .filter((x) => berlinTag(new Date(x.beginn)) === tag)
                .map((x) => ({
                  id: x.id,
                  um: berlinUhrzeit(new Date(x.beginn)),
                  karte: <TerminKarte lang={lang} termin={x} onKlick={() => zeige(x.id)} />,
                })),
              ...partnerAm(tag).map((x) => ({ id: x.id, um: x.von, karte: <PartnerKarte lang={lang} termin={x} /> })),
            ].sort((a, b) => a.um.localeCompare(b.um))
            return (
              // Leere Tage nur im Raster zeigen, in der Liste kosten sie bloß Weg.
              <li key={tag} className={`min-w-0 ${amTag.length === 0 ? 'hidden lg:block' : ''}`}>
                <h3 className="mb-3 text-lg lg:text-base border-b border-[var(--pepe-line)] pb-2 text-[var(--pepe-white)]">
                  <span className="font-bold lg:block">
                    {tag === heute ? t.heute : tagText(tag, lang, { weekday: 'long' })}
                  </span>
                  <span className="ml-2 text-sm text-[var(--pepe-t64)] lg:ml-0">{tagText(tag, lang, TAG_MONAT)}</span>
                </h3>
                <ul className="grid gap-3">
                  {amTag.map((x) => (
                    <li key={x.id}>{x.karte}</li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ol>
      )}

      {offen && (
        <BuchungsDialog
          key={offen}
          lang={lang}
          terminId={offen}
          onClose={() => {
            zeige(null)
            // Nach einer Buchung stimmen die Plätze nicht mehr.
            void ladeWoche(woche)
          }}
        />
      )}
    </div>
  )
}

function PartnerKarte({ lang, termin }: { lang: Locale; termin: PartnerTermin }) {
  const t = texte[lang]
  return (
    <a
      href={termin.url}
      target="_blank"
      rel="noopener noreferrer"
      className="grid w-full gap-1 rounded-xl border border-dashed border-[var(--pepe-line-light)] p-4 text-left text-sm break-words hyphens-auto text-[var(--pepe-t80)] transition-colors hover:border-[var(--pepe-accent-text)] lg:p-3"
    >
      <span className="font-medium text-[var(--pepe-white)]">{t.zeit(termin.von, termin.bis)}</span>
      <span className="text-base font-bold text-[var(--pepe-white)]">{kursText(termin.kurs, lang)}</span>
      <span>{termin.anbieter}</span>
      {termin.alter && <span>{kursText(termin.alter, lang)}</span>}
      <span className="font-semibold text-[var(--pepe-accent-text)]">
        {t.partner} <span aria-hidden="true">↗</span>
        <span className="sr-only">, {t.neuesFenster}</span>
      </span>
      <span>{t.partnerHinweis}</span>
    </a>
  )
}

function TerminKarte({ lang, termin, onKlick }: { lang: Locale; termin: Termin; onKlick: () => void }) {
  const t = texte[lang]
  return (
    <button
      type="button"
      onClick={onKlick}
      aria-haspopup="dialog"
      className="grid w-full gap-1 rounded-xl border border-[var(--pepe-line)] bg-[var(--pepe-ink)] p-4 text-left text-sm break-words hyphens-auto text-[var(--pepe-t80)] transition-colors hover:border-[var(--pepe-accent-text)] lg:p-3"
    >
      <span className="font-medium text-[var(--pepe-white)]">
        {t.zeit(berlinUhrzeit(new Date(termin.beginn)), berlinUhrzeit(new Date(termin.ende)))}
      </span>
      <span className="text-base font-bold text-[var(--pepe-white)]">{kursText(termin.kurs, lang)}</span>
      <span>
        {t.mit} {termin.trainer}
      </span>
      {termin.alter && <span>{kursText(termin.alter, lang)}</span>}
      <span className={`font-semibold ${LAGE_FARBE[termin.lage]}`}>
        {lageText(lang, termin.lage, termin.freiePlaetze)}
      </span>
      {termin.hinweis && <span className="text-[var(--pepe-warning)]">{kursText(termin.hinweis, lang)}</span>}
    </button>
  )
}
