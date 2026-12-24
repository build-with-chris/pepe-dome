import { NextRequest, NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import prisma from '@/lib/prisma'
import { sortByEventStart } from '@/lib/event-time'
import { heuteInMuenchen, istTag, wochenbildFilter } from '@/lib/wochenbild/termine'

/**
 * GET /api/admin/wochenbild?start=JJJJ-MM-TT
 *
 * Die Termine, die für das Wochenbild infrage kommen. Ohne `start` ab heute.
 */
export async function GET(request: NextRequest) {
  const guard = await requireApiRole(ROLES.VIEWER)
  if (guard.response) return guard.response

  const start = request.nextUrl.searchParams.get('start') ?? heuteInMuenchen()
  if (!istTag(start)) {
    return NextResponse.json({ error: 'Ungültiges Startdatum' }, { status: 400 })
  }

  const termine = await prisma.event.findMany({
    where: wochenbildFilter(start),
    select: {
      id: true,
      title: true,
      date: true,
      endDate: true,
      time: true,
      endTime: true,
      imageUrl: true,
      soldOut: true,
    },
    orderBy: { date: 'asc' },
  })

  return NextResponse.json({ start, termine: sortByEventStart(termine) })
}
