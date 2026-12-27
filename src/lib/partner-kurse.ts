/**
 * Kurse, die ein Partner im Dome veranstaltet und selbst verkauft.
 *
 * Im Admin steht am Kurs nur die Website des Partners. Von deren Startseite
 * findet niemand schnell zu den Kursen im Ostpark. Deshalb führt der Link hier
 * gleich zur passenden Anmeldung, je Wochentag zu einer eigenen Seite. Trägt
 * jemand im Admin eine genauere Adresse ein, gilt immer die.
 *
 * Die Nummern vergibt das Buchungssystem des Partners. Ändert er sie, sind sie
 * nur an dieser Stelle nachzuziehen.
 *
 * Ohne Prisma, damit auch Client-Komponenten die Datei nutzen können.
 */

import type { Kursprogramm } from './course-types'

const NIMBUS = 'https://aircrobatic.nimbuscloud.at/index.php?c=PublicCustomers'

export const AIRCROBATIC = {
  /** Übersicht „Kurse am Ostpark“. */
  uebersicht: `${NIMBUS}&what=levels&site=1&type=18`,
  /** 1 = Montag … 7 = Sonntag */
  tage: {
    1: `${NIMBUS}&what=courses&site=1&location=0&level=60`,
    3: `${NIMBUS}&what=courses&site=1&location=0&level=61`,
  } as Record<number, string>,
}

/** Aircrobatic Studios unterrichtet nur an Schultagen, nicht in den bayerischen Schulferien. */
export function nurAnSchultagen(bookingUrl: string | null | undefined): boolean {
  if (!bookingUrl) return false
  try {
    const host = new URL(bookingUrl).hostname.replace(/^www\./, '')
    return host === 'aircrobaticstudios.de' || host === 'aircrobatic.nimbuscloud.at'
  } catch {
    return false
  }
}

/** Führt von der Startseite des Partners direkt zur Anmeldung. Alles andere bleibt, wie es ist. */
export function partnerLink(bookingUrl: string, weekday?: number): string {
  let url: URL
  try {
    url = new URL(bookingUrl)
  } catch {
    return bookingUrl
  }
  const startseite = url.hostname.replace(/^www\./, '') === 'aircrobaticstudios.de' && url.pathname === '/'
  if (!startseite) return bookingUrl
  return (weekday && AIRCROBATIC.tage[weekday]) || AIRCROBATIC.uebersicht
}

/** Wöchentlicher Kurs eines Partners, wie er im Kursplan neben den eigenen steht. */
export interface PartnerTermin {
  id: string
  kurs: string
  alter: string | null
  anbieter: string
  weekday: number
  von: string
  bis: string
  fuerKinder: boolean
  nurSchultage: boolean
  url: string
}

export function partnerTermine(programm: Kursprogramm): PartnerTermin[] {
  return programm.woche.flatMap((tag) =>
    tag.eintraege.flatMap(({ kurs, slot }) =>
      kurs.bookingUrl && /^https?:/.test(kurs.bookingUrl)
        ? [
            {
              id: `${kurs.id}-${slot.weekday}-${slot.startTime}`,
              kurs: kurs.title,
              alter: kurs.alter,
              anbieter: kurs.trainer,
              weekday: slot.weekday,
              von: slot.startTime,
              bis: slot.endTime,
              fuerKinder: kurs.target === 'kinder',
              nurSchultage: nurAnSchultagen(kurs.bookingUrl),
              url: partnerLink(kurs.bookingUrl, slot.weekday),
            },
          ]
        : []
    )
  )
}
