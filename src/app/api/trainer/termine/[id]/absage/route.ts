import { z } from 'zod'
import { erstatteFaellige } from '@/lib/buchung/erstattungen'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { apiZugang, sageTerminAb } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ hinweis: z.string().trim().max(300).nullable() })

export const POST = route(async (request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  const zugang = await apiZugang()
  const { hinweis } = await lies(request, schema)
  const ergebnis = await sageTerminAb(zugang, id, hinweis)
  verschickeGleich(erstatteFaellige)
  return ergebnis
})
