import { wartelisteSchema } from '@/lib/buchung/eingaben'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { aufWarteliste } from '@/lib/buchung/warteliste'

export const POST = route(async (request) => {
  const kunde = await brauchtKunde()
  const { sessionId, participantId } = await lies(request, wartelisteSchema)
  const { id } = await aufWarteliste({ sessionId, customerId: kunde.id, participantId: participantId ?? null })
  verschickeGleich()
  return { id }
})
