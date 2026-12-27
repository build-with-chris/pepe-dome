/**
 * Geld zurück. Fällige Erstattungen stehen nirgends extra, sie ergeben sich
 * aus den Daten. So geht keine verloren, wenn Stripe gerade nicht antwortet.
 */

import type { Prisma } from '@prisma/client'
import { db, transaktion } from './db'
import { BuchungsFehler } from './fehler'
import { bucheEintrag } from './karten'
import { erstattungsMail } from './mails'
import { protokolliere } from './protokoll'
import { stripeBereit } from './schalter'
import { stripeClient } from './stripe-client'
import { stelleEin } from './warteschlange'

/** Schlüssel im Karten-Journal: Statt der Gutschrift soll das Geld zurück. */
const geldStattGutschrift = (purchaseId: string) => `${purchaseId}:geld-zurueck`

/**
 * Online bezahlt, aber der Platz ist weg oder rechtzeitig storniert. Gibt es
 * dafür eine Gutschrift, geht das Geld erst auf Wunsch zurück.
 */
export const FAELLIG = {
  method: 'STRIPE',
  status: 'BEZAHLT',
  stripePaymentIntentId: { not: null },
  booking: { is: { status: { in: ['STORNIERT', 'ABGELAUFEN'] }, lateCancel: false } },
  OR: [
    { pass: { is: null } },
    { pass: { is: { entries: { some: { type: 'ERSTATTUNG', key: { endsWith: ':geld-zurueck' } } } } } },
  ],
} satisfies Prisma.PurchaseWhereInput

/** Neuen Erstattungsstand übernehmen. Zählt nur hoch, nie herunter. */
export async function uebernimmErstattung(purchaseId: string, refundedCent: number): Promise<void> {
  await transaktion(async (tx) => {
    await tx.$queryRaw`SELECT id FROM purchases WHERE id = ${purchaseId} FOR UPDATE`
    const kauf = await tx.purchase.findUnique({
      where: { id: purchaseId },
      include: { customer: true, booking: true },
    })
    if (!kauf || refundedCent <= kauf.refundedCent) return
    const summe = Math.min(refundedCent, kauf.amountCent)
    const voll = summe >= kauf.amountCent
    await tx.purchase.update({
      where: { id: kauf.id },
      data: { refundedCent: summe, status: voll ? 'ERSTATTET' : 'TEILERSTATTET' },
    })
    if (kauf.booking && voll) {
      await tx.booking.update({ where: { id: kauf.booking.id }, data: { paymentStatus: 'ERSTATTET' } })
    }
    await stelleEin(tx, {
      key: `erstattung:${kauf.id}:${summe}`,
      kind: 'erstattung',
      an: kauf.customer.email,
      mail: erstattungsMail(kauf.customer, {
        name: kauf.productName,
        betragCent: summe - kauf.refundedCent,
        zuSpaet: kauf.booking?.status === 'ABGELAUFEN',
      }),
    })
  })
}

async function zahleZurueck(kauf: {
  id: string
  stripePaymentIntentId: string | null
  refundedCent: number
}, betragCent: number): Promise<void> {
  if (!kauf.stripePaymentIntentId) throw new BuchungsFehler('NICHT_MOEGLICH')
  const summe = kauf.refundedCent + betragCent
  await stripeClient().refunds.create(
    { payment_intent: kauf.stripePaymentIntentId, amount: betragCent, metadata: { purchaseId: kauf.id } },
    // Gleiche Zielsumme, gleicher Schlüssel: Ein zweiter Lauf zahlt nicht doppelt.
    { idempotencyKey: `erstattung-${kauf.id}-${summe}` }
  )
  await uebernimmErstattung(kauf.id, summe)
}

