/**
 * Die drei Wege auf der Startseite: Show sehen, selbst trainieren, mit Kindern
 * kommen. Zu jedem Weg gehört die nächste konkrete Gelegenheit.
 *
 * Hier steht nur die Auswahl aus schon geladenen Daten. Die Abfragen stehen in
 * src/lib/start-kurse.ts.
 */

import { berlinUhrzeit } from '@/lib/buchung/zeit'

type Sprache = 'de' | 'en'

/** Was keine Vorstellung ist, sondern zum Mitmachen oder geschlossen. */
const KEINE_SHOW = new Set(['WORKSHOP', 'OPEN_TRAINING', 'KINDERTRAINING', 'BUSINESS'])

export function naechsteShow<T extends { category: string; date: string; soldOut?: boolean | null }>(
  events: T[]
): T | null {
  return (
    events
      .filter((e) => !KEINE_SHOW.has(e.category.toUpperCase()) && !e.soldOut)
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0] ?? null
  )
}

export interface KursTermin {
  beginn: Date
  lage: string
  fuerKinder: boolean
}

/** Der nächste Kurs, in dem noch ein Platz frei ist. */
export function naechsterKurs<T extends KursTermin>(termine: T[], fuerKinder: boolean): T | null {
  return (
    termine
      .filter((t) => t.fuerKinder === fuerKinder && (t.lage === 'FREI' || t.lage === 'WENIGE'))
      .sort((a, b) => a.beginn.getTime() - b.beginn.getTime())[0] ?? null
  )
}

/** „Di., 5. Januar, 17:30 Uhr“ */
export function kursZeit(beginn: Date, lang: Sprache): string {
  const tag = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'de-DE', {
    timeZone: 'Europe/Berlin',
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  }).format(beginn)
  const uhr = berlinUhrzeit(beginn)
  return lang === 'en' ? `${tag}, ${uhr}` : `${tag}, ${uhr} Uhr`
}

/**
 * „Di., 6. April 2027“. Das Jahr steht nur dabei, wenn es nicht das laufende
 * ist. Termine liegen als Mitternacht UTC in der Datenbank, deshalb UTC.
 */
export function eventTag(date: string, lang: Sprache, now: Date = new Date()): string {
  const d = new Date(date)
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'de-DE', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: d.getUTCFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(d)
}

export function euro(cent: number, lang: Sprache): string {
  return new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cent % 100 === 0 ? 0 : 2,
  }).format(cent / 100)
}
