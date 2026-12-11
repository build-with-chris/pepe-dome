/**
 * Validierung der Gutschein-Bestellung und die Statuswerte dazu.
 *
 * Frei von Server-Abhängigkeiten, das Formular nutzt dieselben Grenzen.
 */

import { z } from 'zod'
import { MAX_GRUSS, MAX_NAME, PAKETE } from './pakete'

export const GUTSCHEIN_STATUS = ['BESTELLT', 'BEZAHLT', 'EINGELOEST', 'STORNIERT'] as const
export type GutscheinStatus = (typeof GUTSCHEIN_STATUS)[number]

export const STATUS_LABEL: Record<GutscheinStatus, string> = {
  BESTELLT: 'Wartet auf Zahlung',
  BEZAHLT: 'Bezahlt, offen',
  EINGELOEST: 'Eingelöst',
  STORNIERT: 'Storniert',
}

/** Leere Eingabe wird zu `undefined`, damit die Zeile auf dem Gutschein entfällt. */
const freiwillig = (max: number, feld: string) =>
  z
    .string()
    .trim()
    .max(max, `${feld}: höchstens ${max} Zeichen`)
    .optional()
    .transform((wert) => (wert ? wert : undefined))

export const bestellungSchema = z.object({
  tickets: z
    .number()
    .refine((wert) => PAKETE.some((paket) => paket.tickets === wert), 'Dieses Paket gibt es nicht'),
  buyerName: z.string().trim().min(2, 'Bitte gib deinen Namen an').max(80),
  buyerEmail: z.string().trim().toLowerCase().email('Bitte gib eine gültige E-Mail-Adresse an'),
  locale: z.enum(['de', 'en']).default('de'),
  fuer: freiwillig(MAX_NAME, 'Für'),
  gruss: freiwillig(MAX_GRUSS, 'Gruß'),
  von: freiwillig(MAX_NAME, 'Von'),
  // Bestellung mit Zahlungspflicht: ohne Zustimmung zu AGB und Datenschutz
  // wird nichts gespeichert.
  einverstanden: z.literal(true, 'Bitte stimme den AGB und der Datenschutzerklärung zu'),
  // Bot-Schutz, siehe src/lib/bot-schutz.ts.
  website: z.string().optional(),
  fillMs: z.number().optional(),
})

export type Bestellung = z.infer<typeof bestellungSchema>

export const AKTIONEN = ['bezahlt', 'erneut-senden', 'eingeloest', 'storniert'] as const
export type Aktion = (typeof AKTIONEN)[number]

export const aktionSchema = z.object({ aktion: z.enum(AKTIONEN) })
