import { erstatteFaellige } from '@/lib/buchung/erstattungen'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route, verschickeGleich } from '@/lib/buchung/route'
import { storniere } from '@/lib/buchung/stornieren'

export const POST = route(async (_request, { id }) => {
  const kunde = await brauchtKunde()
  const b = await storniere({ bookingId: id, customerId: kunde.id, actor: `kunde:${kunde.id}`, grund: 'KUNDE' })
  verschickeGleich(erstatteFaellige)
  return { zuSpaet: b.lateCancel }
})
