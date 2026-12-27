import { z } from 'zod'
import { db } from '@/lib/buchung/db'
import { erstatteVonHand } from '@/lib/buchung/erstattungen'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { lies, route, verschickeGleich } from '@/lib/buchung/route'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({
  betragCent: z.number().int().min(1),
  einheiten: z.number().int().min(0).max(100),
  /** Stand auf dem Bildschirm. Weicht er ab, war der erste Klick schon da. */
  bisherCent: z.number().int().min(0),
})

export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.SUPER_ADMIN)
  if (wache.response) return wache.response
  const { bisherCent, ...e } = await lies(request, schema)
  const kauf = await db.purchase.findUnique({ where: { id: params.id } })
  if (kauf && kauf.refundedCent !== bisherCent) {
    throw new BuchungsFehler('NICHT_MOEGLICH', 'Hier wurde schon etwas erstattet. Bitte lade die Seite neu.')
  }
  await erstatteVonHand({ ...e, purchaseId: params.id, actor: `team:${wache.userId}` })
  verschickeGleich()
})
