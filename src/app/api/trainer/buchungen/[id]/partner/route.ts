import { z } from 'zod'
import { setzePartnerStatus } from '@/lib/buchung/anwesenheit'
import { lies, route } from '@/lib/buchung/route'
import { apiZugang, ladeTeilnehmer, pruefeBuchung } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ status: z.enum(['AUSSTEHEND', 'BILDSCHIRM_GESEHEN']) })

export const POST = route(async (request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  const zugang = await apiZugang()
  const sessionId = await pruefeBuchung(zugang, id)
  const { status } = await lies(request, schema)
  await setzePartnerStatus({ bookingId: id, status, actor: zugang.actor })
  return ladeTeilnehmer(zugang, sessionId, id)
})
