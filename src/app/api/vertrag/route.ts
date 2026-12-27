import { vertragSchema } from '@/lib/buchung/eingaben'
import { nimmErklaerungAn } from '@/lib/buchung/erklaerungen'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit'

/** POST: Kündigung oder Widerruf ohne Anmeldung. Der Eingang wird per Mail bestätigt. */
export const POST = route(async (request) => {
  const eingabe = await lies(request, vertragSchema)
  // Nur die Falle für Bots, und mit Fehlermeldung: Eine echte Erklärung darf
  // nie still verschwinden.
  if (eingabe.website) throw new BuchungsFehler('EINGABE')
  const grenze = checkRateLimit(`vertrag:${getClientIdentifier(request)}`, {
    maxRequests: 10,
    windowMs: 15 * 60_000,
  })
  if (!grenze.allowed) throw new BuchungsFehler('ZU_VIELE_VERSUCHE')
  const eingang = await nimmErklaerungAn(eingabe)
  verschickeGleich()
  return { eingang }
})
