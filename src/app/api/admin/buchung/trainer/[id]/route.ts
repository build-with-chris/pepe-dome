import { lies, route } from '@/lib/buchung/route'
import { speichereTrainer, trainerSchema } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const PATCH = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  return speichereTrainer(params.id, await lies(request, trainerSchema), `team:${wache.userId}`)
})
