import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route, verschickeGleich } from '@/lib/buchung/route'
import { vonWarteliste } from '@/lib/buchung/warteliste'

export const DELETE = route(async (_request, { id }) => {
  await vonWarteliste({ id, customerId: (await brauchtKunde()).id })
  verschickeGleich()
})
