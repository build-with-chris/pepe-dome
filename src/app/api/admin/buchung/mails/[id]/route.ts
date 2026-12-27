import { versucheMailErneut } from '@/lib/buchung/auswertung'
import { route, verschickeGleich } from '@/lib/buchung/route'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const POST = route(async (_request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  await versucheMailErneut(params.id, `team:${wache.userId}`)
  verschickeGleich()
})
