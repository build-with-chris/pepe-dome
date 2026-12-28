/** Alles, was im Kundenkonto steht, dazu Datenexport und Löschung. */

import type { Customer } from '@prisma/client'
import { kostenlosBis } from './buchen'
import { kuendigungsTermin } from './abo'
import { db, transaktion } from './db'
import { BuchungsFehler } from './fehler'
import { kartenStaende } from './karten'
import { protokolliere } from './protokoll'
import { ladeRegeln } from './regeln'
import { stripeBereit } from './schalter'

export async function ladeKonto(kunde: Customer, jetzt = new Date()) {
  const regeln = await ladeRegeln(db)
  const eigene = { customerId: kunde.id }
  const [kinder, buchungen, karten, abos, zahlungen, warteliste, produkte] = await Promise.all([
    db.participant.findMany({ where: eigene, orderBy: { createdAt: 'asc' } }),
    db.booking.findMany({
      where: { ...eigene, status: { in: ['BESTAETIGT', 'STORNIERT'] } },
      include: { session: { include: { course: true, trainer: true } }, participant: true },
      orderBy: { session: { startsAt: 'desc' } },
      take: 100,
    }),
    db.pass.findMany({
      where: eigene,
      include: { purchase: { include: { booking: { select: { id: true } } } } },
      orderBy: { validUntil: 'asc' },
    }),
    db.membership.findMany({
      where: { ...eigene, stripeSubscriptionId: { not: null } },
      include: { participant: true },
      orderBy: { createdAt: 'desc' },
    }),
    db.purchase.findMany({
      where: { ...eigene, status: { in: ['BEZAHLT', 'TEILERSTATTET', 'ERSTATTET'] } },
      include: { booking: { select: { id: true } } },
      orderBy: { paidAt: 'desc' },
      take: 100,
    }),
    db.waitlistEntry.findMany({
      where: { ...eigene, status: { in: ['WARTET', 'ANGEBOTEN'] }, session: { startsAt: { gt: jetzt } } },
      include: { session: { include: { course: true } }, participant: true },
      orderBy: { session: { startsAt: 'asc' } },
    }),
    db.product.findMany({
      where: { active: true, type: { in: ['KARTE', 'ABO'] } },
      orderBy: [{ sortOrder: 'asc' }, { priceCent: 'asc' }],
    }),
  ])
  const staende = await kartenStaende(db, karten.map((k) => k.id))
  const plaetzeDavor = await Promise.all(
    warteliste.map((w) =>
      db.waitlistEntry.count({
        where: { sessionId: w.sessionId, status: 'WARTET', createdAt: { lt: w.createdAt } },
      })
    )
  )

  const zeile = (b: (typeof buchungen)[number]) => ({
    id: b.id,
    sessionId: b.sessionId,
    kurs: b.session.course.title,
    beginn: b.session.startsAt,
    ende: b.session.endsAt,
    trainer: b.session.trainer?.name ?? b.session.course.trainer,
    kind: b.participant?.firstName ?? null,
    status: b.status,
    tarif: b.tariff,
    zahlung: b.paymentStatus,
    priceCent: b.priceCent,
    anwesenheit: b.attendance,
    kostenlosBis: kostenlosBis(b.session, regeln),
  })
  const kommend = buchungen.filter((b) => b.status === 'BESTAETIGT' && b.session.endsAt > jetzt)
  return {
    kunde: {
      email: kunde.email,
      name: kunde.name,
      phone: kunde.phone,
      emergencyPhone: kunde.emergencyPhone,
      locale: kunde.locale,
      reminders: kunde.reminders,
    },
    onlineZahlung: stripeBereit(),
    portal: Boolean(kunde.stripeCustomerId) && stripeBereit(),
    kinder: kinder.map(({ id, firstName, birthYear }) => ({ id, firstName, birthYear })),
    kommend: kommend.map(zeile).reverse(),
    vergangen: buchungen.filter((b) => !kommend.includes(b)).map(zeile),
    karten: karten
      .map((k) => ({
        id: k.id,
        name: k.name,
        area: k.area,
        gueltigBis: k.validUntil,
        abgelaufen: k.validUntil <= jetzt,
        /** Gutschrift für einen ausgefallenen Kurs: So viel gibt es stattdessen zurück. */
        geldZurueckCent: k.purchase?.booking && k.purchase.status === 'BEZAHLT' ? k.purchase.amountCent : null,
        ...(staende.get(k.id) ?? { guthaben: 0, zurueckgelegt: 0, frei: 0 }),
      }))
      .filter((k) => k.guthaben > 0),
    abos: abos.map((a) => ({
      id: a.id,
      name: a.name,
      area: a.area,
      kind: a.participant?.firstName ?? null,
      priceCent: a.priceCent,
      bookingsPerMonth: a.bookingsPerMonth,
      status: a.status,
      bezahltBis: a.paidUntil,
      endet: a.cancelAt,
      kuendbarZum: a.status === 'BEENDET' || a.cancelAt ? null : kuendigungsTermin(a, jetzt),
    })),
    zahlungen: zahlungen.map((p) => ({
      id: p.id,
      name: p.productName,
      amountCent: p.amountCent,
      refundedCent: p.refundedCent,
      status: p.status,
      method: p.method,
      paidAt: p.paidAt,
      /** Bei Einzelbuchungen: der Platz, der damit bezahlt wurde. */
      buchungId: p.booking?.id ?? null,
    })),
    warteliste: warteliste.map((w, i) => ({
      id: w.id,
      sessionId: w.sessionId,
      kurs: w.session.course.title,
      beginn: w.session.startsAt,
      kind: w.participant?.firstName ?? null,
      platz: w.status === 'WARTET' ? plaetzeDavor[i] + 1 : null,
      angebotBis: w.offerUntil,
    })),
    produkte: produkte.map((p) => ({
      id: p.id,
      type: p.type as 'KARTE' | 'ABO',
      name: p.name,
      description: p.description,
      priceCent: p.priceCent,
      area: p.area,
      units: p.units,
      validityMonths: p.validityMonths,
      bookingsPerMonth: p.bookingsPerMonth,
      minMonths: p.minMonths,
    })),
  }
}

