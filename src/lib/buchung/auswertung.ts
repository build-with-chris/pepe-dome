/** Kennzahlen, offene Aufgaben und CSV-Export für das Team. */

import type { Prisma } from '@prisma/client'
import { db, transaktion } from './db'
import { FAELLIG } from './erstattungen'
import { BuchungsFehler } from './fehler'
import { protokolliere } from './protokoll'
import { berlinTag, berlinUhrzeit, berlinZuUtc, monatsgrenzen, plusTage, type Tag } from './zeit'

const TAG_MS = 24 * 3_600_000

interface Zeitraum {
  von: Date
  bis: Date
}

/** Geld aus Käufen: online, bar, überwiesen und Abobeiträge. Es zählt der Tag der Zahlung. */
const bezahlteKaeufe = ({ von, bis }: Zeitraum) =>
  ({
    status: { in: ['BEZAHLT', 'TEILERSTATTET', 'ERSTATTET'] },
    paidAt: { gte: von, lt: bis },
  }) satisfies Prisma.PurchaseWhereInput

/**
 * Einzelbuchungen, die vor Ort bezahlt wurden. Online bezahlte sind auch als
 * BEZAHLT markiert, stehen aber schon bei den Käufen. Einen Zahlungstag gibt
 * es hier nicht, deshalb zählt der Kurstag. Wurde rechtzeitig storniert, gilt
 * das Geld als zurückgegeben.
 */
const vorOrtBezahlte = ({ von, bis }: Zeitraum) =>
  ({
    tariff: 'VOR_ORT',
    paymentStatus: 'BEZAHLT',
    OR: [{ status: 'BESTAETIGT' }, { status: 'STORNIERT', lateCancel: true }],
    session: { startsAt: { gte: von, lt: bis } },
  }) satisfies Prisma.BookingWhereInput

export async function umsatz(z: Zeitraum) {
  const [kaeufe, vorOrt] = await Promise.all([
    db.purchase.aggregate({ where: bezahlteKaeufe(z), _sum: { amountCent: true, refundedCent: true } }),
    db.booking.aggregate({ where: vorOrtBezahlte(z), _sum: { priceCent: true } }),
  ])
  const kaeufeCent = kaeufe._sum.amountCent ?? 0
  const erstattetCent = kaeufe._sum.refundedCent ?? 0
  const vorOrtCent = vorOrt._sum.priceCent ?? 0
  return { kaeufeCent, erstattetCent, vorOrtCent, summeCent: kaeufeCent - erstattetCent + vorOrtCent }
}

const zaehleBuchungen = ({ von, bis }: Zeitraum) =>
  db.booking.count({
    where: { status: 'BESTAETIGT', session: { status: 'GEPLANT', startsAt: { gte: von, lt: bis } } },
  })

export async function kennzahlen(jetzt = new Date()) {
  const heute = berlinTag(jetzt)
  const tagesbeginn = berlinZuUtc(heute, '00:00')
  const monat = monatsgrenzen(jetzt)
  const letzte30 = { von: new Date(jetzt.getTime() - 30 * TAG_MS), bis: jetzt }
  const gelaufen = { status: 'GEPLANT' as const, startsAt: { gte: letzte30.von, lt: letzte30.bis } }

  const [
    buchungenHeute,
    buchungenWoche,
    plaetze,
    belegt,
    aktiveAbos,
    guthaben,
    geld,
    anwesenheit,
    partner,
  ] = await Promise.all([
    zaehleBuchungen({ von: tagesbeginn, bis: berlinZuUtc(plusTage(heute, 1), '00:00') }),
    zaehleBuchungen({ von: tagesbeginn, bis: berlinZuUtc(plusTage(heute, 7), '00:00') }),
    db.courseSession.aggregate({ where: gelaufen, _sum: { capacity: true } }),
    zaehleBuchungen(letzte30),
    db.membership.count({ where: { status: 'AKTIV' } }),
    db.passEntry.aggregate({ where: { pass: { validUntil: { gt: jetzt } } }, _sum: { units: true } }),
    umsatz(monat),
    db.booking.groupBy({
      by: ['attendance'],
      where: { status: 'BESTAETIGT', attendance: { not: 'OFFEN' }, session: gelaufen },
      _count: { _all: true },
    }),
    db.booking.groupBy({
      by: ['partnerStatus'],
      where: { status: 'BESTAETIGT', tariff: 'PARTNER', session: { startsAt: { gte: monat.von, lt: monat.bis } } },
      _count: { _all: true },
    }),
  ])
  const anwesend = anwesenheit.find((a) => a.attendance === 'ANWESEND')?._count._all ?? 0
  const gefehlt = anwesenheit.find((a) => a.attendance === 'NICHT_ERSCHIENEN')?._count._all ?? 0
  const partnerMit = (status: string) => partner.find((p) => p.partnerStatus === status)?._count._all ?? 0
  const kapazitaet = plaetze._sum.capacity ?? 0
  return {
    buchungenHeute,
    buchungenWoche,
    /** Anteile von 0 bis 1, null ohne Grundlage. */
    auslastung: kapazitaet > 0 ? belegt / kapazitaet : null,
    nichtErschienen: anwesend + gefehlt > 0 ? gefehlt / (anwesend + gefehlt) : null,
    aktiveAbos,
    kartenguthaben: guthaben._sum.units ?? 0,
    umsatz: geld,
    partnerGesehen: partnerMit('BILDSCHIRM_GESEHEN'),
    partnerBestaetigt: partnerMit('VOM_PARTNER_BESTAETIGT'),
  }
}

