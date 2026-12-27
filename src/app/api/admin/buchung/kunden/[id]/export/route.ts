import { NextResponse } from 'next/server'
import { db } from '@/lib/buchung/db'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { exportiereDaten } from '@/lib/buchung/konto'
import { protokolliere } from '@/lib/buchung/protokoll'
import { route } from '@/lib/buchung/route'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

/** Auskunft an eine Person als Datei. */
export const GET = route(async (_request, params) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  if (!(await db.customer.count({ where: { id: params.id } }))) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const daten = await exportiereDaten(params.id, { mitNotiz: true })
  await protokolliere(db, {
    actor: `team:${wache.userId}`,
    action: 'konto.exportiert',
    entity: 'customer',
    entityId: params.id,
  })
  return new NextResponse(JSON.stringify(daten, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="auskunft-${params.id}.json"`,
      'Cache-Control': 'private, no-store',
    },
  })
})
