import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { aendereEigenenTermin, apiZugang, eigenerTerminSchema, ladeTerminDetail } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const dynamic = 'force-dynamic'

export const GET = route(async (_request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  return ladeTerminDetail(await apiZugang(), id)
})

/** Zeit, Hinweis oder Vertretung. Wer gebucht hat, erfährt von neuer Zeit und Vertretung per Mail. */
export const PATCH = route(async (request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  const zugang = await apiZugang()
  const ergebnis = await aendereEigenenTermin(zugang, id, await lies(request, eigenerTerminSchema))
  verschickeGleich()
  return ergebnis
})
