/**
 * Was nach einer Zahlung passiert: Platz bestätigen oder Karte ausstellen.
 * Kommt das Geld zu spät und der Kurs ist voll, geht es zurück.
 */

import type { Pass, Product, Purchase, PurchaseMethod } from '@prisma/client'
import { meldeBuchung } from './buchen'
import { istDoppelt, transaktion, type Tx } from './db'
import { BuchungsFehler } from './fehler'
import { bucheEintrag, gueltigBis, kartenStand } from './karten'
import { kaufMail } from './mails'
import { freiePlaetze, sperreTermin } from './plaetze'
import { protokolliere } from './protokoll'
import { ladeRegeln } from './regeln'
import { raeumeFristen } from './warteliste'
import { stelleEin } from './warteschlange'

/** Karte samt Startguthaben anlegen. */
export async function stelleKarteAus(
  tx: Tx,
  o: {
    id?: string
    customerId: string
    product: Pick<Product, 'name' | 'area'> & { id: string | null }
    units: number
    validUntil: Date
    purchaseId?: string
    actor: string
    reason?: string
  }
): Promise<Pass> {
  const karte = await tx.pass.create({
    data: {
      id: o.id,
      customerId: o.customerId,
      productId: o.product.id,
      purchaseId: o.purchaseId,
      name: o.product.name,
      area: o.product.area,
      validUntil: o.validUntil,
      createdBy: o.actor,
    },
  })
  await bucheEintrag(tx, {
    passId: karte.id,
    type: 'KAUF',
    units: o.units,
    reserved: 0,
    key: `${karte.id}:kauf`,
    actor: o.actor,
    reason: o.reason,
  })
  return karte
}

/**
 * Zahlung ist da. Darf beliebig oft gerufen werden, nur der erste Aufruf
 * bewirkt etwas.
 */
export function erfuelleKauf(o: {
  purchaseId: string
  paymentIntentId?: string | null
  jetzt?: Date
}): Promise<'erfuellt' | 'schon' | 'zu_spaet'> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    const booking0 = await tx.booking.findUnique({ where: { purchaseId: o.purchaseId } })
    // Reihenfolge der Sperren: erst der Termin, dann der Kauf.
    const termin = booking0 ? await sperreTermin(tx, booking0.sessionId) : null
    const { count } = await tx.purchase.updateMany({
      where: { id: o.purchaseId, status: { in: ['OFFEN', 'ABGEBROCHEN', 'FEHLGESCHLAGEN'] } },
      data: { status: 'BEZAHLT', paidAt: jetzt, stripePaymentIntentId: o.paymentIntentId ?? undefined },
    })
    if (count === 0) return 'schon'
    const kauf = await tx.purchase.findUniqueOrThrow({
      where: { id: o.purchaseId },
      include: { product: true, customer: true },
    })

    if (booking0 && termin) {
      const regeln = await ladeRegeln(tx)
      await raeumeFristen(tx, termin.id, jetzt)
      const booking = await tx.booking.update({ where: { id: booking0.id }, data: { paymentStatus: 'BEZAHLT' } })
      const abgelaufen = booking.status === 'ABGELAUFEN'
      if (abgelaufen) {
        const doppelt = await tx.booking.count({
          where: {
            sessionId: termin.id,
            customerId: booking.customerId,
            participantId: booking.participantId,
            status: { in: ['RESERVIERT', 'BESTAETIGT'] },
          },
        })
        const nochDa =
          termin.status === 'GEPLANT' && termin.startsAt > jetzt && (await freiePlaetze(tx, termin, jetzt)) > 0
        if (doppelt > 0 || !nochDa) return 'zu_spaet'
      } else if (booking.status !== 'RESERVIERT') {
        return 'zu_spaet'
      }
      const bestaetigt = await tx.booking.update({
        where: { id: booking.id },
        data: { status: 'BESTAETIGT', heldUntil: null },
      })
      await meldeBuchung(tx, {
        booking: bestaetigt,
        termin,
        tarif: { art: 'ONLINE', id: kauf.productId ?? '', name: kauf.productName, priceCent: kauf.amountCent },
        regeln,
        jetzt,
      })
      return 'erfuellt'
    }

    if (kauf.product?.type === 'KARTE' && kauf.product.units) {
      const validUntil = gueltigBis(jetzt, kauf.product.validityMonths)
      await stelleKarteAus(tx, {
        customerId: kauf.customerId,
        product: { ...kauf.product, name: kauf.productName },
        units: kauf.product.units,
        validUntil,
        purchaseId: kauf.id,
        actor: 'system',
      })
      await stelleEin(tx, {
        key: `kauf:${kauf.id}`,
        kind: 'kauf',
        an: kauf.customer.email,
        mail: kaufMail(kauf.customer, {
          name: kauf.productName,
          betragCent: kauf.amountCent,
          einheiten: kauf.product.units,
          gueltigBis: validUntil,
          stornoStunden: (await ladeRegeln(tx)).stornoStunden,
        }),
      })
    }
    return 'erfuellt'
  })
}

