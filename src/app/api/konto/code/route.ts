import { botGrund } from '@/lib/bot-schutz'
import { codeSchema } from '@/lib/buchung/eingaben'
import { fordereCodeAn } from '@/lib/buchung/kunden-auth'
import { lies, route, spracheVon } from '@/lib/buchung/route'
import { getClientIdentifier } from '@/lib/rate-limit'

/** POST: Anmeldecode per Mail. Die Antwort verrät nicht, ob es das Konto schon gibt. */
export const POST = route(async (request) => {
  const eingabe = await lies(request, codeSchema)
  if (botGrund(eingabe)) return
  await fordereCodeAn({ email: eingabe.email, locale: spracheVon(request), ip: getClientIdentifier(request) })
})
