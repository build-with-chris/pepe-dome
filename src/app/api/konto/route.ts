import { loescheStripeKunden } from '@/lib/buchung/bezahlen'
import { db } from '@/lib/buchung/db'
import { profilSchema } from '@/lib/buchung/eingaben'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { anonymisiere, ladeKonto } from '@/lib/buchung/konto'
import { brauchtKunde, leseSitzung, loescheZugang, meldeAb } from '@/lib/buchung/kunden-auth'
import { lies, route, spracheVon, verschickeGleich } from '@/lib/buchung/route'

export const dynamic = 'force-dynamic'

/** GET: `null` ohne Anmeldung, `{ email, konto: null }` ohne Namen, sonst das ganze Konto. */
export const GET = route(async () => {
  const sitzung = await leseSitzung()
  if (!sitzung) return null
  return { email: sitzung.email, konto: sitzung.kunde ? await ladeKonto(sitzung.kunde) : null }
})

/** PATCH: Profil ändern, beim ersten Mal wird das Konto dabei angelegt. */
export const PATCH = route(async (request) => {
  const sitzung = await leseSitzung()
  if (!sitzung) throw new BuchungsFehler('NICHT_ANGEMELDET')
  const { locale, ...eingabe } = await lies(request, profilSchema)
  if (sitzung.kunde) {
    await db.customer.update({ where: { id: sitzung.kunde.id }, data: { ...eingabe, locale } })
    return
  }
  // Ein Doppelklick legt nur ein Konto an.
  await db.customer.createMany({
    data: [{ ...eingabe, authUserId: sitzung.authUserId, email: sitzung.email, locale: locale ?? spracheVon(request) }],
    skipDuplicates: true,
  })
})

/** DELETE: Konto löschen. Belege bleiben ohne Personenbezug. */
export const DELETE = route(async () => {
  const kunde = await brauchtKunde()
  const authUserId = await anonymisiere({ customerId: kunde.id, actor: `kunde:${kunde.id}` })
  await meldeAb()
  if (authUserId) await loescheZugang(authUserId)
  verschickeGleich(loescheStripeKunden)
})
