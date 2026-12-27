import { z } from 'zod'
import { erstatteFaellige } from '@/lib/buchung/erstattungen'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { storniereFuerTeam } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ trotzFrist: z.boolean() })

export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  const { trotzFrist } = await lies(request, schema)
  await storniereFuerTeam({
    bookingId: params.id,
    trotzFrist,
    darfErstatten: wache.role === ROLES.SUPER_ADMIN,
    actor: `team:${wache.userId}`,
  })
  verschickeGleich(erstatteFaellige)
})
