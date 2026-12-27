import { botGrund } from '@/lib/bot-schutz'
import { codeSchema } from '@/lib/buchung/eingaben'
import { fordereCodeAn } from '@/lib/buchung/kunden-auth'
import { lies, route, spracheVon } from '@/lib/buchung/route'
import { getClientIdentifier } from '@/lib/rate-limit'

/** POST: Anmeldecode per Mail. Die Antwort verrät nicht, ob es das Konto schon gibt. */
export const POST = route(async (request) => {
  const eingabe = await lies(request, codeSchema)
  // Zu schnell ist hier kein Merkmal: Der Browser füllt die Adresse oft selbst
  // aus. Gegen Missbrauch begrenzt fordereCodeAn die Zahl der Codes.
  const grund = botGrund(eingabe)
  if (grund && grund !== 'zu-schnell') return
  await fordereCodeAn({ email: eingabe.email, locale: spracheVon(request), ip: getClientIdentifier(request) })
})