export async function zuErledigen(jetzt = new Date()) {
  const [erklaerungen, erledigte, mails, stripe, erstattungen, ohneAnwesenheit] = await Promise.all([
    db.contractRequest.findMany({ where: { handledAt: null }, orderBy: { createdAt: 'asc' } }),
    db.contractRequest.findMany({ where: { handledAt: { not: null } }, orderBy: { handledAt: 'desc' }, take: 10 }),
    db.mailJob.findMany({
      where: { status: { in: ['FEHLGESCHLAGEN', 'UNZUSTELLBAR'] } },
      select: { id: true, recipient: true, subject: true, status: true, lastError: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    db.stripeEvent.findMany({
      // Was gerade erst ankam, wird noch verarbeitet.
      where: { processedAt: null, receivedAt: { lt: new Date(jetzt.getTime() - 5 * 60_000) } },
      orderBy: { receivedAt: 'desc' },
      take: 50,
    }),
    db.purchase.findMany({
      where: FAELLIG,
      select: { id: true, customerId: true, productName: true, amountCent: true, refundedCent: true },
      orderBy: { paidAt: 'asc' },
      take: 50,
    }),
    db.courseSession.findMany({
      where: {
        status: 'GEPLANT',
        endsAt: { lt: jetzt },
        bookings: { some: { status: 'BESTAETIGT', attendance: 'OFFEN' } },
      },
      select: { id: true, startsAt: true, course: { select: { title: true } } },
      orderBy: { startsAt: 'desc' },
      take: 50,
    }),
  ])
  return { erklaerungen, erledigte, mails, stripe, erstattungen, ohneAnwesenheit }
}

export const ladeProtokoll = () => db.auditEntry.findMany({ orderBy: { createdAt: 'desc' }, take: 100 })

export function erledigeErklaerung(requestId: string, userId: string, actor: string): Promise<void> {
  return transaktion(async (tx) => {
    const { count } = await tx.contractRequest.updateMany({
      where: { id: requestId, handledAt: null },
      data: { handledAt: new Date(), handledBy: userId },
    })
    if (count === 0) throw new BuchungsFehler('NICHT_MOEGLICH', 'Das ist schon erledigt.')
    await protokolliere(tx, { actor, action: 'erklaerung.erledigt', entity: 'contract_request', entityId: requestId })
  })
}

/**
 * Unzustellbare Mails sind ausgenommen: Die Adresse stimmt nicht, und Resend
 * würde den gleichen Versand ohnehin als schon erledigt ansehen.
 */
export function versucheMailErneut(mailId: string, actor: string): Promise<void> {
  return transaktion(async (tx) => {
    const { count } = await tx.mailJob.updateMany({
      where: { id: mailId, status: 'FEHLGESCHLAGEN' },
      data: { status: 'OFFEN', attempts: 0, sendAfter: new Date(), lockedUntil: null },
    })
    if (count === 0) throw new BuchungsFehler('NICHT_MOEGLICH', 'Diese Mail wartet nicht auf einen neuen Versuch.')
    await protokolliere(tx, { actor, action: 'mail.erneut', entity: 'mail', entityId: mailId })
  })
}

// -------------------------------------------------------------------- CSV

/**
 * Tabellenprogramme deuten Zellen am Anfang mit = + - @ oder Tab als Formel.
 * Namen tippen Kund:innen selbst ein, das Hochkomma macht daraus Text.
 */
export function csvZelle(wert: string | number | null | undefined): string {
  const text = String(wert ?? '')
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`
}

const alsCsv = (zeilen: (string | number | null | undefined)[][]) =>
  `\uFEFF${zeilen.map((z) => z.map(csvZelle).join(';')).join('\r\n')}\r\n`

const zeit = (d: Date | null) => (d ? `${berlinTag(d)} ${berlinUhrzeit(d)}` : '')
const betrag = (cent: number | null) => (cent === null ? '' : (cent / 100).toFixed(2).replace('.', ','))

async function buchungenZeilen({ von, bis }: Zeitraum) {
  const buchungen = await db.booking.findMany({
    where: { session: { startsAt: { gte: von, lt: bis } } },
    include: { session: { include: { course: true } }, customer: true, participant: true },
    orderBy: [{ session: { startsAt: 'asc' } }, { createdAt: 'asc' }],
  })
  return [
    ['Termin', 'Kurs', 'Name', 'Mail', 'Kind', 'Quelle', 'Status', 'Tarif', 'Zahlung', 'Preis', 'Anwesenheit', 'Partner', 'Gebucht am', 'Storniert am', 'Nummer'],
    ...buchungen.map((b) => [
      zeit(b.session.startsAt),
      b.session.course.title,
      b.customer?.name ?? b.guestName,
      b.customer?.email,
      b.participant?.firstName,
      b.source,
      b.status,
      b.tariff,
      b.paymentStatus,
      betrag(b.priceCent),
      b.attendance,
      b.partnerStatus,
      zeit(b.createdAt),
      zeit(b.cancelledAt),
      b.id,
    ]),
  ]
}

/** Dieselben Zeilen, aus denen sich der Umsatz ergibt. */
async function zahlungenZeilen(z: Zeitraum) {
  const [kaeufe, vorOrt] = await Promise.all([
    db.purchase.findMany({ where: bezahlteKaeufe(z), include: { customer: true }, orderBy: { paidAt: 'asc' } }),
    db.booking.findMany({
      where: vorOrtBezahlte(z),
      include: { customer: true, session: { include: { course: true } } },
      orderBy: { session: { startsAt: 'asc' } },
    }),
  ])
  return [
    ['Datum', 'Name', 'Mail', 'Bezeichnung', 'Zahlart', 'Status', 'Betrag', 'Erstattet', 'Nummer'],
    ...kaeufe.map((k) => [
      zeit(k.paidAt),
      k.customer.name,
      k.customer.email,
      k.productName,
      k.method,
      k.status,
      betrag(k.amountCent),
      betrag(k.refundedCent),
      k.id,
    ]),
    ...vorOrt.map((b) => [
      zeit(b.session.startsAt),
      b.customer?.name ?? b.guestName,
      b.customer?.email,
      b.session.course.title,
      'VOR_ORT',
      b.paymentStatus,
      betrag(b.priceCent),
      betrag(0),
      b.id,
    ]),
  ]
}

/** `von` und `bis` sind Berliner Kalendertage, beide eingeschlossen. */
export async function exportiereCsv(o: {
  art: 'buchungen' | 'zahlungen'
  von: Tag
  bis: Tag
  actor: string
}): Promise<string> {
  if (o.bis < o.von) throw new BuchungsFehler('EINGABE', 'Das Ende muss nach dem Anfang liegen.')
  const z = { von: berlinZuUtc(o.von, '00:00'), bis: berlinZuUtc(plusTage(o.bis, 1), '00:00') }
  const zeilen = o.art === 'buchungen' ? await buchungenZeilen(z) : await zahlungenZeilen(z)
  await protokolliere(db, {
    actor: o.actor,
    action: 'csv.exportiert',
    entity: 'export',
    entityId: o.art,
    details: { von: o.von, bis: o.bis, zeilen: zeilen.length - 1 },
  })
  return alsCsv(zeilen)
}
