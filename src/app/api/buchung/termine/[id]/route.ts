import { db } from '@/lib/buchung/db'
import { leseSitzung } from '@/lib/buchung/kunden-auth'
import { ladeTermin } from '@/lib/buchung/kursplan'
import { route } from '@/lib/buchung/route'

export const dynamic = 'force-dynamic'

/**
 * GET /api/buchung/termine/<id>?kind=<Id>
 *
 * Termin mit den Zahlungsarten, die für die angemeldete Person gelten, dazu
 * wer angemeldet ist und welche Kinder es im Konto gibt.
 */
export const GET = route(async (request, { id }) => {
  const sitzung = await leseSitzung()
  const kunde = sitzung?.kunde ?? null
  const termin = await ladeTermin(id, kunde, request.nextUrl.searchParams.get('kind'))
  const kinder = kunde
    ? await db.participant.findMany({
        where: { customerId: kunde.id },
        select: { id: true, firstName: true, birthYear: true },
        orderBy: { createdAt: 'asc' },
      })
    : []
  return { termin, angemeldet: Boolean(sitzung), name: kunde?.name ?? null, kinder }
})
