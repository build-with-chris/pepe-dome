import { transaktion } from '@/lib/buchung/db'
import { kindSchema } from '@/lib/buchung/eingaben'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { lies, route } from '@/lib/buchung/route'

const HOECHSTENS = 8

/** POST: Kind anlegen. Dazu gehört eine Nummer für den Notfall. */
export const POST = route(async (request) => {
  const kunde = await brauchtKunde()
  const { emergencyPhone, ...kind } = await lies(request, kindSchema)
  return transaktion(async (tx) => {
    // Das Update sperrt die Zeile, damit zählt die Grenze auch bei Doppelklicks.
    await tx.customer.update({ where: { id: kunde.id }, data: { emergencyPhone } })
    if ((await tx.participant.count({ where: { customerId: kunde.id } })) >= HOECHSTENS) {
      throw new BuchungsFehler('NICHT_MOEGLICH')
    }
    const { id } = await tx.participant.create({ data: { ...kind, customerId: kunde.id } })
    return { id }
  })
})
