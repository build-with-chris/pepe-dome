import { db } from '@/lib/buchung/db'
import { kindSchema } from '@/lib/buchung/eingaben'
import { legeKindAn } from '@/lib/buchung/person'
import { protokolliere } from '@/lib/buchung/protokoll'
import { lies, route } from '@/lib/buchung/route'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

/** Kind eintragen, wenn der Elternteil vor Ort oder am Telefon bucht. */
export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  const kind = await legeKindAn(params.id, await lies(request, kindSchema))
  await protokolliere(db, {
    actor: `team:${wache.userId}`,
    action: 'kind.angelegt',
    entity: 'customer',
    entityId: params.id,
  })
  return kind
})