export type KontoDaten = Awaited<ReturnType<typeof ladeKonto>>

/**
 * Auskunft nach Art. 15 und 20 DSGVO: alles, was wir zur Person gespeichert
 * haben. Beim Selbstabruf im Konto fehlt die interne Notiz und es steht dabei.
 * Die Auskunft durch das Team enthält sie.
 */
export async function exportiereDaten(customerId: string, { mitNotiz = false } = {}) {
  const eigene = { customerId }
  const kunde = await db.customer.findUniqueOrThrow({ where: { id: customerId } })
  const { internalNote, ...person } = kunde
  return {
    erstelltAm: new Date(),
    person,
    interneNotiz: mitNotiz
      ? internalNote
      : internalNote && 'Es gibt eine Notiz des Teams. Die vollständige Auskunft schicken wir dir auf Anfrage.',
    kinder: await db.participant.findMany({ where: eigene }),
    buchungen: await db.booking.findMany({
      where: eigene,
      include: { session: { select: { startsAt: true, endsAt: true, course: { select: { title: true } } } } },
    }),
    karten: await db.pass.findMany({ where: eigene, include: { entries: true } }),
    abos: await db.membership.findMany({ where: eigene }),
    zahlungen: await db.purchase.findMany({ where: eigene }),
    warteliste: await db.waitlistEntry.findMany({ where: eigene }),
    erklaerungen: await db.contractRequest.findMany({ where: eigene }),
    mails: await db.mailJob.findMany({
      where: { recipient: kunde.email },
      select: { kind: true, subject: true, status: true, createdAt: true, sentAt: true },
    }),
  }
}

/**
 * Konto löschen. Name, Mail, Telefon und Kinder verschwinden. Buchungen und
 * Zahlungen bleiben ohne Personenbezug stehen, weil Belege aufbewahrt werden
 * müssen. Offenes muss vorher geklärt sein, sonst verfiele Guthaben.
 * Kündigungen und Widerrufe bleiben als Nachweis, bis der Cron sie löscht. Den
 * Kundeneintrag bei Stripe entfernt loescheStripeKunden.
 */
export function anonymisiere(o: { customerId: string; actor: string; jetzt?: Date }): Promise<string | null> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    await tx.$queryRaw`SELECT id FROM customers WHERE id = ${o.customerId} FOR UPDATE`
    const kunde = await tx.customer.findUnique({ where: { id: o.customerId }, include: { passes: true } })
    if (!kunde || kunde.anonymizedAt) throw new BuchungsFehler('NICHT_GEFUNDEN')
    const eigene = { customerId: kunde.id }
    if (
      (await tx.membership.count({
        where: { ...eigene, status: { in: ['AKTIV', 'ZAHLUNG_FEHLGESCHLAGEN', 'PAUSIERT'] } },
      })) > 0
    ) {
      throw new BuchungsFehler('NICHT_MOEGLICH', 'Es läuft noch ein Abo. Bitte kündige es zuerst.')
    }
    if (
      (await tx.booking.count({
        where: { ...eigene, status: { in: ['RESERVIERT', 'BESTAETIGT'] }, session: { startsAt: { gt: jetzt } } },
      })) > 0
    ) {
      throw new BuchungsFehler('NICHT_MOEGLICH', 'Es gibt noch gebuchte Termine. Bitte storniere sie zuerst.')
    }
    const gueltige = kunde.passes.filter((p) => p.validUntil > jetzt).map((p) => p.id)
    if ([...(await kartenStaende(tx, gueltige)).values()].some((s) => s.guthaben > 0)) {
      throw new BuchungsFehler(
        'NICHT_MOEGLICH',
        'Auf deiner Karte ist noch Guthaben. Schreib uns kurz, dann klären wir das vorher.'
      )
    }
    await tx.waitlistEntry.updateMany({
      where: { ...eigene, status: { in: ['WARTET', 'ANGEBOTEN'] } },
      data: { status: 'ZURUECKGEZOGEN', offerUntil: null },
    })
    await tx.participant.updateMany({ where: eigene, data: { firstName: 'gelöscht', birthYear: 0 } })
    await tx.mailJob.deleteMany({ where: { recipient: kunde.email } })
    await tx.customer.update({
      where: { id: kunde.id },
      data: {
        authUserId: null,
        email: `geloescht-${kunde.id}@invalid`,
        name: 'Gelöschtes Konto',
        phone: null,
        emergencyPhone: null,
        internalNote: null,
        reminders: false,
        anonymizedAt: jetzt,
      },
    })
    await protokolliere(tx, { actor: o.actor, action: 'konto.geloescht', entity: 'customer', entityId: kunde.id })
    return kunde.authUserId
  })
}
