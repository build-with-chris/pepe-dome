import { lies, route } from '@/lib/buchung/route'
import { legeSonderterminAn, sonderterminSchema } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const POST = route(async (request) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  return legeSonderterminAn(await lies(request, sonderterminSchema), `team:${wache.userId}`)
})
