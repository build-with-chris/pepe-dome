import { schliesseAboAb } from '@/lib/buchung/bezahlen'
import { aboSchema } from '@/lib/buchung/eingaben'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { lies, route, spracheVon } from '@/lib/buchung/route'
import { stripeBereit } from '@/lib/buchung/schalter'

export const POST = route(async (request) => {
  const kunde = await brauchtKunde()
  const { productId, participantId } = await lies(request, aboSchema)
  if (!stripeBereit()) throw new BuchungsFehler('ZAHLUNG_NICHT_BEREIT')
  const weiter = await schliesseAboAb({
    customerId: kunde.id,
    participantId: participantId ?? null,
    productId,
    locale: spracheVon(request),
  })
  return { weiter }
})
