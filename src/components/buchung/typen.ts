/** Antworten der Buchungsrouten, wie sie im Browser ankommen, und Texte dazu. */

import type { CourseArea } from '@prisma/client'
import type { Locale } from '@/i18n/config'
import type { KontoDaten } from '@/lib/buchung/konto'
import type { PlanTermin, TerminDetail, TerminLage } from '@/lib/buchung/kursplan'

/** Zeiten werden auf dem Weg durch JSON zu Text. */
export type Json<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Json<U>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T

export type Termin = Json<PlanTermin>
export type Kind = { id: string; firstName: string; birthYear: number }
export type TerminAntwort = {
  termin: Json<TerminDetail>
  angemeldet: boolean
  /** Fehlt direkt nach der ersten Anmeldung. */
  name: string | null
  kinder: Kind[]
}
export type Konto = Json<KontoDaten>

export const BEREICHE: Record<Locale, Record<CourseArea, string>> = {
  de: { KINDER: 'Kinder', AKROBATIK: 'Akrobatik', CAPOEIRA: 'Capoeira', WORKSHOP: 'Workshops' },
  en: { KINDER: 'Children', AKROBATIK: 'Acrobatics', CAPOEIRA: 'Capoeira', WORKSHOP: 'Workshops' },
}

/** Lichtfarbe je Bereich. Kinder und Akrobatik wie in der Kursübersicht auf /training. */
export const BEREICH_FARBE: Record<CourseArea, string> = {
  KINDER: '#c4a767',
  AKROBATIK: '#38bdf8',
  CAPOEIRA: '#ff8a65',
  WORKSHOP: '#ffffff',
}

export function lageText(lang: Locale, lage: TerminLage, frei: number | null): string {
  const en = lang === 'en'
  switch (lage) {
    case 'FREI':
      return en ? 'Places available' : 'Plätze frei'
    case 'WENIGE':
      if (en) return frei === 1 ? '1 place left' : `${frei} places left`
      return frei === 1 ? 'Noch 1 Platz' : `Noch ${frei} Plätze`
    case 'AUSGEBUCHT':
      return en ? 'Full, waiting list open' : 'Ausgebucht, Warteliste offen'
    case 'ABGESAGT':
      return en ? 'Cancelled' : 'Fällt aus'
    case 'GESCHLOSSEN':
      return en ? 'Booking closed' : 'Nicht mehr buchbar'
  }
}

export const LAGE_FARBE: Record<TerminLage, string> = {
  FREI: 'text-[var(--pepe-success)]',
  WENIGE: 'text-[var(--pepe-warning)]',
  AUSGEBUCHT: 'text-[var(--pepe-t80)]',
  ABGESAGT: 'text-[var(--pepe-warning)]',
  GESCHLOSSEN: 'text-[var(--pepe-t64)]',
}
