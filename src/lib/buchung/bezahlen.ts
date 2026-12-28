/**
 * Bezahlseiten bei Stripe öffnen. Preise kommen immer aus der eigenen
 * Datenbank, Kartendaten sieht nur Stripe.
 *
 * Erlaubt sind Karten samt Apple Pay und Google Pay, bei einmaligen Käufen auch
 * PayPal. Lastschrift bestätigt erst nach Tagen, so lange lässt sich kein
 * Kursplatz freihalten. PayPal muss im Stripe-Konto aktiv sein, sonst kann das
 * Öffnen der Bezahlseite scheitern: Stripe übernimmt die Liste ungeprüft.
 */

import type { Membership, Purchase } from '@prisma/client'
import type Stripe from 'stripe'
import { db, transaktion, type Db } from './db'
import { BuchungsFehler } from './fehler'
import { basisUrl, kontoUrl } from './mails'
import { protokolliere } from './protokoll'
import { stripeBereit } from './schalter'
import { stripeClient } from './stripe-client'

/** Etwas kürzer als HALTEN_MINUTEN, damit die Seite vor dem Platz abläuft. */
const SITZUNG_MINUTEN = 31

/**
 * Name, Zeichen und Farbe auf der Bezahlseite. Ohne diese Angaben stünde dort
 * nur der Vereinsname, den viele nicht mit dem Pepe Dome verbinden. Das Bild
 * holt Stripe selbst, deshalb die feste Adresse der Website.
 */
const AUSSEHEN: Stripe.Checkout.SessionCreateParams.BrandingSettings = {
  display_name: 'Pepe Dome',
  icon: { type: 'url', url: 'https://www.pepe-dome.de/icon-512.png' },
  button_color: '#016dca',
  border_style: 'rounded',
}

type Sprache = 'de' | 'en'
const sprache = (locale: string): Sprache => (locale === 'en' ? 'en' : 'de')

async function stripeKunde(customerId: string): Promise<string> {
  const kunde = await db.customer.findUniqueOrThrow({ where: { id: customerId } })
  if (kunde.stripeCustomerId) return kunde.stripeCustomerId
  const angelegt = await stripeClient().customers.create(
    { email: kunde.email, name: kunde.name, metadata: { customerId } },
    { idempotencyKey: `kunde-${customerId}` }
  )
  await db.customer.update({ where: { id: customerId }, data: { stripeCustomerId: angelegt.id } })
  return angelegt.id
}

const posten = (name: string, cent: number, monatlich: boolean): Stripe.Checkout.SessionCreateParams.LineItem => ({
  quantity: 1,
  price_data: {
    currency: 'eur',
    unit_amount: cent,
    product_data: { name },
    ...(monatlich ? { recurring: { interval: 'month' as const } } : {}),
  },
})

/** Bezahlseite für eine Einzelbuchung oder eine Karte. */
export async function oeffneKaufSeite(purchase: Purchase, locale: string, zurueck?: string): Promise<string> {
  const customer = await stripeKunde(purchase.customerId)
  const sitzung = await stripeClient().checkout.sessions.create(
    {
      mode: 'payment',
      customer,
      client_reference_id: purchase.id,
      metadata: { purchaseId: purchase.id },
      payment_intent_data: { metadata: { purchaseId: purchase.id } },
      line_items: [posten(purchase.productName, purchase.amountCent, false)],
      allowed_payment_method_types: ['card', 'paypal'],
      branding_settings: AUSSEHEN,
      locale: sprache(locale),
      expires_at: Math.floor(Date.now() / 1000) + SITZUNG_MINUTEN * 60,
      success_url: `${kontoUrl(locale)}?kauf=${purchase.id}`,
      cancel_url: zurueck ? `${basisUrl()}${zurueck}` : kontoUrl(locale),
    },
    { idempotencyKey: `kauf-${purchase.id}` }
  )
  await db.purchase.update({ where: { id: purchase.id }, data: { stripeSessionId: sitzung.id } })
  if (!sitzung.url) throw new BuchungsFehler('ZAHLUNG_NICHT_BEREIT')
  return sitzung.url
}

/** Alte Bezahlseite schließen. Klappt das nicht, fängt der Webhook es ab. */
export async function schliesseSeite(stripeSessionId: string): Promise<void> {
  try {
    await stripeClient().checkout.sessions.expire(stripeSessionId)
  } catch (e) {
    console.warn('[buchung] Alte Bezahlseite ließ sich nicht schließen:', e instanceof Error ? e.message : e)
  }
}

/** Nachweis, dass AGB und sofortiger Beginn bestätigt wurden. */
const haltBestaetigungFest = (d: Db, customerId: string, entity: 'purchase' | 'membership', entityId: string) =>
  protokolliere(d, {
    actor: `kunde:${customerId}`,
    action: 'kauf.bestaetigt',
    entity,
    entityId,
    details: { agb: true, sofortigerBeginn: true },
  })

export async function kaufeKarte(o: {
  customerId: string
  productId: string
  locale: string
}): Promise<string> {
  const produkt = await db.product.findFirst({ where: { id: o.productId, type: 'KARTE', active: true } })
  if (!produkt) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const purchase = await db.purchase.create({
    data: {
      customerId: o.customerId,
      productId: produkt.id,
      productName: produkt.name,
      amountCent: produkt.priceCent,
      method: 'STRIPE',
      termsAcceptedAt: new Date(),
    },
  })
  await haltBestaetigungFest(db, o.customerId, 'purchase', purchase.id)
  return oeffneKaufSeite(purchase, o.locale)
}

