/**
 * Welche Monate haben Termine?
 *
 * Grundlage der Monats-Schnellwahl auf /events. Sie bietet nur Monate an, in
 * denen etwas stattfindet, und kennt zu jedem das Jahr.
 */

import { endeVon } from '@/lib/event-window'

export interface TerminMonat {
  year: number
  /** 1 bis 12, wie in ListingMonth. */
  month: number
}

const nummer = (m: TerminMonat) => m.year * 12 + (m.month - 1)
const ausNummer = (n: number): TerminMonat => ({ year: Math.floor(n / 12), month: (n % 12) + 1 })

/** Zwölf aufeinanderfolgende Monate ab `start`, über den Jahreswechsel hinweg. */
export function zwoelfMonateAb(start: TerminMonat): TerminMonat[] {
  return Array.from({ length: 12 }, (_, i) => ausNummer(nummer(start) + i))
}

/**
 * Alle Monate, in die ein Termin hineinragt, aufsteigend und ohne Doppelte.
 *
 * Monate vor `now` fallen weg: ein laufender mehrtägiger Termin aus dem
 * Vormonat soll nicht in die Vergangenheit führen. Gerechnet wird in UTC, die
 * Termine liegen als Mitternacht UTC in der Datenbank.
 */
export function monateMitTerminen(
  events: { date: string | Date; endDate?: string | Date | null }[],
  now: Date = new Date()
): TerminMonat[] {
  const abHeute = nummer({ year: now.getFullYear(), month: now.getMonth() + 1 })
  const treffer = new Set<number>()
  for (const event of events) {
    const von = new Date(event.date)
    const bis = endeVon(event)
    const erster = nummer({ year: von.getUTCFullYear(), month: von.getUTCMonth() + 1 })
    const letzter = nummer({ year: bis.getUTCFullYear(), month: bis.getUTCMonth() + 1 })
    for (let n = Math.max(erster, abHeute); n <= letzter; n++) treffer.add(n)
  }
  return [...treffer].sort((a, b) => a - b).map(ausNummer)
}

/**
 * Wohin führen die Pfeile? Immer zum nächsten Monat, in dem etwas stattfindet.
 * Leere Monate dazwischen werden übersprungen. Am Rand gibt es kein Ziel, dann
 * ist der Pfeil aus.
 */
export function nachbarMonate(
  monate: TerminMonat[],
  von: TerminMonat
): { davor: TerminMonat | null; danach: TerminMonat | null } {
  return {
    davor: [...monate].reverse().find((m) => nummer(m) < nummer(von)) ?? null,
    danach: monate.find((m) => nummer(m) > nummer(von)) ?? null,
  }
}

/**
 * Wohin aus einem leeren Monat? Zum nächsten Monat mit Terminen, und liegt
 * keiner mehr davor, zurück zum ersten.
 */
export function naechsterMonatNach(monate: TerminMonat[], von: TerminMonat): TerminMonat | null {
  return monate.find((m) => nummer(m) > nummer(von)) ?? monate[0] ?? null
}
