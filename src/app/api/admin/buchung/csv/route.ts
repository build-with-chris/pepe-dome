import { NextResponse } from 'next/server'
import { z } from 'zod'
import { exportiereCsv } from '@/lib/buchung/auswertung'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { route } from '@/lib/buchung/route'
import { tagSchema } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({ art: z.enum(['buchungen', 'zahlungen']), von: tagSchema, bis: tagSchema })

export const GET = route(async (request) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  const e = schema.safeParse(Object.fromEntries(request.nextUrl.searchParams))
  if (!e.success) throw new BuchungsFehler('EINGABE')
  const csv = await exportiereCsv({ ...e.data, actor: `team:${wache.userId}` })
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${e.data.art}-${e.data.von}-bis-${e.data.bis}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
})
