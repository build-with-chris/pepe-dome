import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { aendereTerminFuerTeam, terminSchema } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const PATCH = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  await aendereTerminFuerTeam(params.id, await lies(request, terminSchema), `team:${wache.userId}`)
  verschickeGleich()
})
