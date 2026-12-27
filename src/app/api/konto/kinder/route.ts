import { kindSchema } from '@/lib/buchung/eingaben'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { legeKindAn } from '@/lib/buchung/person'
import { lies, route } from '@/lib/buchung/route'

/** POST: Kind anlegen. Dazu gehört eine Nummer für den Notfall. */
export const POST = route(async (request) => {
  const kunde = await brauchtKunde()
  return legeKindAn(kunde.id, await lies(request, kindSchema))
})
