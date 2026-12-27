'use client'

/**
 * Kursplan: immer sieben Tage ab heute, wochenweise weiter. So steht nie ein
 * vergangener Tag darin, und auch am Sonntag ist die erste Seite nicht leer.
 *
 * Oben die Woche als Bogen (Wochenbogen.tsx), darunter eine Liste nach Tagen.
 * Früher waren es sieben Spalten, darin brach fast jedes Wort um.
 *
 * Kurse von Partnern stehen mit im Plan, führen aber direkt zu deren Anmeldung.
 */

import { useRef, useState, type ReactNode } from 'react'
import type { CourseArea } from '@prisma/client'
import type { Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { berlinTag, berlinUhrzeit, plusTage, wochentag, type Tag } from '@/lib/buchung/zeit'
import { kursText } from '@/lib/kurse-en'
import type { PartnerTermin } from '@/lib/partner-kurse'
import { istSchulfrei } from '@/lib/schulferien'
import { Fehler, KNOPF_TEXT, KNOPF_ZWEIT } from './bausteine'
import BuchungsDialog from './BuchungsDialog'
import { BEREICH_FARBE, BEREICHE, lageText, type Termin } from './typen'
import Wochenbogen from './Wochenbogen'

const texte = {
  de: {
    zurueck: 'Woche zurück',
    vor: 'Woche vor',
    zeitraum: (von: string, bis: string) => `${von} bis ${bis}`,
    bereich: 'Bereich',
    alle: 'Alle',
    ab: 'Tag auswählen',
    ganzeWoche: 'Ganze Woche zeigen',
    kurse: (n: number) => (n === 1 ? '1 Kurs' : `${n} Kurse`),
    zuHeute: 'Zurück zu heute',
    buchen: 'Buchen',
    warteliste: 'Warteliste',
    voll: 'Ausgebucht',
    laedt: 'Die Woche wird geladen…',
    leer: 'In dieser Woche stehen keine Kurse im Plan. Schau gern in einer anderen Woche.',
    leerFilter: 'Für deine Auswahl gibt es in dieser Woche keinen Kurs.',
    zuruecksetzen: 'Alle Kurse zeigen',
    heute: 'Heute',
    bis: (zeit: string) => `bis ${zeit} Uhr`,
    mit: 'mit',
    partner: 'Zum Partner',
    partnerHinweis: 'Buchung direkt dort',
    neuesFenster: 'öffnet eine andere Website',
    ferien: (kurse: string) => `In den bayerischen Schulferien findet nicht statt: ${kurse}.`,
  },
  en: {
    zurueck: 'Previous week',
    vor: 'Next week',
    zeitraum: (von: string, bis: string) => `${von} to ${bis}`,
    bereich: 'Type of class',
    alle: 'All',
    ab: 'Choose a day',
    ganzeWoche: 'Show the whole week',
    kurse: (n: number) => (n === 1 ? '1 class' : `${n} classes`),
    zuHeute: 'Back to today',
    buchen: 'Book',
    warteliste: 'Waiting list',
    voll: 'Full',
    laedt: 'Loading the week…',
    leer: 'There are no classes this week. Have a look at another one.',
    leerFilter: 'There is no class for your selection this week.',
    zuruecksetzen: 'Show all classes',
    heute: 'Today',
    bis: (zeit: string) => `to ${zeit}`,
    mit: 'with',
    partner: 'To our partner',
    partnerHinweis: 'Book directly there',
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
  const [woche, setWoche] = useState(0)
  const [termine, setTermine] = useState(ersteWoche)
  const [laedt, setLaedt] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [bereich, setBereich] = useState<CourseArea | null>(null)
  const [nurTag, setNurTag] = useState<Tag | null>(null)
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
      if (neu !== woche) setNurTag(null)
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
  const sichtbar = termine.filter((x) => !bereich || x.area === bereich)
  const sichtbarePartner = partner.filter(
    (x) => !bereich || bereich === 'AKROBATIK' || (bereich === 'KINDER' && x.fuerKinder)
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
  const bereiche = Object.entries(BEREICHE[lang]) as [CourseArea, string][]

  // Eigene und Partnerkurse zusammen nach Uhrzeit.
  const plan = tage.map((tag) => ({
    tag,
    kurse: [
      ...sichtbar
        .filter((x) => berlinTag(new Date(x.beginn)) === tag)
        .map((x) => ({
          id: x.id,
          um: berlinUhrzeit(new Date(x.beginn)),
          licht: lichtVon(x),
          zeile: <TerminZeile lang={lang} termin={x} onKlick={() => zeige(x.id)} />,
        })),
      ...partnerAm(tag).map((x) => ({
        id: x.id,
        um: x.von,
        licht: BEREICH_FARBE[x.fuerKinder ? 'KINDER' : 'AKROBATIK'],
        zeile: <PartnerZeile lang={lang} termin={x} />,
      })),
    ].sort((a, b) => a.um.localeCompare(b.um)),
  }))
  const mitKursen = plan.filter((x) => x.kurse.length > 0)
  // Verschwindet der gewählte Tag durch den Filter, gilt wieder die ganze Woche.
  const gewaehlt = mitKursen.some((x) => x.tag === nurTag) ? nurTag : null
  const gezeigt = gewaehlt ? mitKursen.filter((x) => x.tag === gewaehlt) : mitKursen

  return (
    <div className="grid gap-8">
      <div className="flex items-center justify-between gap-3 sm:justify-center sm:gap-6">
        <button
          type="button"
          aria-label={t.zurueck}
          disabled={laedt || woche === 0}
          onClick={() => void ladeWoche(woche - 1)}
          className={PFEIL}
        >
          <span aria-hidden="true">←</span>
        </button>
        <h2 className="m-0 text-center text-balance text-lg font-bold text-[var(--pepe-white)] sm:min-w-80 sm:text-2xl" aria-live="polite">
          {t.zeitraum(tagText(tage[0], lang, TAG_MONAT), tagText(tage[6], lang, TAG_MONAT))}
        </h2>
        <button
          type="button"
          aria-label={t.vor}
          disabled={laedt || woche >= wochenVoraus}
          onClick={() => void ladeWoche(woche + 1)}
          className={PFEIL}
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>

      <Wochenbogen
        label={t.ab}
        gewaehlt={gewaehlt}
        onWahl={setNurTag}
        tage={plan.map(({ tag, kurse }) => ({
          tag,
          wochentag: tag === heute ? t.heute : tagText(tag, lang, { weekday: 'short' }),
          zahl: tagText(tag, lang, { day: 'numeric' }).replace('.', ''),
          name: `${tagText(tag, lang, { weekday: 'long', ...TAG_MONAT })}, ${t.kurse(kurse.length)}`,
          heute: tag === heute,
          lichter: kurse.map((x) => x.licht),
        }))}
      />

      <div role="group" aria-label={t.bereich} className="flex flex-wrap gap-2 sm:justify-center">
        {([[null, t.alle], ...bereiche] as [CourseArea | null, string][]).map(([wert, text]) => (
          <button
            key={text}
            type="button"
            aria-pressed={bereich === wert}
            onClick={() => setBereich(wert)}
            className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors ${
              bereich === wert
                ? 'border-[var(--pepe-white)] text-[var(--pepe-white)]'
                : 'border-[var(--pepe-line)] text-[var(--pepe-t80)] hover:border-[var(--pepe-t48)]'
            }`}
          >
            {wert && <Licht farbe={BEREICH_FARBE[wert]} />}
            {text}
          </button>
        ))}
      </div>

      <Fehler text={fehler} />
      {laedt && (
        <p role="status" className="sr-only">
          {t.laedt}
        </p>
      )}

      {gezeigt.length === 0 ? (
        <div className="grid justify-items-center gap-4 border-y border-[var(--pepe-line)] px-4 py-12 text-center text-[var(--pepe-t80)]">
          <p>{bereich ? t.leerFilter : t.leer}</p>
          {bereich && (
            <button type="button" onClick={() => setBereich(null)} className={KNOPF_ZWEIT}>
              {t.zuruecksetzen}
            </button>
          )}
        </div>
      ) : (
        <ol aria-busy={laedt} className={`m-0 list-none p-0 transition-opacity ${laedt ? 'opacity-50' : ''}`}>
          {gezeigt.map(({ tag, kurse }) => (
            <li
              key={tag}
              className="border-t border-[var(--pepe-line)] py-5 last:border-b md:grid md:grid-cols-[9rem_1fr] md:gap-6"
            >
              <h3 className="mb-2 flex items-baseline gap-2 text-[var(--pepe-white)] md:mb-0 md:block md:pt-3">
                <span className="text-lg leading-7 font-bold md:block">
                  {tag === heute ? t.heute : tagText(tag, lang, { weekday: 'long' })}
                </span>
                <span className="text-sm leading-5 font-normal text-[var(--pepe-t64)] md:block">
                  {tagText(tag, lang, TAG_MONAT)}
                </span>
              </h3>
              <ul className="m-0 list-none p-0">
                {kurse.map((x) => (
                  <li key={x.id}>{x.zeile}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      {(gewaehlt || woche > 0) && (
        <p className="flex flex-wrap justify-center gap-x-6">
          {gewaehlt && (
            <button type="button" onClick={() => setNurTag(null)} className={KNOPF_TEXT}>
              {t.ganzeWoche}
            </button>
          )}
          {woche > 0 && (
            <button type="button" disabled={laedt} onClick={() => void ladeWoche(0)} className={KNOPF_TEXT}>
              {t.zuHeute}
            </button>
          )}
        </p>
      )}

      {pausiert.length > 0 && (
        <p className="text-sm text-[var(--pepe-t64)] sm:text-center">{t.ferien(pausiert.join(', '))}</p>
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

const PFEIL =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--pepe-line-light)] text-lg text-[var(--pepe-white)] transition-colors hover:bg-white/5 disabled:opacity-30'
const ZEILE =
  'group -mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[5rem_1fr] gap-x-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-white/5 sm:grid-cols-[5.5rem_1fr_auto] sm:gap-x-5'
const ZIEL =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors'

/** Was man nicht mehr buchen kann, leuchtet nicht. */
const lichtVon = (x: Termin) => (x.lage === 'ABGESAGT' || x.lage === 'GESCHLOSSEN' ? null : BEREICH_FARBE[x.area])

function Licht({ farbe }: { farbe: string | null }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={farbe ? { background: farbe } : { border: '1px solid var(--pepe-t48)' }}
    />
  )
}

/** Links die Zeit, in der Mitte der Kurs, rechts Lage und Ziel. Am Handy rutscht rechts unter die Mitte. */
function Inhalt({
  von,
  bis,
  licht,
  titel,
  dazu,
  hinweis,
  aus = false,
  children,
}: {
  von: string
  bis: string
  licht: string | null
  titel: string
  dazu: string
  hinweis?: string | null
  aus?: boolean
  children: ReactNode
}) {
  return (
    <>
      <span className={aus ? 'text-[var(--pepe-t64)]' : 'text-[var(--pepe-white)]'}>
        <span className="block text-lg leading-7 font-bold tabular-nums">{von}</span>{' '}
        <span className="block text-xs whitespace-nowrap text-[var(--pepe-t64)]">{bis}</span>
      </span>{' '}
      <span className="min-w-0">
        <span
          className={`flex items-center gap-2.5 text-lg leading-7 font-bold ${
            aus ? 'text-[var(--pepe-t64)] line-through' : 'text-[var(--pepe-white)]'
          }`}
        >
          <Licht farbe={licht} />
          {titel}
        </span>{' '}
        <span className="block text-sm text-[var(--pepe-t64)]">{dazu}</span>{' '}
        {hinweis && <span className="mt-1 line-clamp-4 text-sm sm:line-clamp-2 text-[var(--pepe-t64)]">{hinweis}</span>}
      </span>{' '}
      <span className="col-start-2 mt-3 flex items-center gap-4 sm:col-start-3 sm:mt-0 sm:justify-end">{children}</span>
    </>
  )
}

function PartnerZeile({ lang, termin }: { lang: Locale; termin: PartnerTermin }) {
  const t = texte[lang]
  return (
    <a href={termin.url} target="_blank" rel="noopener noreferrer" className={ZEILE}>
      <Inhalt
        von={termin.von}
        bis={t.bis(termin.bis)}
        licht={BEREICH_FARBE[termin.fuerKinder ? 'KINDER' : 'AKROBATIK']}
        titel={kursText(termin.kurs, lang)}
        dazu={[termin.anbieter, termin.alter && kursText(termin.alter, lang)].filter(Boolean).join(', ')}
      >
        <span className="text-sm text-[var(--pepe-t64)]">{t.partnerHinweis}</span>
        <span className={`${ZIEL} border border-[var(--pepe-line-light)] text-[var(--pepe-white)]`}>
          {t.partner} <span aria-hidden="true">↗</span>
          <span className="sr-only">, {t.neuesFenster}</span>
        </span>
      </Inhalt>
    </a>
  )
}

function TerminZeile({ lang, termin, onKlick }: { lang: Locale; termin: Termin; onKlick: () => void }) {
  const t = texte[lang]
  const { lage } = termin
  const aus = lage === 'ABGESAGT'
  const buchbar = lage === 'FREI' || lage === 'WENIGE'
  return (
    <button type="button" onClick={onKlick} aria-haspopup="dialog" className={ZEILE}>
      <Inhalt
        von={berlinUhrzeit(new Date(termin.beginn))}
        bis={t.bis(berlinUhrzeit(new Date(termin.ende)))}
        licht={lichtVon(termin)}
        titel={kursText(termin.kurs, lang)}
        dazu={[`${t.mit} ${termin.trainer}`, termin.alter && kursText(termin.alter, lang)].filter(Boolean).join(', ')}
        hinweis={termin.hinweis && kursText(termin.hinweis, lang)}
        aus={aus}
      >
        <span
          className={`text-sm ${lage === 'WENIGE' ? 'font-semibold text-[var(--pepe-warning)]' : 'text-[var(--pepe-t80)]'}`}
        >
          {lage === 'AUSGEBUCHT' ? t.voll : lageText(lang, lage, termin.freiePlaetze)}
        </span>
        {!aus && lage !== 'GESCHLOSSEN' && (
          <span
            className={`${ZIEL} ${
              buchbar
                ? 'bg-[var(--pepe-gold)] text-white group-hover:bg-[var(--pepe-gold-active)]'
                : 'border border-[var(--pepe-line-light)] text-[var(--pepe-white)]'
            }`}
          >
            {buchbar ? t.buchen : t.warteliste}
          </span>
        )}
      </Inhalt>
    </button>
  )
}
