import { z } from 'zod'
import { db } from '@/lib/buchung/db'
import { BuchungsFehler } from '@/lib/buchung/fehler'
import { stelleKarteFuerTeamAus } from '@/lib/buchung/kaeufe'
import { lies, route } from '@/lib/buchung/route'
import { endeDesTages, tagSchema } from '@/lib/buchung/verwaltung'
import { ROLES } from '@/lib/roles'
import { requireApiRole } from '@/lib/roles.server'

const schema = z.object({
  productId: z.string().min(1).max(64),
  art: z.enum(['BAR', 'UEBERWEISUNG', 'UEBERNAHME']),
  units: z.number().int().min(1).max(100),
  gueltigBis: tagSchema.nullable(),
  /** Bleibt beim erneuten Absenden gleich, damit nur eine Karte entsteht. */
  key: z.uuid(),
})

/** Der Preis kommt vom Produkt. Eine Übernahme aus Eversports ist kein Umsatz. */
export const POST = route(async (request, params) => {
  const wache = await requireApiRole(ROLES.EDITOR)
  if (wache.response) return wache.response
  const e = await lies(request, schema)
  const produkt = await db.product.findFirst({ where: { id: e.productId, type: 'KARTE' } })
  if (!produkt) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const uebernahme = e.art === 'UEBERNAHME'
  const karte = await stelleKarteFuerTeamAus({
    key: e.key,
    customerId: params.id,
    productId: produkt.id,
    units: e.units,
    betragCent: uebernahme ? null : produkt.priceCent,
    method: e.art === 'UEBERWEISUNG' ? 'UEBERWEISUNG' : 'BAR',
    validUntil: e.gueltigBis ? endeDesTages(e.gueltigBis) : undefined,
    reason: uebernahme ? 'Übernahme aus Eversports' : undefined,
    actor: `team:${wache.userId}`,
  })
  return { id: karte.id }
})
