import { db } from '@/lib/buchung/db'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { alsKalender } from '@/lib/buchung/kalender'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route } from '@/lib/buchung/route'

/** GET: gebuchter Termin als ICS-Datei. */
export const GET = route(async (_request, { id }) => {
  const kunde = await brauchtKunde()
  const b = await db.booking.findFirst({
    where: { id, customerId: kunde.id, status: 'BESTAETIGT' },
    include: { session: { include: { course: true } } },
  })
  if (!b) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const { course, startsAt, endsAt } = b.session
  return new Response(alsKalender({ id: b.id, titel: course.title, von: startsAt, bis: endsAt }), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="pepe-dome-kurs.ics"',
      'Cache-Control': 'private, no-store',
    },
  })
})
