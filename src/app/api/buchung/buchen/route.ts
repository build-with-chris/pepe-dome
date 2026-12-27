import { oeffneKaufSeite, schliesseSeite } from '@/lib/buchung/bezahlen'
import { buche } from '@/lib/buchung/buchen'
import { buchenSchema } from '@/lib/buchung/eingaben'
import { brichKaufAb } from '@/lib/buchung/kaeufe'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { lies, route, spracheVon, verschickeGleich } from '@/lib/buchung/route'
import { stripeBereit } from '@/lib/buchung/schalter'

/** POST /api/buchung/buchen. Antwort enthält `weiter`, wenn online bezahlt werden muss. */
export const POST = route(async (request) => {
  const kunde = await brauchtKunde()
  const eingabe = await lies(request, buchenSchema)
  const { booking, purchase, alteSitzung } = await buche({
    sessionId: eingabe.sessionId,
    customerId: kunde.id,
    participantId: eingabe.participantId ?? null,
    tarif: eingabe.tarif,
    actor: `kunde:${kunde.id}`,
    stripe: stripeBereit(),
  })
  verschickeGleich(alteSitzung ? () => schliesseSeite(alteSitzung) : undefined)
  if (!purchase) return { buchung: booking.id, weiter: null }
  try {
    const sprache = spracheVon(request)
    const weiter = await oeffneKaufSeite(purchase, sprache, `/${sprache}/kursplan?termin=${booking.sessionId}`)
    return { buchung: booking.id, weiter }
  } catch (e) {
    // Ohne Bezahlseite darf der Platz nicht blockiert bleiben.
    await brichKaufAb(purchase.id, 'FEHLGESCHLAGEN')
    throw e
  }
})
