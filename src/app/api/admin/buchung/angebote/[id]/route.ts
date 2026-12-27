import { lies, route } from '@/lib/buchung/route'
import { angebotSchema, speichereAngebot } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const PATCH = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  return speichereAngebot(params.id, await lies(request, angebotSchema), `team:${wache.userId}`)
})
