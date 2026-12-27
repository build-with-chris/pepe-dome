import { z } from 'zod'
import { buche } from '@/lib/buchung/buchen'
import { buchenSchema } from '@/lib/buchung/eingaben'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = buchenSchema.omit({ agb: true }).extend({ ueberbuchen: z.boolean() })

export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  const e = await lies(request, schema)
  const { booking } = await buche({
    ...e,
    participantId: e.participantId ?? null,
    customerId: params.id,
    actor: `team:${wache.userId}`,
    stripe: false,
    team: true,
  })
  verschickeGleich()
  return { id: booking.id }
})