/**
 * Abo abschließen. Das Abo wartet auf ZAHLUNG_AUSSTEHEND, bis Stripe die erste
 * Zahlung meldet. Die Rückkehr von der Bezahlseite schaltet nichts frei.
 */
export async function schliesseAboAb(o: {
  customerId: string
  participantId: string | null
  productId: string
  locale: string
  jetzt?: Date
}): Promise<string> {
  const jetzt = o.jetzt ?? new Date()
  const produkt = await db.product.findFirst({ where: { id: o.productId, type: 'ABO', active: true } })
  if (!produkt) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (produkt.area === 'KINDER' && !o.participantId) throw new BuchungsFehler('KIND_FEHLT')
  if (o.participantId) {
    const kind = await db.participant.findFirst({ where: { id: o.participantId, customerId: o.customerId } })
    if (!kind || produkt.area !== 'KINDER') throw new BuchungsFehler('EINGABE')
  }

  const { abo, offen }: { abo: Membership; offen: string[] } = await transaktion(async (tx) => {
    await tx.$queryRaw`SELECT id FROM customers WHERE id = ${o.customerId} FOR UPDATE`
    const gleiche = { customerId: o.customerId, participantId: o.participantId, area: produkt.area }
    const laufend = await tx.membership.count({
      where: { ...gleiche, status: { in: ['AKTIV', 'ZAHLUNG_FEHLGESCHLAGEN', 'PAUSIERT'] } },
    })
    if (laufend > 0) throw new BuchungsFehler('ABO_VORHANDEN')
    // Liegengebliebene Versuche beenden, sonst könnten zwei Abos entstehen.
    const alte = await tx.membership.findMany({ where: { ...gleiche, status: 'ZAHLUNG_AUSSTEHEND' } })
    await tx.membership.updateMany({
      where: { id: { in: alte.map((a) => a.id) } },
      data: { status: 'BEENDET', endedAt: jetzt },
    })
    const abo = await tx.membership.create({
      data: {
        ...gleiche,
        productId: produkt.id,
        name: produkt.name,
        priceCent: produkt.priceCent,
        bookingsPerMonth: produkt.bookingsPerMonth,
        status: 'ZAHLUNG_AUSSTEHEND',
        startedAt: jetzt,
      },
    })
    await haltBestaetigungFest(tx, o.customerId, 'membership', abo.id)
    return { abo, offen: alte.map((a) => a.id) }
  })

  const stripe = stripeClient()
  const customer = await stripeKunde(o.customerId)
  if (offen.length > 0) {
    const sitzungen = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 20 })
    for (const s of sitzungen.data) {
      if (s.metadata?.membershipId && offen.includes(s.metadata.membershipId)) await schliesseSeite(s.id)
    }
  }
  const sitzung = await stripe.checkout.sessions.create(
    {
      mode: 'subscription',
      customer,
      client_reference_id: abo.id,
      metadata: { membershipId: abo.id },
      subscription_data: { metadata: { membershipId: abo.id } },
      line_items: [posten(abo.name, abo.priceCent, true)],
      allowed_payment_method_types: ['card'],
      branding_settings: AUSSEHEN,
      locale: sprache(o.locale),
      expires_at: Math.floor(Date.now() / 1000) + SITZUNG_MINUTEN * 60,
      success_url: `${kontoUrl(o.locale)}?abo=${abo.id}`,
      cancel_url: kontoUrl(o.locale),
    },
    { idempotencyKey: `abo-${abo.id}` }
  )
  if (!sitzung.url) throw new BuchungsFehler('ZAHLUNG_NICHT_BEREIT')
  return sitzung.url
}

/** Kundenportal von Stripe: Zahlungsart ändern, Rechnungen zum Abo laden. */
export async function oeffnePortal(customerId: string, locale: string): Promise<string> {
  const kunde = await db.customer.findUniqueOrThrow({ where: { id: customerId } })
  if (!kunde.stripeCustomerId) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const portal = await stripeClient().billingPortal.sessions.create({
    customer: kunde.stripeCustomerId,
    locale: sprache(locale),
    return_url: kontoUrl(locale),
  })
  return portal.url
}

/**
 * Gelöschte Konten auch bei Stripe löschen. Was noch aussteht, steht in der
 * Datenbank: Scheitert es, holt der Cron es nach.
 */
export async function loescheStripeKunden(): Promise<number> {
  if (!stripeBereit()) return 0
  const offen = await db.customer.findMany({
    where: { anonymizedAt: { not: null }, stripeCustomerId: { not: null } },
    select: { id: true, stripeCustomerId: true },
    take: 20,
  })
  let anzahl = 0
  for (const { id, stripeCustomerId } of offen) {
    try {
      await stripeClient().customers.del(stripeCustomerId!)
    } catch (e) {
      // Schon weg ist auch gut.
      if ((e as { code?: string }).code !== 'resource_missing') {
        console.error(`[buchung] Stripe-Kunde zu ${id} nicht gelöscht:`, e instanceof Error ? e.message : e)
        continue
      }
    }
    await db.customer.update({ where: { id }, data: { stripeCustomerId: null } })
    anzahl += 1
  }
  return anzahl
}
