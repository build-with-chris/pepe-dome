import { transaktion } from '@/lib/buchung/db'
import { protokolliere } from '@/lib/buchung/protokoll'
import { regelnSchema, speichereRegeln } from '@/lib/buchung/regeln'
import { lies, route } from '@/lib/buchung/route'
import { gleicheTermineAb } from '@/lib/buchung/termine'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

export const PATCH = route(async (request) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  const regeln = await lies(request, regelnSchema)
  await transaktion(async (tx) => {
    await speichereRegeln(tx, regeln)
    await protokolliere(tx, {
      actor: `team:${wache.userId}`,
      action: 'regeln.geaendert',
      entity: 'settings',
      entityId: 'regeln',
      details: regeln,
    })
  })
  // Reicht der Kursplan jetzt weiter, sollen die Termine gleich da sein.
  await gleicheTermineAb()
})
