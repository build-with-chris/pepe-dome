import { erstatteFaellige, nimmGeldStattGutschrift } from '@/lib/buchung/erstattungen'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route, verschickeGleich } from '@/lib/buchung/route'

/** Kurs ist ausgefallen: Geld zurück statt der Gutschrift. */
export const POST = route(async (_request, { id }) => {
  const kunde = await brauchtKunde()
  await nimmGeldStattGutschrift({ passId: id, customerId: kunde.id })
  verschickeGleich(erstatteFaellige)
})
