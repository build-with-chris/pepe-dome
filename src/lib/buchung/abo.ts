/**
 * Abos. Führend ist Stripe: Bei jedem Ereignis wird das Abo dort neu gelesen
 * und hier nachgezogen. So spielt es keine Rolle, in welcher Reihenfolge die
 * Meldungen ankommen.
 */

import type { Membership, MembershipStatus } from '@prisma/client'
import type Stripe from 'stripe'
import { db, transaktion } from './db'
import { BuchungsFehler } from './fehler'
import { aboMail } from './mails'
import { protokolliere } from './protokoll'
import { ladeRegeln } from './regeln'
import { stripeClient } from './stripe-client'
import { storniere } from './stornieren'
import { stelleEin } from './warteschlange'
import { berlinTag, berlinZuUtc, plusMonate } from './zeit'

const STATUS: Record<string, MembershipStatus> = {
  active: 'AKTIV',
  trialing: 'AKTIV',
  past_due: 'ZAHLUNG_FEHLGESCHLAGEN',
  unpaid: 'ZAHLUNG_FEHLGESCHLAGEN',
  incomplete: 'ZAHLUNG_AUSSTEHEND',
  incomplete_expired: 'BEENDET',
  paused: 'PAUSIERT',
  canceled: 'BEENDET',
}

const datum = (sekunden: number | null | undefined) => (sekunden ? new Date(sekunden * 1000) : null)

export function mindestlaufzeitEnde(start: Date, monate: number): Date | null {
  return monate > 0 ? berlinZuUtc(plusMonate(berlinTag(start), monate), '00:00') : null
}

/**
 * Bis wann wirklich bezahlt ist. Stripe meldet bei jeder Verlängerung erst den
 * neuen Zeitraum als aktiv und bucht danach ab. Scheitert das, gilt der Beginn
 * des unbezahlten Zeitraums, und nie später als bisher.
 */
function bezahltBis(
  status: MembershipStatus,
  bisher: Date | null,
  zeitraum: { start: Date | null; ende: Date | null }
): Date | null {
  if (status === 'AKTIV') return zeitraum.ende
  if (status !== 'ZAHLUNG_FEHLGESCHLAGEN' || !zeitraum.start) return bisher
  return bisher && bisher < zeitraum.start ? bisher : zeitraum.start
}

export async function gleicheAboAb(stripeSubscriptionId: string): Promise<Membership | null> {
  const s: Stripe.Subscription = await stripeClient().subscriptions.retrieve(stripeSubscriptionId)
  const membershipId = s.metadata?.membershipId
  const paidUntil = datum(s.items.data[0]?.current_period_end)
  const status: MembershipStatus = s.pause_collection ? 'PAUSIERT' : (STATUS[s.status] ?? 'ZAHLUNG_AUSSTEHEND')

  const abo = await transaktion(async (tx) => {
    const vorher = await tx.membership.findFirst({
      where: { OR: [{ stripeSubscriptionId: s.id }, ...(membershipId ? [{ id: membershipId }] : [])] },
      include: { customer: true, product: true, participant: true },
    })
    if (!vorher) return null
    await tx.$queryRaw`SELECT id FROM memberships WHERE id = ${vorher.id} FOR UPDATE`
    const jetzt = await tx.membership.findUniqueOrThrow({ where: { id: vorher.id } })

    const start = datum(s.start_date) ?? jetzt.startedAt
    const cancelAt = datum(s.cancel_at) ?? (s.cancel_at_period_end ? paidUntil : null)
    const neu = await tx.membership.update({
      where: { id: jetzt.id },
      data: {
        stripeSubscriptionId: s.id,
        status,
        startedAt: start,
        paidUntil: bezahltBis(status, jetzt.paidUntil, {
          start: datum(s.items.data[0]?.current_period_start),
          ende: paidUntil,
        }),
        minTermEnd: jetzt.minTermEnd ?? mindestlaufzeitEnde(start, vorher.product?.minMonths ?? 0),
        cancelAt,
        endedAt: status === 'BEENDET' ? (jetzt.endedAt ?? datum(s.ended_at) ?? new Date()) : null,
      },
    })

    const { stornoStunden } = await ladeRegeln(tx)
    const melde = (art: 'START' | 'ZAHLUNG_FEHLT' | 'KUENDIGUNG' | 'ENDE', key: string, endet?: Date | null) =>
      stelleEin(tx, {
        key: `abo:${neu.id}:${key}`,
        kind: 'abo',
        an: vorher.customer.email,
        mail: aboMail({ ...vorher.customer, kind: vorher.participant?.firstName }, { art, abo: neu, endet, stornoStunden }),
      })
    if (status === 'AKTIV') await melde('START', 'start')
    if (status === 'ZAHLUNG_FEHLGESCHLAGEN' && jetzt.status !== status) {
      await melde('ZAHLUNG_FEHLT', `fehlt:${paidUntil?.getTime()}`)
    }
    if (cancelAt && jetzt.cancelAt?.getTime() !== cancelAt.getTime()) {
      await melde('KUENDIGUNG', `kuendigung:${cancelAt.getTime()}`, cancelAt)
    }
    if (status === 'BEENDET' && jetzt.status !== 'BEENDET' && jetzt.stripeSubscriptionId) await melde('ENDE', 'ende')
    return neu
  })
  if (abo) await loeseBuchungenNachEnde(abo)
  return abo
}

