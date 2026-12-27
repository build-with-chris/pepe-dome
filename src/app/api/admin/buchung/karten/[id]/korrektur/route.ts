import { z } from 'zod'
import { korrigiereKarte } from '@/lib/buchung/kaeufe'
import { lies, route } from '@/lib/buchung/route'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({
  units: z
    .number()
    .int()
    .min(-100)
    .max(100)
    .refine((n) => n !== 0),
  reason: z.string().trim().min(3).max(300),
  /** Bleibt beim erneuten Absenden gleich, damit eine Korrektur nur einmal zählt. */
  key: z.uuid(),
})

export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  const e = await lies(request, schema)
  return korrigiereKarte({ ...e, passId: params.id, actor: `team:${wache.userId}` })
})
