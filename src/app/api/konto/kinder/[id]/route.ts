import { db } from '@/lib/buchung/db'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route } from '@/lib/buchung/route'

/** DELETE: Kind entfernen. Geht nur, solange es dafür nie eine Buchung gab. */
export const DELETE = route(async (_request, { id }) => {
  const kunde = await brauchtKunde()
  const eigenes = { participantId: id, customerId: kunde.id }
  const benutzt =
    (await db.booking.count({ where: eigenes })) +
    (await db.membership.count({ where: eigenes })) +
    (await db.waitlistEntry.count({ where: eigenes }))
  if (benutzt > 0) {
    throw new BuchungsFehler(
      'NICHT_MOEGLICH',
      'Für dieses Kind gibt es schon Buchungen. Schreib uns, wenn es gelöscht werden soll.'
    )
  }
  const { count } = await db.participant.deleteMany({ where: { id, customerId: kunde.id } })
  if (count === 0) throw new BuchungsFehler('NICHT_GEFUNDEN')
})
