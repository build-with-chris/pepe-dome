import { oeffnePortal } from '@/lib/buchung/bezahlen'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route, spracheVon } from '@/lib/buchung/route'

/** POST: Kundenportal von Stripe für Zahlungsart und Abo-Rechnungen. */
export const POST = route(async (request) => ({
  weiter: await oeffnePortal((await brauchtKunde()).id, spracheVon(request)),
}))
