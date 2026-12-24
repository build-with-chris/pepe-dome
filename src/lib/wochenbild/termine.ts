import { replaceDashes, toSingleLine } from '@/lib/channel-kit/portal-text'
import { formatTimeRange, sortByEventStart } from '@/lib/event-time'
import { endeVon, formatEventDateRange, imMonatFilter } from '@/lib/event-window'
import { absoluteUrl } from '@/lib/seo'
import { buildCampaignId, contentId, withUtm } from '@/lib/utm'

/**
 * Wochenbild für den WhatsApp-Kanal: Zeitraum, Termine, Text.
 *
 * Reine Funktionen ohne Datenbank, weil die Admin-Seite den Text im Browser
 * neu baut, sobald jemand einen Termin abwählt. Das Bild dazu entsteht in
 * bild.tsx auf dem Server.
 *
 * Gerechnet wird in UTC-Tagen: Termine liegen als Mitternacht UTC in der
 * Datenbank (siehe event-window.ts).
 */

/** Gepostet wird wöchentlich, gezeigt werden zwei Wochen. Das gibt Vorlauf. */
export const WOCHENBILD_TAGE = 14

/** Mehr Zeilen sind auf dem Handy nicht mehr lesbar. */
export const MAX_TERMINE_IM_BILD = 8

const TAG_MS = 24 * 60 * 60 * 1000

export interface WochenbildTermin {
  id: string
  title: string
  date: string | Date
  endDate?: string | Date | null
  time?: string | null
  endTime?: string | null
  imageUrl?: string | null
  soldOut?: boolean
}

/** Heute in München als "JJJJ-MM-TT". Der Server läuft in UTC. */
export function heuteInMuenchen(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Prüft "JJJJ-MM-TT" samt Kalender, der 31. Februar fällt durch. */
export function istTag(wert: string | null | undefined): wert is string {
  if (!wert || !/^\d{4}-\d{2}-\d{2}$/.test(wert)) return false
  const datum = new Date(`${wert}T00:00:00.000Z`)
  return !Number.isNaN(datum.getTime()) && datum.toISOString().slice(0, 10) === wert
}

/** Erster und letzter Tag, beide Mitternacht UTC. */
export function zeitraum(start: string): { von: Date; bis: Date } {
  const von = new Date(`${start}T00:00:00.000Z`)
  return { von, bis: new Date(von.getTime() + (WOCHENBILD_TAGE - 1) * TAG_MS) }
}

/**
 * Prisma-Bedingung: veröffentlicht, öffentlich, ragt in den Zeitraum hinein.
 * BUSINESS sind geschlossene Firmenveranstaltungen, die gehören in keinen Kanal.
 */
export function wochenbildFilter(start: string) {
  const { von, bis } = zeitraum(start)
  return {
    status: 'PUBLISHED' as const,
    category: { not: 'BUSINESS' as const },
    ...imMonatFilter(von, new Date(bis.getTime() + TAG_MS - 1)),
  }
}

/** Titel in einer Zeile und ohne Gedankenstriche. */
export function titelFuerBild(termin: WochenbildTermin): string {
  return replaceDashes(toSingleLine(termin.title))
}

function tag(datum: Date, optionen: Intl.DateTimeFormatOptions): string {
  return datum.toLocaleDateString('de-DE', { ...optionen, timeZone: 'UTC' })
}

const KURZ: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }

function istMehrtaegig(termin: WochenbildTermin): boolean {
  return endeVon(termin).getTime() > new Date(termin.date).getTime()
}

/** Die Zeile unter dem Titel: Ende bei mehrtägigen Terminen, Uhrzeit, ausverkauft. */
export function detailzeile(termin: WochenbildTermin): string {
  return [
    istMehrtaegig(termin) ? `bis ${tag(endeVon(termin), KURZ)}` : null,
    formatTimeRange(termin.time, termin.endTime),
    termin.soldOut ? 'ausverkauft' : null,
  ]
    .filter((teil): teil is string => Boolean(teil))
    .map(replaceDashes)
    .join(' · ')
}

/**
 * Das große Datum links im Bild.
 *
 * Läuft ein Termin schon seit vor dem Zeitraum, stünde dort ein vergangenes
 * Datum. Dann steht "läuft noch" da und das Ende in der Detailzeile.
 */
export function datumsblock(
  termin: WochenbildTermin,
  start: string
): { oben: string; unten: string } {
  const beginn = new Date(termin.date)
  if (beginn < zeitraum(start).von) return { oben: 'läuft', unten: 'noch' }
  return {
    oben: tag(beginn, { weekday: 'short' }).replace('.', ''),
    unten: tag(beginn, { day: 'numeric', month: 'numeric' }),
  }
}

export function zeitraumText(start: string): string {
  const { von, bis } = zeitraum(start)
  return formatEventDateRange({ date: von, endDate: bis }, 'de-DE', {
    day: 'numeric',
    month: 'long',
  })
}

export function wochenbildLink(start: string): string {
  return withUtm(absoluteUrl('de', '/events'), {
    campaign: buildCampaignId(`wochenbild-${start}`),
    content: contentId('kanal', 'termine'),
    source: 'whatsapp',
    medium: 'social',
  })
}

/** Der Text zum Bild. Sternchen setzt WhatsApp fett. */
export function wochenbildText(termine: WochenbildTermin[], start: string): string {
  if (termine.length === 0) return ''

  const zeilen = sortByEventStart(termine).map((termin) => {
    const laeuftSchon = new Date(termin.date) < zeitraum(start).von
    const wann = [laeuftSchon ? null : tag(new Date(termin.date), KURZ), detailzeile(termin)]
      .filter(Boolean)
      .join(' · ')
    // Ein Sternchen im Titel würde die Fettung zerreißen.
    return `*${titelFuerBild(termin).replace(/\*/g, '')}*\n${wann}`
  })

  return [
    `Das läuft im Pepe Dome vom ${zeitraumText(start)}:`,
    ...zeilen,
    `Alle Infos und Tickets:\n${wochenbildLink(start)}`,
  ].join('\n\n')
}
