import { z } from 'zod'
import { setzeAnwesenheit } from '@/lib/buchung/anwesenheit'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { apiZugang, ladeTeilnehmer, pruefeBuchung } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ anwesenheit: z.enum(['OFFEN', 'ANWESEND', 'NICHT_ERSCHIENEN']) })

export const POST = route(async (request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  const zugang = await apiZugang()
  const sessionId = await pruefeBuchung(zugang, id)
  const { anwesenheit } = await lies(request, schema)
  // Das Ergebnis kann Kundendaten enthalten und darf nicht in die Antwort.
  await setzeAnwesenheit({ bookingId: id, anwesenheit, actor: zugang.actor })
  verschickeGleich()
  return ladeTeilnehmer(zugang, sessionId, id)
})
