import { nachrichtSchema, schreibeTeilnehmenden } from '@/lib/buchung/nachrichten'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { apiZugang } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const POST = route(async (request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  const zugang = await apiZugang()
  const ergebnis = await schreibeTeilnehmenden(zugang, id, await lies(request, nachrichtSchema))
  verschickeGleich()
  return ergebnis
})