/** Nach jeder Stornierung und im Cron. Fehler werden beim nächsten Lauf wiederholt. */
export async function erstatteFaellige(): Promise<{ erstattet: number; fehler: number }> {
  const ergebnis = { erstattet: 0, fehler: 0 }
  if (!stripeBereit()) return ergebnis
  const faellige = await db.purchase.findMany({ where: FAELLIG, take: 50, orderBy: { paidAt: 'asc' } })
  for (const kauf of faellige) {
    try {
      await zahleZurueck(kauf, kauf.amountCent - kauf.refundedCent)
      ergebnis.erstattet += 1
    } catch (e) {
      ergebnis.fehler += 1
      console.error(`[buchung] Erstattung ${kauf.id} fehlgeschlagen:`, e instanceof Error ? e.message : e)
    }
  }
  return ergebnis
}

/**
 * Kurs ist ausgefallen und die Person möchte ihr Geld statt der Gutschrift.
 * Die Einheit verfällt, damit ist die Erstattung fällig.
 */
export async function nimmGeldStattGutschrift(o: { passId: string; customerId: string }): Promise<void> {
  await transaktion(async (tx) => {
    const karte = await tx.pass.findFirst({
      where: { id: o.passId, customerId: o.customerId },
      include: { purchase: { include: { booking: true } } },
    })
    const kauf = karte?.purchase
    if (!karte || !kauf?.booking) throw new BuchungsFehler('NICHT_GEFUNDEN')
    if (kauf.status !== 'BEZAHLT') throw new BuchungsFehler('NICHT_MOEGLICH')
    await bucheEintrag(tx, {
      passId: karte.id,
      type: 'ERSTATTUNG',
      units: -1,
      reserved: 0,
      key: geldStattGutschrift(kauf.id),
      actor: `kunde:${o.customerId}`,
    })
  })
}

/**
 * Erstattung durch das Team, ganz oder teilweise. Bei Karten verfallen dabei
 * die angegebenen freien Einheiten. Barzahlungen werden nur vermerkt, das Geld
 * gibt das Team selbst zurück.
 */
export async function erstatteVonHand(o: {
  purchaseId: string
  betragCent: number
  einheiten: number
  actor: string
}): Promise<void> {
  // Einheiten zuerst: Scheitert danach die Zahlung, lässt sich das wiederholen.
  // Der Schlüssel sorgt dafür, dass die Einheiten dabei nur einmal verfallen.
  const kauf = await transaktion(async (tx) => {
    await tx.$queryRaw`SELECT id FROM purchases WHERE id = ${o.purchaseId} FOR UPDATE`
    const kauf = await tx.purchase.findUnique({ where: { id: o.purchaseId }, include: { pass: true } })
    if (!kauf) throw new BuchungsFehler('NICHT_GEFUNDEN')
    if (!['BEZAHLT', 'TEILERSTATTET'].includes(kauf.status)) throw new BuchungsFehler('NICHT_MOEGLICH')
    if (o.betragCent <= 0 || o.betragCent > kauf.amountCent - kauf.refundedCent) throw new BuchungsFehler('EINGABE')
    if (kauf.method === 'STRIPE' && !kauf.stripePaymentIntentId) {
      throw new BuchungsFehler('NICHT_MOEGLICH', 'Beiträge aus einem Abo bitte direkt bei Stripe erstatten.')
    }
    if (kauf.pass && o.einheiten > 0) {
      await bucheEintrag(tx, {
        passId: kauf.pass.id,
        type: 'ERSTATTUNG',
        units: -o.einheiten,
        reserved: 0,
        key: `${kauf.id}:erstattung:${kauf.refundedCent + o.betragCent}`,
        actor: o.actor,
      })
    }
    await protokolliere(tx, {
      actor: o.actor,
      action: 'zahlung.erstattet',
      entity: 'purchase',
      entityId: kauf.id,
      details: { betragCent: o.betragCent, einheiten: o.einheiten },
    })
    return kauf
  })
  if (kauf.method === 'STRIPE') await zahleZurueck(kauf, o.betragCent)
  else await uebernimmErstattung(kauf.id, kauf.refundedCent + o.betragCent)
}
