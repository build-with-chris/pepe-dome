import { kaufeKarte } from '@/lib/buchung/bezahlen'
import { kaufSchema } from '@/lib/buchung/eingaben'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { lies, route, spracheVon } from '@/lib/buchung/route'
import { stripeBereit } from '@/lib/buchung/schalter'

export const POST = route(async (request) => {
  const kunde = await brauchtKunde()
  const { productId } = await lies(request, kaufSchema)
  if (!stripeBereit()) throw new BuchungsFehler('ZAHLUNG_NICHT_BEREIT')
  return { weiter: await kaufeKarte({ customerId: kunde.id, productId, locale: spracheVon(request) }) }
})
