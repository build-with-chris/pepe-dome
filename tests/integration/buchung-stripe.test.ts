// @vitest-environment node
/**
 * Zahlungen gegen eine echte Datenbank und ein nachgestelltes Stripe.
 *
 * Nachgestellt sind nur die Aufrufe nach außen. Signaturen prüft das echte
 * Stripe-SDK, mit einem erfundenen Schlüssel.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import Stripe from 'stripe'
import { NextRequest } from 'next/server'

const GEHEIM = 'whsec_nur_fuer_tests'
const echt = new Stripe('sk_test_nur_fuer_tests')

const fake = vi.hoisted(() => ({
  sitzungen: [] as Record<string, unknown>[],
  erstattungen: [] as { params: Record<string, unknown>; key?: string }[],
  abos: new Map<string, Record<string, unknown>>(),
  aenderungen: [] as Record<string, unknown>[],
  geloeschteKunden: [] as string[],
  kaputt: false,
}))

vi.mock('@/lib/buchung/stripe-client', () => ({
  stripeClient: () => ({
    webhooks: echt.webhooks,
    customers: {
      create: async () => ({ id: `cus_${Math.random()}` }),
      del: async (id: string) => {
        if (fake.kaputt) throw new Error('Stripe antwortet nicht')
        fake.geloeschteKunden.push(id)
      },
    },
    checkout: {
      sessions: {
        create: async (p: Record<string, unknown>) => {
          if (fake.kaputt) throw new Error('Stripe antwortet nicht')
          fake.sitzungen.push(p)
          return { id: `cs_${fake.sitzungen.length}_${Math.random()}`, url: 'https://checkout.stripe.test/x' }
        },
        expire: async () => ({}),
        list: async () => ({ data: [] }),
      },
    },
    refunds: {
      create: async (params: Record<string, unknown>, o?: { idempotencyKey?: string }) => {
        if (fake.kaputt) throw new Error('Stripe antwortet nicht')
        fake.erstattungen.push({ params, key: o?.idempotencyKey })
        return { id: 're_1' }
      },
    },
    subscriptions: {
      retrieve: async (id: string) => fake.abos.get(id),
      update: async (id: string, p: Record<string, unknown>) => {
        fake.aenderungen.push(p)
        fake.abos.set(id, { ...fake.abos.get(id), ...p })
      },
    },
  }),
}))
vi.mock('next/server', async (original) => ({ ...(await original<typeof import('next/server')>()), after: () => {} }))

import { POST } from '@/app/api/webhooks/stripe/route'
import { kuendigeAbo } from '@/lib/buchung/abo'
import { kaufeKarte, loescheStripeKunden, oeffneKaufSeite, schliesseAboAb } from '@/lib/buchung/bezahlen'
import { buche } from '@/lib/buchung/buchen'
import { db } from '@/lib/buchung/db'
import { erstatteFaellige, erstatteVonHand, nimmGeldStattGutschrift } from '@/lib/buchung/erstattungen'
import { stelleKarteFuerTeamAus } from '@/lib/buchung/kaeufe'
import { kartenStand } from '@/lib/buchung/karten'
import { sageAb, storniere } from '@/lib/buchung/stornieren'
import { abo, inStunden, kundin, mails, produkt, termin } from '../buchung-helfer'

let nr = 0
function melde(type: string, object: Record<string, unknown>, o: { id?: string; geheim?: string } = {}) {
  const payload = JSON.stringify({
    id: o.id ?? `evt_${(nr += 1)}_${Math.random()}`,
    object: 'event',
    type,
    data: { object },
  })
  const signatur = echt.webhooks.generateTestHeaderString({ payload, secret: o.geheim ?? GEHEIM })
  return POST(
    new NextRequest('http://localhost/api/webhooks/stripe', {
      method: 'POST',
      body: payload,
      headers: { 'stripe-signature': signatur },
    })
  )
}

const bezahlt = (purchaseId: string, betrag: number, zahlung = `pi_${purchaseId}`) => ({
  object: 'checkout.session',
  metadata: { purchaseId },
  payment_status: 'paid',
  currency: 'eur',
  amount_total: betrag,
  payment_intent: zahlung,
})

async function onlineBuchung(o: { capacity?: number; startsAt?: Date } = {}) {
  const jetzt = new Date()
  const [t, k, p] = [
    await termin({ capacity: o.capacity ?? 5, startsAt: o.startsAt ?? inStunden(72, jetzt) }),
    await kundin(),
    await produkt('EINZEL', { priceCent: 2000 }),
  ]
  const { booking, purchase } = await buche({
    sessionId: t.id,
    customerId: k.id,
    participantId: null,
    tarif: { art: 'ONLINE', id: p.id },
    actor: 'k',
    stripe: true,
  })
  return { t, k, p, booking, purchase: purchase! }
}

const buchung = (id: string) => db.booking.findUniqueOrThrow({ where: { id } })
const kauf = (id: string) => db.purchase.findUniqueOrThrow({ where: { id } })

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_nur_fuer_tests')
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', GEHEIM)
  fake.sitzungen.length = 0
  fake.erstattungen.length = 0
  fake.aenderungen.length = 0
  fake.abos.clear()
  fake.kaputt = false
})

describe('Webhook', () => {
  it('lehnt falsche und fehlende Signaturen ab', async () => {
    const { purchase, booking } = await onlineBuchung()
    expect((await melde('checkout.session.completed', bezahlt(purchase.id, 2000), { geheim: 'whsec_falsch' })).status).toBe(400)
    const ohne = await POST(new NextRequest('http://localhost/api/webhooks/stripe', { method: 'POST', body: '{}' }))
    expect(ohne.status).toBe(400)
    expect((await buchung(booking.id)).status).toBe('RESERVIERT')
  })

  it('bestätigt die Buchung erst mit der Zahlung, und nur einmal', async () => {
    const { purchase, booking } = await onlineBuchung()
    expect(await mails('bestaetigung')).toHaveLength(0)
    const doppelt = { id: 'evt_doppelt' }
    const antworten = await Promise.all([
      melde('checkout.session.completed', bezahlt(purchase.id, 2000), doppelt),
      melde('checkout.session.completed', bezahlt(purchase.id, 2000), doppelt),
    ])
    expect(antworten.map((a) => a.status)).toEqual([200, 200])
    await melde('checkout.session.completed', bezahlt(purchase.id, 2000))
    expect(await buchung(booking.id)).toMatchObject({ status: 'BESTAETIGT', paymentStatus: 'BEZAHLT', heldUntil: null })
    expect(await mails('bestaetigung')).toHaveLength(1)
  })

  it('nimmt keinen Betrag an, der nicht zum Kauf passt', async () => {
    const { purchase, booking } = await onlineBuchung()
    const stumm = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await melde('checkout.session.completed', bezahlt(purchase.id, 1))).status).toBe(500)
    stumm.mockRestore()
    expect((await buchung(booking.id)).status).toBe('RESERVIERT')
    expect((await db.stripeEvent.findFirstOrThrow()).error).toContain('Betrag')
  })

  it('gibt den Platz frei, wenn die Bezahlseite abläuft', async () => {
    const { purchase, booking } = await onlineBuchung()
    await melde('checkout.session.expired', { object: 'checkout.session', metadata: { purchaseId: purchase.id } })
    expect((await buchung(booking.id)).status).toBe('ABGELAUFEN')
    expect((await kauf(purchase.id)).status).toBe('ABGEBROCHEN')
  })

  it('erstattet, wenn die Zahlung zu spät kommt und der Kurs voll ist', async () => {
    const { t, purchase, booking, p } = await onlineBuchung({ capacity: 1 })
    await melde('checkout.session.expired', { object: 'checkout.session', metadata: { purchaseId: purchase.id } })
    const andere = await kundin()
    await buche({ sessionId: t.id, customerId: andere.id, participantId: null, tarif: { art: 'VOR_ORT', id: p.id }, actor: 'x', stripe: true })
    await melde('checkout.session.completed', bezahlt(purchase.id, 2000))
    expect(fake.erstattungen).toHaveLength(1)
    expect(await kauf(purchase.id)).toMatchObject({ status: 'ERSTATTET', refundedCent: 2000 })
    expect((await buchung(booking.id)).status).toBe('ABGELAUFEN')
    expect((await mails('erstattung'))[0].text).toContain('Reservierung schon abgelaufen')
  })

  it('bestätigt eine späte Zahlung, solange noch Platz ist', async () => {
    const { purchase, booking } = await onlineBuchung()
    await melde('checkout.session.expired', { object: 'checkout.session', metadata: { purchaseId: purchase.id } })
    await melde('checkout.session.completed', bezahlt(purchase.id, 2000))
    expect((await buchung(booking.id)).status).toBe('BESTAETIGT')
    expect(fake.erstattungen).toHaveLength(0)
  })
})

describe('Erstattung', () => {
  it('zahlt bei rechtzeitiger Stornierung zurück und holt Ausfälle nach', async () => {
    const { purchase, booking, k } = await onlineBuchung()
    await melde('checkout.session.completed', bezahlt(purchase.id, 2000))
    await storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE' })
    fake.kaputt = true
    const stumm = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await erstatteFaellige()).toEqual({ erstattet: 0, fehler: 1 })
    stumm.mockRestore()
    expect((await kauf(purchase.id)).status).toBe('BEZAHLT')
    fake.kaputt = false
    expect(await erstatteFaellige()).toEqual({ erstattet: 1, fehler: 0 })
    expect(await erstatteFaellige()).toEqual({ erstattet: 0, fehler: 0 })
    expect(fake.erstattungen[0].key).toBe(`erstattung-${purchase.id}-2000`)
    await melde('charge.refunded', { object: 'charge', payment_intent: `pi_${purchase.id}`, amount_refunded: 2000 })
    expect(await mails('erstattung')).toHaveLength(1)
  })

  it('schreibt bei einem Ausfall einen Kurs gut und zahlt nur auf Wunsch aus', async () => {
    const { t, purchase, k } = await onlineBuchung()
    await melde('checkout.session.completed', bezahlt(purchase.id, 2000))
    await sageAb({ sessionId: t.id, actor: 'team' })
    expect(await erstatteFaellige()).toEqual({ erstattet: 0, fehler: 0 })
    const gutschrift = await db.pass.findFirstOrThrow({ where: { customerId: k.id } })
    expect((await kartenStand(db, gutschrift.id)).frei).toBe(1)
    expect((await mails('storno'))[0].text).toContain('einen Kurs gutgeschrieben')

    const fremd = await kundin()
    await expect(nimmGeldStattGutschrift({ passId: gutschrift.id, customerId: fremd.id })).rejects.toThrow()
    const wunsch = () => nimmGeldStattGutschrift({ passId: gutschrift.id, customerId: k.id })
    await wunsch()
    await wunsch()
    expect((await kartenStand(db, gutschrift.id)).frei).toBe(0)
    expect(await erstatteFaellige()).toEqual({ erstattet: 1, fehler: 0 })
    expect(await erstatteFaellige()).toEqual({ erstattet: 0, fehler: 0 })
    expect(await kauf(purchase.id)).toMatchObject({ status: 'ERSTATTET', refundedCent: 2000 })
    await expect(wunsch()).rejects.toMatchObject({ code: 'NICHT_MOEGLICH' })
  })

  it('zahlt eine schon benutzte Gutschrift nicht mehr aus', async () => {
    const { t, purchase, k } = await onlineBuchung()
    await melde('checkout.session.completed', bezahlt(purchase.id, 2000))
    await sageAb({ sessionId: t.id, actor: 'team' })
    const { id } = await db.pass.findFirstOrThrow({ where: { customerId: k.id } })
    const neu = await termin()
    await buche({ sessionId: neu.id, customerId: k.id, participantId: null, tarif: { art: 'KARTE', id }, actor: 'x', stripe: true })
    await expect(nimmGeldStattGutschrift({ passId: id, customerId: k.id })).rejects.toMatchObject({ code: 'KARTE_LEER' })
    expect(await erstatteFaellige()).toEqual({ erstattet: 0, fehler: 0 })
  })

  it('löscht gelöschte Konten auch bei Stripe und versucht es bei einem Ausfall wieder', async () => {
    const [weg, da] = [await kundin(), await kundin()]
    await db.customer.update({ where: { id: weg.id }, data: { stripeCustomerId: 'cus_weg', anonymizedAt: new Date() } })
    await db.customer.update({ where: { id: da.id }, data: { stripeCustomerId: 'cus_da' } })
    fake.kaputt = true
    const stumm = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await loescheStripeKunden()).toBe(0)
    stumm.mockRestore()
    fake.kaputt = false
    expect(await loescheStripeKunden()).toBe(1)
    expect(await loescheStripeKunden()).toBe(0)
    expect(fake.geloeschteKunden).toEqual(['cus_weg'])
  })

  it('behält das Geld bei zu später Stornierung', async () => {
    const { purchase, booking, k } = await onlineBuchung({ startsAt: inStunden(5, new Date()) })
    await melde('checkout.session.completed', bezahlt(purchase.id, 2000))
    await storniere({ bookingId: booking.id, customerId: k.id, actor: 'k', grund: 'KUNDE' })
    expect(await erstatteFaellige()).toEqual({ erstattet: 0, fehler: 0 })
  })

  it('lässt sich nach einem Ausfall von Stripe mit denselben Angaben wiederholen', async () => {
    const [k, p] = [await kundin(), await produkt('KARTE', { priceCent: 6500, units: 5 })]
    await kaufeKarte({ customerId: k.id, productId: p.id, locale: 'de' })
    const { id } = await db.purchase.findFirstOrThrow()
    await melde('checkout.session.completed', bezahlt(id, 6500))
    const karte = await db.pass.findFirstOrThrow()
    const o = { purchaseId: id, betragCent: 6500, einheiten: 5, actor: 'team' }
    fake.kaputt = true
    await expect(erstatteVonHand(o)).rejects.toThrow()
    fake.kaputt = false
    await erstatteVonHand(o)
    expect((await kauf(id)).status).toBe('ERSTATTET')
    expect((await kartenStand(db, karte.id)).guthaben).toBe(0)
    expect(fake.erstattungen).toHaveLength(1)
    await expect(erstatteVonHand(o)).rejects.toMatchObject({ code: 'NICHT_MOEGLICH' })
  })

  it('erstattet eine Karte teilweise und nimmt die Einheiten zurück', async () => {
    const [k, p] = [await kundin(), await produkt('KARTE', { priceCent: 6500, units: 5 })]
    const karte = await stelleKarteFuerTeamAus({
      customerId: k.id, productId: p.id, units: 5, betragCent: 6500, method: 'BAR', actor: 'team',
    })
    const o = { purchaseId: karte.purchaseId!, actor: 'team' }
    await expect(erstatteVonHand({ ...o, betragCent: 7000, einheiten: 0 })).rejects.toMatchObject({ code: 'EINGABE' })
    await erstatteVonHand({ ...o, betragCent: 2600, einheiten: 2 })
    expect(await kauf(karte.purchaseId!)).toMatchObject({ status: 'TEILERSTATTET', refundedCent: 2600 })
    expect((await kartenStand(db, karte.id)).guthaben).toBe(3)
    expect(fake.erstattungen).toHaveLength(0)
  })
})

describe('Karte online', () => {
  it('kostet, was in der Datenbank steht, und kommt genau einmal an', async () => {
    const [k, p] = [await kundin(), await produkt('KARTE', { priceCent: 6500, units: 5 })]
    await kaufeKarte({ customerId: k.id, productId: p.id, locale: 'de' })
    expect(JSON.stringify(fake.sitzungen[0])).toContain('"unit_amount":6500')
    const { id } = await db.purchase.findFirstOrThrow()
    expect(await db.pass.count()).toBe(0)
    await Promise.all([1, 2, 3].map(() => melde('checkout.session.completed', bezahlt(id, 6500))))
    expect(await db.pass.count()).toBe(1)
    expect((await kartenStand(db, (await db.pass.findFirstOrThrow()).id)).frei).toBe(5)
    expect(await mails('kauf')).toHaveLength(1)
  })

  it('gibt inaktive Produkte nicht her', async () => {
    const [k, p] = [await kundin(), await produkt('KARTE')]
    await db.product.update({ where: { id: p.id }, data: { active: false } })
    await expect(kaufeKarte({ customerId: k.id, productId: p.id, locale: 'de' })).rejects.toMatchObject({ code: 'NICHT_GEFUNDEN' })
  })

  it('wirft weiter, wenn Stripe nicht antwortet', async () => {
    const { purchase } = await onlineBuchung()
    fake.kaputt = true
    await expect(oeffneKaufSeite(purchase, 'de')).rejects.toThrow('antwortet nicht')
  })
})

describe('Abo', () => {
  const sek = (d: Date) => Math.floor(d.getTime() / 1000)
  const beiStripe = (id: string, membershipId: string, o: Record<string, unknown> = {}) =>
    fake.abos.set(id, {
      id,
      status: 'active',
      metadata: { membershipId },
      start_date: sek(new Date()),
      cancel_at: null,
      cancel_at_period_end: false,
      ended_at: null,
      pause_collection: null,
      items: { data: [{ current_period_end: sek(inStunden(24 * 30, new Date())) }] },
      ...o,
    })
  const rechnung = (id: string, abo: string) => ({
    object: 'invoice',
    id,
    amount_paid: 4000,
    parent: { subscription_details: { subscription: abo } },
    status_transitions: { paid_at: sek(new Date()) },
  })

  it('wird erst durch Stripe aktiv und zählt jede Rechnung einmal', async () => {
    const [k, p] = [await kundin(), await produkt('ABO', { priceCent: 4000, area: 'CAPOEIRA' })]
    await schliesseAboAb({ customerId: k.id, participantId: null, productId: p.id, locale: 'de' })
    const m = await db.membership.findFirstOrThrow()
    expect(m.status).toBe('ZAHLUNG_AUSSTEHEND')
    beiStripe('sub_1', m.id)
    await melde('customer.subscription.created', { object: 'subscription', id: 'sub_1' })
    await melde('invoice.paid', rechnung('in_1', 'sub_1'))
    await melde('invoice.paid', rechnung('in_1', 'sub_1'))
    expect((await db.membership.findFirstOrThrow()).status).toBe('AKTIV')
    expect(await db.purchase.count({ where: { stripeInvoiceId: 'in_1', amountCent: 4000 } })).toBe(1)
    expect(await mails('abo')).toHaveLength(1)
    expect((await mails('abo'))[0].text).toContain('Mindestlaufzeit: keine')
    await expect(
      schliesseAboAb({ customerId: k.id, participantId: null, productId: p.id, locale: 'de' })
    ).rejects.toMatchObject({ code: 'ABO_VORHANDEN' })
  })

  it('zählt einen Monat ohne Zahlung nicht als bezahlt', async () => {
    const k = await kundin()
    const m = await abo(k.id, { stripeSubscriptionId: 'sub_5' })
    const start = new Date(sek(new Date()) * 1000)
    const ende = inStunden(24 * 30, start)
    const items = { data: [{ current_period_start: sek(start), current_period_end: sek(ende) }] }
    const lies = () => db.membership.findUniqueOrThrow({ where: { id: m.id } })
    // So meldet es Stripe: erst der neue Zeitraum, danach die gescheiterte Abbuchung.
    beiStripe('sub_5', m.id, { items })
    await melde('customer.subscription.updated', { object: 'subscription', id: 'sub_5' })
    expect((await lies()).paidUntil).toEqual(ende)
    beiStripe('sub_5', m.id, { items, status: 'past_due' })
    await melde('invoice.payment_failed', rechnung('in_5', 'sub_5'))
    expect(await lies()).toMatchObject({ status: 'ZAHLUNG_FEHLGESCHLAGEN', paidUntil: start })
    beiStripe('sub_5', m.id, { items })
    await melde('invoice.paid', rechnung('in_5', 'sub_5'))
    expect(await lies()).toMatchObject({ status: 'AKTIV', paidUntil: ende })
  })

  it('verlangt beim Kinderabo ein eigenes Kind', async () => {
    const [k, p] = [await kundin(), await produkt('ABO', { area: 'KINDER' })]
    await expect(
      schliesseAboAb({ customerId: k.id, participantId: null, productId: p.id, locale: 'de' })
    ).rejects.toMatchObject({ code: 'KIND_FEHLT' })
  })

  it('kündigt zum Monatsende oder zum Ende der Mindestlaufzeit, nur das eigene', async () => {
    const [k, fremd] = [await kundin(), await kundin()]
    const m = await abo(k.id, { stripeSubscriptionId: 'sub_2' })
    beiStripe('sub_2', m.id)
    await expect(kuendigeAbo({ membershipId: m.id, customerId: fremd.id, actor: 'x' })).rejects.toMatchObject({
      code: 'NICHT_GEFUNDEN',
    })
    await kuendigeAbo({ membershipId: m.id, customerId: k.id, actor: 'k' })
    expect(fake.aenderungen).toEqual([{ cancel_at_period_end: true }])

    const lang = await abo(fremd.id, { stripeSubscriptionId: 'sub_3' })
    const minTermEnd = inStunden(24 * 90, new Date(sek(new Date()) * 1000))
    await db.membership.update({ where: { id: lang.id }, data: { minTermEnd } })
    beiStripe('sub_3', lang.id)
    expect(await kuendigeAbo({ membershipId: lang.id, customerId: fremd.id, actor: 'k' })).toEqual(minTermEnd)
  })

  it('löst Buchungen, die nach dem Ende liegen', async () => {
    const k = await kundin()
    const m = await abo(k.id, { stripeSubscriptionId: 'sub_4' })
    const jetzt = new Date()
    const buchen = async (h: number) =>
      (
        await buche({
          sessionId: (await termin({ startsAt: inStunden(h, jetzt) })).id,
          customerId: k.id,
          participantId: null,
          tarif: { art: 'ABO', id: m.id },
          actor: 'k',
          stripe: true,
        })
      ).booking.id
    const [vorher, nachher] = [await buchen(24), await buchen(24 * 40)]
    beiStripe('sub_4', m.id, { cancel_at_period_end: true })
    await melde('customer.subscription.updated', { object: 'subscription', id: 'sub_4' })
    expect((await buchung(vorher)).status).toBe('BESTAETIGT')
    expect((await buchung(nachher)).status).toBe('STORNIERT')
    expect((await mails('storno'))[0].text).toContain('dein Abo endet vor diesem Termin')
  })
})
