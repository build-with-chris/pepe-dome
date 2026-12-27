import { z } from 'zod'
import { trageGastEin } from '@/lib/buchung/buchen'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { apiZugang, pruefeTermin } from '@/lib/buchung/trainerbereich'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  herkunft: z.enum(['URBAN_SPORTS', 'WELLPASS', 'TEAM']),
  partnerRef: z.string().trim().max(100).nullish(),
  ueberbuchen: z.boolean().optional(),
})

export const POST = route(async (request, { id }) => {
  const wache = await requireApiRole(ROLES.TRAINER)
  if (wache.response) return wache.response
  const zugang = await apiZugang()
  await pruefeTermin(zugang, id)
  const { name, herkunft, partnerRef, ueberbuchen } = await lies(request, schema)
  if (ueberbuchen && !zugang.darfUeberbuchen) throw new BuchungsFehler('KEINE_BERECHTIGUNG')
  const buchung = await trageGastEin({
    sessionId: id,
    name,
    source: herkunft,
    partnerRef,
    ueberbuchen,
    actor: zugang.actor,
  })
  // Freie Plätze können dabei an die Warteliste gegangen sein.
  verschickeGleich()
  return { id: buchung.id }
})
