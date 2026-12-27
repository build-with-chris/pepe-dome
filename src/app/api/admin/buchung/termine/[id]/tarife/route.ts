import { db } from '@/lib/buchung/db'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { ladeRegeln } from '@/lib/buchung/regeln'
import { route } from '@/lib/buchung/route'
import { ladeTarife } from '@/lib/buchung/tarife'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

/** Womit das Team diese Person für diesen Termin buchen kann. */
export const GET = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  const suche = request.nextUrl.searchParams
  const customerId = suche.get('person')
  const termin = await db.courseSession.findUnique({
    where: { id: params.id },
    include: { course: { include: { offer: true } } },
  })
  if (!customerId || !termin?.course.offer) throw new BuchungsFehler('NICHT_GEFUNDEN')
  return ladeTarife(db, {
    termin: { id: termin.id, startsAt: termin.startsAt, area: termin.course.offer.area },
    customerId,
    participantId: suche.get('kind') || null,
    regeln: await ladeRegeln(db),
    stripe: false,
    jetzt: new Date(),
    team: true,
  })
})
