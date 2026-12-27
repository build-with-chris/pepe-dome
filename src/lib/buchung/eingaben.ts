/** Prüfschemata für alles, was aus dem Browser kommt. */

import { z } from 'zod'

const text = (max: number) => z.string().trim().min(1).max(max)
const id = z.string().min(1).max(64)
const telefon = z
  .string()
  .trim()
  .regex(/^[+0-9][0-9 /()-]{5,24}$/)
const bestaetigt = z.literal(true)

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(200))

export const codeSchema = z.object({
  email: emailSchema,
  website: z.string().optional(),
  fillMs: z.number().optional(),
})
export const anmeldeSchema = z.object({ email: emailSchema, code: z.string().trim().regex(/^\d{6,10}$/) })

export const profilSchema = z.object({
  name: text(100),
  phone: telefon.nullish(),
  emergencyPhone: telefon.nullish(),
  locale: z.enum(['de', 'en']).optional(),
  reminders: z.boolean().optional(),
})

export const kindSchema = z.object({
  firstName: text(60),
  birthYear: z
    .number()
    .int()
    .refine((j) => j <= new Date().getFullYear() && j >= new Date().getFullYear() - 18),
  emergencyPhone: telefon,
})

export const buchenSchema = z.object({
  sessionId: id,
  participantId: id.nullish(),
  tarif: z.object({ art: z.enum(['ABO', 'KARTE', 'ONLINE', 'VOR_ORT']), id }),
  agb: bestaetigt,
})

export const wartelisteSchema = z.object({ sessionId: id, participantId: id.nullish() })
/** `sofort`: ausdrückliches Verlangen, vor Ablauf der Widerrufsfrist zu beginnen. */
export const kaufSchema = z.object({ productId: id, agb: bestaetigt, sofort: bestaetigt })
export const aboSchema = kaufSchema.extend({ participantId: id.nullish() })

export const vertragSchema = z.object({
  type: z.enum(['KUENDIGUNG', 'KUENDIGUNG_WICHTIGER_GRUND', 'WIDERRUF']),
  name: text(100),
  email: emailSchema,
  contract: text(200),
  reason: z.string().trim().max(1000).nullish(),
  wantedDate: z.string().trim().max(60).nullish(),
  website: z.string().optional(),
})
