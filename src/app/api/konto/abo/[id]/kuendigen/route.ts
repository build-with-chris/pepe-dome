import { kuendigeAbo } from '@/lib/buchung/abo'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route, verschickeGleich } from '@/lib/buchung/route'

export const POST = route(async (_request, { id }) => {
  const kunde = await brauchtKunde()
  const endet = await kuendigeAbo({ membershipId: id, customerId: kunde.id, actor: `kunde:${kunde.id}` })
  verschickeGleich()
  return { endet }
})
