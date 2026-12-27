/**
 * Geschäftsregeln der Buchung. Vorgaben stehen hier, Abweichungen in der
 * Tabelle booking_settings. Gepflegt werden sie im Admin.
 */

import { z } from 'zod'
import type { Db } from './db'

export const regelnSchema = z.object({
  /** Bis so viele Stunden vor Beginn ist das Stornieren kostenlos. */
  stornoStunden: z.number().int().min(0).max(168),
  /** So viele Minuten vor Beginn schließt die Buchung. 0 heißt bis Kursbeginn. */
  buchungsschlussMinuten: z.number().int().min(0).max(2880),
  /** So weit im Voraus stehen Termine im Kursplan. */
  wochenVoraus: z.number().int().min(1).max(26),
  /** Erinnerung an Teilnehmende, 0 schaltet sie aus. */
  erinnerungStunden: z.number().int().min(0).max(168),
  /** Zweite, kurze Erinnerung, 0 schaltet sie aus. */
  zweiteErinnerungStunden: z.number().int().min(0).max(24),
  /** Teilnehmerübersicht an die Trainer, 0 schaltet sie aus. */
  trainerErinnerungStunden: z.number().int().min(0).max(168),
  /** Trainer bei jeder Buchung und Stornierung einzeln benachrichtigen. */
  trainerEinzelmeldungen: z.boolean(),
  /** Darf man buchen und erst im Dome zahlen? */
  vorOrtErlaubt: z.boolean(),
  /** So lange hält ein Angebot von der Warteliste den Platz frei. */
  angebotMinuten: z.number().int().min(15).max(1440),
})

export type Regeln = z.infer<typeof regelnSchema>

export const VORGABEN: Regeln = {
  stornoStunden: 24,
  buchungsschlussMinuten: 0,
  wochenVoraus: 8,
  erinnerungStunden: 24,
  zweiteErinnerungStunden: 0,
  trainerErinnerungStunden: 24,
  trainerEinzelmeldungen: false,
  vorOrtErlaubt: true,
  angebotMinuten: 120,
}

/** Unlesbare Werte fallen einzeln auf die Vorgabe zurück. */
export async function ladeRegeln(d: Db): Promise<Regeln> {
  const zeilen = await d.bookingSetting.findMany()
  const regeln: Record<string, unknown> = { ...VORGABEN }
  for (const { key, value } of zeilen) {
    if (!(key in VORGABEN)) continue
    const geprueft = regelnSchema.shape[key as keyof Regeln].safeParse(value)
    if (geprueft.success) regeln[key] = geprueft.data
  }
  return regeln as Regeln
}

export async function speichereRegeln(d: Db, neu: Partial<Regeln>): Promise<void> {
  for (const [key, value] of Object.entries(neu)) {
    if (value === undefined) continue
    await d.bookingSetting.upsert({ where: { key }, create: { key, value }, update: { value } })
  }
}
