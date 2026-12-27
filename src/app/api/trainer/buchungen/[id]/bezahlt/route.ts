import { z } from 'zod'
import { setzeVorOrtBezahlt } from '@/lib/buchung/anwesenheit'
import { lies, route } from '@/lib/buchung/route'
import { apiZugang, ladeTeilnehmer, pruefeBuchung } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ bezahlt: z.boolean() })

export const POST = route(async (request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  const zugang = await apiZugang()
  const sessionId = await pruefeBuchung(zugang, id)
  const { bezahlt } = await lies(request, schema)
  await setzeVorOrtBezahlt({ bookingId: id, bezahlt, actor: zugang.actor })
  return ladeTeilnehmer(zugang, sessionId, id)
})
