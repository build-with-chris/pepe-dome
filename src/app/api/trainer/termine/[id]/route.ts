import { route } from '@/lib/buchung/route'
import { apiZugang, ladeTerminDetail } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const dynamic = 'force-dynamic'

export const GET = route(async (_request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  return ladeTerminDetail(await apiZugang(), id)
})
