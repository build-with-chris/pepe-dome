/**
 * Meldungen von Stripe verarbeiten. Die Signatur ist hier schon geprüft.
 *
 * Jedes Ereignis steht mit seiner Id in stripe_events. Fertig verarbeitete
 * werden übersprungen, gescheiterte darf Stripe erneut zustellen. Alle
 * Verarbeiter vertragen Wiederholungen.
 */

import type Stripe from 'stripe'
import { gleicheAboAb, haltAboZahlungFest } from './abo'
import { db } from './db'
import { erstatteFaellige, uebernimmErstattung } from './erstattungen'
import { brichKaufAb, erfuelleKauf } from './kaeufe'

const idVon = (x: string | { id: string } | null | undefined) => (typeof x === 'string' ? x : x?.id)

async function verarbeite(e: Stripe.Event): Promise<void> {
  switch (e.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const s = e.data.object
      const abo = idVon(s.subscription)
      if (abo) await gleicheAboAb(abo)
      if (s.metadata?.purchaseId && s.payment_status === 'paid') {
        const kauf = await db.purchase.findUnique({ where: { id: s.metadata.purchaseId } })
        if (!kauf) return
        if (s.currency !== 'eur' || s.amount_total !== kauf.amountCent) {
          throw new Error(`Betrag passt nicht zum Kauf ${kauf.id}`)
        }
        const ergebnis = await erfuelleKauf({ purchaseId: kauf.id, paymentIntentId: idVon(s.payment_intent) })
        if (ergebnis === 'zu_spaet') await erstatteFaellige()
      }
      return
    }
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed': {
      const s = e.data.object
      if (s.metadata?.purchaseId) {
        await brichKaufAb(
          s.metadata.purchaseId,
          e.type === 'checkout.session.expired' ? 'ABGEBROCHEN' : 'FEHLGESCHLAGEN'
        )
      }
      if (s.metadata?.membershipId) {
        await db.membership.updateMany({
          where: { id: s.metadata.membershipId, status: 'ZAHLUNG_AUSSTEHEND', stripeSubscriptionId: null },
          data: { status: 'BEENDET', endedAt: new Date() },
        })
      }
      return
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed':
      await gleicheAboAb(e.data.object.id)
      return
    case 'invoice.paid':
      await haltAboZahlungFest(e.data.object)
      return
    case 'invoice.payment_failed': {
      const abo = idVon(e.data.object.parent?.subscription_details?.subscription)
      if (abo) await gleicheAboAb(abo)
      return
    }
    case 'charge.refunded': {
      const zahlung = idVon(e.data.object.payment_intent)
      const kauf = zahlung
        ? await db.purchase.findUnique({ where: { stripePaymentIntentId: zahlung } })
        : null
      if (kauf) await uebernimmErstattung(kauf.id, e.data.object.amount_refunded)
      return
    }
  }
}

export async function nimmEreignisAn(e: Stripe.Event): Promise<'verarbeitet' | 'schon'> {
  await db.stripeEvent.createMany({ data: [{ id: e.id, type: e.type }], skipDuplicates: true })
  const bekannt = await db.stripeEvent.findUniqueOrThrow({ where: { id: e.id } })
  if (bekannt.processedAt) return 'schon'
  try {
    await verarbeite(e)
  } catch (fehler) {
    const text = fehler instanceof Error ? fehler.message : String(fehler)
    await db.stripeEvent.update({ where: { id: e.id }, data: { error: text.slice(0, 500) } })
    throw fehler
  }
  await db.stripeEvent.update({ where: { id: e.id }, data: { processedAt: new Date(), error: null } })
  return 'verarbeitet'
}