/** Bezahlseite abgelaufen oder Zahlung abgelehnt: Platz sofort freigeben. */
export function brichKaufAb(purchaseId: string, status: 'ABGEBROCHEN' | 'FEHLGESCHLAGEN'): Promise<void> {
  return transaktion(async (tx) => {
    const { count } = await tx.purchase.updateMany({ where: { id: purchaseId, status: 'OFFEN' }, data: { status } })
    if (count === 0) return
    await tx.booking.updateMany({
      where: { purchaseId, status: 'RESERVIERT' },
      data: { status: 'ABGELAUFEN' },
    })
  })
}

/**
 * Karte durch das Team: Barverkauf im Dome oder Übernahme einer alten Karte
 * aus Eversports. `betragCent` null heißt Übernahme, es entsteht kein Umsatz.
 * `key` wird zur Id der Karte: Zweimal abgesendet gibt es trotzdem nur eine.
 */
export function stelleKarteFuerTeamAus(o: {
  key?: string
  customerId: string
  productId: string
  units: number
  betragCent: number | null
  method: Exclude<PurchaseMethod, 'STRIPE'>
  validUntil?: Date
  reason?: string
  actor: string
  jetzt?: Date
}): Promise<Pass> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    const schon = o.key ? await tx.pass.findUnique({ where: { id: o.key } }) : null
    if (schon) {
      if (schon.customerId !== o.customerId) throw new BuchungsFehler('NICHT_MOEGLICH')
      return schon
    }
    const product = await tx.product.findFirst({ where: { id: o.productId, type: 'KARTE' } })
    const customer = await tx.customer.findUnique({ where: { id: o.customerId } })
    if (!product || !customer || customer.anonymizedAt) throw new BuchungsFehler('NICHT_GEFUNDEN')
    const validUntil = o.validUntil ?? gueltigBis(jetzt, product.validityMonths)
    const kauf: Purchase | null =
      o.betragCent === null
        ? null
        : await tx.purchase.create({
            data: {
              customerId: customer.id,
              productId: product.id,
              productName: product.name,
              amountCent: o.betragCent,
              method: o.method,
              status: 'BEZAHLT',
              paidAt: jetzt,
              createdBy: o.actor,
            },
          })
    const karte = await stelleKarteAus(tx, {
      id: o.key,
      customerId: customer.id,
      product,
      units: o.units,
      validUntil,
      purchaseId: kauf?.id,
      actor: o.actor,
      reason: o.reason,
    })
    await protokolliere(tx, {
      actor: o.actor,
      action: kauf ? 'karte.verkauft' : 'karte.uebernommen',
      entity: 'pass',
      entityId: karte.id,
      details: { einheiten: o.units, betragCent: o.betragCent },
    })
    return karte
  }).catch((e) => {
    if (istDoppelt(e)) throw new BuchungsFehler('NICHT_MOEGLICH')
    throw e
  })
}

/** Guthaben von Hand korrigieren. Der Grund ist Pflicht und bleibt im Journal. */
export function korrigiereKarte(o: { passId: string; units: number; reason: string; key: string; actor: string }) {
  return transaktion(async (tx) => {
    if (!(await tx.pass.findUnique({ where: { id: o.passId } }))) throw new BuchungsFehler('NICHT_GEFUNDEN')
    const key = `${o.passId}:korrektur:${o.key}`
    // Erst sperren, dann nachsehen. Sonst stünde ein Doppelklick zweimal im Protokoll.
    await tx.$queryRaw`SELECT id FROM passes WHERE id = ${o.passId} FOR UPDATE`
    if (await tx.passEntry.findUnique({ where: { key } })) return kartenStand(tx, o.passId)
    const stand = await bucheEintrag(tx, {
      passId: o.passId,
      type: 'KORREKTUR',
      units: o.units,
      reserved: 0,
      key,
      actor: o.actor,
      reason: o.reason,
    })
    await protokolliere(tx, {
      actor: o.actor,
      action: 'karte.korrigiert',
      entity: 'pass',
      entityId: o.passId,
      details: { einheiten: o.units },
    })
    return stand
  })
}
