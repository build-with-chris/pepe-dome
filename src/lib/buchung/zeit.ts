/**
 * Rechnen in Europe/Berlin, gespeichert wird UTC.
 *
 * „Dienstag 18:00“ ist im Januar 17:00 UTC und im Juli 16:00 UTC. Deshalb wird
 * nie mit festen 24 Stunden weitergezählt, sondern über den Kalendertag.
 */

const ZONE = 'Europe/Berlin'

/** Kalendertag als „YYYY-MM-DD“. */
export type Tag = string

const teile = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function lokal(d: Date): Record<string, string> {
  return Object.fromEntries(teile.formatToParts(d).map((t) => [t.type, t.value]))
}

export function berlinTag(d: Date): Tag {
  const t = lokal(d)
  return `${t.year}-${t.month}-${t.day}`
}

/** „HH:MM“ in Berlin. */
export function berlinUhrzeit(d: Date): string {
  const t = lokal(d)
  return `${t.hour}:${t.minute}`
}

export function berlinZuUtc(tag: Tag, uhrzeit: string): Date {
  const gewollt = Date.parse(`${tag}T${uhrzeit}:00Z`)
  if (Number.isNaN(gewollt)) throw new Error(`Ungültige Zeitangabe: ${tag} ${uhrzeit}`)
  // Zweimal annähern: Der erste Schritt kann genau auf der falschen Seite der
  // Zeitumstellung landen.
  let ergebnis = gewollt
  for (let i = 0; i < 2; i += 1) {
    const t = lokal(new Date(ergebnis))
    const ist = Date.parse(`${t.year}-${t.month}-${t.day}T${t.hour}:${t.minute}:${t.second}Z`)
    ergebnis += gewollt - ist
  }
  return new Date(ergebnis)
}

export function plusTage(tag: Tag, tage: number): Tag {
  const d = new Date(`${tag}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + tage)
  return d.toISOString().slice(0, 10)
}

/** 1 = Montag bis 7 = Sonntag, wie CourseSlot.weekday. */
export function wochentag(tag: Tag): number {
  return new Date(`${tag}T12:00:00Z`).getUTCDay() || 7
}

export function plusMonate(tag: Tag, monate: number): Tag {
  const [j, m, t] = tag.split('-').map(Number)
  const letzter = new Date(Date.UTC(j, m + monate, 0)).getUTCDate()
  return new Date(Date.UTC(j, m - 1 + monate, Math.min(t, letzter))).toISOString().slice(0, 10)
}

/** Erster Augenblick des Monats, in dem `d` liegt, und des Folgemonats. */
export function monatsgrenzen(d: Date): { von: Date; bis: Date } {
  const erster = `${berlinTag(d).slice(0, 7)}-01`
  return { von: berlinZuUtc(erster, '00:00'), bis: berlinZuUtc(plusMonate(erster, 1), '00:00') }
}

/** „12. Januar 2027“ */
export function datumText(d: Date, locale = 'de', mitWochentag = false): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'de-DE', {
    timeZone: ZONE,
    weekday: mitWochentag ? 'short' : undefined,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d)
}

/** „Di., 12. Januar 2027, 18:00 Uhr“ */
export function terminText(d: Date, locale = 'de'): string {
  const text = `${datumText(d, locale, true)}, ${berlinUhrzeit(d)}`
  return locale === 'en' ? text : `${text} Uhr`
}