/** Termine nach dem Ende des Abos sind nicht mehr gedeckt. */
async function loeseBuchungenNachEnde(abo: Membership): Promise<void> {
  const ende = abo.status === 'BEENDET' ? (abo.endedAt ?? new Date()) : abo.cancelAt
  if (!ende) return
  const ab = new Date(Math.max(ende.getTime(), Date.now()))
  const buchungen = await db.booking.findMany({
    where: { membershipId: abo.id, status: 'BESTAETIGT', attendance: 'OFFEN', session: { startsAt: { gte: ab } } },
  })
  for (const b of buchungen) {
    try {
      await storniere({ bookingId: b.id, actor: 'system', grund: 'ABO_ENDE' })
    } catch (e) {
      if (!(e instanceof BuchungsFehler)) throw e
    }
  }
}

/**
 * Bezahlte Rechnung eines Abos als Umsatz festhalten. `betrag` ist, was
 * wirklich eingezogen wurde.
 */
export async function haltAboZahlungFest(rechnung: Stripe.Invoice): Promise<void> {
  const verweis = rechnung.parent?.subscription_details?.subscription
  const id = typeof verweis === 'string' ? verweis : verweis?.id
  if (!id) return
  const abo = await gleicheAboAb(id)
  if (!abo || rechnung.amount_paid <= 0) return
  await db.purchase.createMany({
    data: [
      {
        customerId: abo.customerId,
        productId: abo.productId,
        productName: abo.name,
        amountCent: rechnung.amount_paid,
        method: 'STRIPE',
        status: 'BEZAHLT',
        paidAt: datum(rechnung.status_transitions?.paid_at) ?? new Date(),
        stripeInvoiceId: rechnung.id,
      },
    ],
    skipDuplicates: true,
  })
}

/** Wann eine Kündigung von heute wirkt: Ende des bezahlten Monats, frühestens Ende der Mindestlaufzeit, nie rückwirkend. */
export function kuendigungsTermin(abo: Pick<Membership, 'paidUntil' | 'minTermEnd'>, jetzt = new Date()): Date {
  return new Date(Math.max(jetzt.getTime(), abo.paidUntil?.getTime() ?? 0, abo.minTermEnd?.getTime() ?? 0))
}

/** `customerId` ist Pflicht, wenn die Person selbst kündigt. */
export async function kuendigeAbo(o: { membershipId: string; customerId?: string; actor: string }): Promise<Date> {
  const abo = await db.membership.findFirst({ where: { id: o.membershipId, customerId: o.customerId } })
  if (!abo?.stripeSubscriptionId) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (abo.status === 'BEENDET') throw new BuchungsFehler('NICHT_MOEGLICH')
  if (abo.cancelAt) return abo.cancelAt
  const termin = kuendigungsTermin(abo)
  const zumMonatsende = !abo.minTermEnd || termin.getTime() !== abo.minTermEnd.getTime()
  await stripeClient().subscriptions.update(
    abo.stripeSubscriptionId,
    zumMonatsende
      ? { cancel_at_period_end: true }
      : { cancel_at: Math.floor(termin.getTime() / 1000), proration_behavior: 'none' }
  )
  await protokolliere(db, { actor: o.actor, action: 'abo.gekuendigt', entity: 'membership', entityId: abo.id })
  const neu = await gleicheAboAb(abo.stripeSubscriptionId)
  return neu?.cancelAt ?? termin
}

/** Pause durch das Team: kein Einzug und keine Buchungen, bis sie endet. */
export async function pausiereAbo(o: { membershipId: string; pausieren: boolean; actor: string }): Promise<void> {
  const abo = await db.membership.findUnique({ where: { id: o.membershipId } })
  if (!abo?.stripeSubscriptionId || abo.status === 'BEENDET') throw new BuchungsFehler('NICHT_MOEGLICH')
  await stripeClient().subscriptions.update(abo.stripeSubscriptionId, {
    pause_collection: o.pausieren ? { behavior: 'void' } : null,
  })
  await protokolliere(db, {
    actor: o.actor,
    action: o.pausieren ? 'abo.pausiert' : 'abo.fortgesetzt',
    entity: 'membership',
    entityId: abo.id,
  })
  await gleicheAboAb(abo.stripeSubscriptionId)
}
