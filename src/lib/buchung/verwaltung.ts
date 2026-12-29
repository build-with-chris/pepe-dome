/**
 * Was das Team im Admin liest und pflegt: Termine, Angebote, Trainer:innen,
 * Kund:innen und Produkte. Geld und Guthaben laufen über die Funktionen der
 * Buchung, hier steht nur, was dort fehlt.
 */

import type { Prisma } from '@prisma/client'
import { z } from 'zod'
import { kostenlosBis } from './buchen'
import { db, istDoppelt, transaktion } from './db'
import { emailSchema, profilSchema } from './eingaben'
import { BuchungsFehler } from './fehler'
import { kartenStaende } from './karten'
import { anonymisiere } from './konto'
import { loescheZugang } from './kunden-auth'
import { belegung } from './plaetze'
import { protokolliere } from './protokoll'
import { ladeRegeln } from './regeln'
import { aendereTermin, storniere, type TerminAenderung } from './stornieren'
import { gleicheTermineAb, type Abgleich } from './termine'
import { berlinTag, berlinZuUtc, plusTage, type Tag } from './zeit'

const id = z.string().min(1).max(64)
const name = z.string().trim().min(1).max(100)
const plaetze = z.number().int().min(1).max(500)
const bereich = z.enum(['KINDER', 'AKROBATIK', 'CAPOEIRA', 'WORKSHOP'])
const uhrzeit = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const tagSchema = z.iso.date()

// ---------------------------------------------------------------- Termine

export const terminSchema = z.object({
  tag: tagSchema,
  von: uhrzeit,
  bis: uhrzeit,
  capacity: plaetze,
  trainerId: id.nullable(),
  note: z.string().trim().max(300).nullable(),
})
export const sonderterminSchema = terminSchema.extend({ courseId: id })
type TerminEingabe = z.infer<typeof terminSchema>

/** Berliner Zeiten in UTC. Endet der Kurs vor dem Beginn, geht er über Mitternacht. */
export function zeitraum({ tag, von, bis }: Pick<TerminEingabe, 'tag' | 'von' | 'bis'>) {
  const startsAt = berlinZuUtc(tag, von)
  const endsAt = berlinZuUtc(bis <= von ? plusTage(tag, 1) : tag, bis)
  if (endsAt.getTime() - startsAt.getTime() > 12 * 3_600_000) {
    throw new BuchungsFehler('EINGABE', 'Das Ende muss nach dem Beginn liegen.')
  }
  return { startsAt, endsAt }
}

async function pruefeTrainer(trainerId: string | null): Promise<void> {
  if (trainerId && !(await db.trainer.count({ where: { id: trainerId, active: true } }))) {
    throw new BuchungsFehler('EINGABE', 'Diese Trainerin oder dieser Trainer ist nicht aktiv.')
  }
}

export async function ladeWoche(montag: Tag, jetzt = new Date()) {
  const termine = await db.courseSession.findMany({
    where: { startsAt: { gte: berlinZuUtc(montag, '00:00'), lt: berlinZuUtc(plusTage(montag, 7), '00:00') } },
    include: {
      course: { select: { title: true, trainer: true } },
      trainer: { select: { name: true } },
      _count: { select: { waitlist: { where: { status: { in: ['WARTET', 'ANGEBOTEN'] } } } } },
    },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
  })
  const belegt = await belegung(db, termine.map((t) => t.id), jetzt)
  return termine.map(({ _count, ...t }) => ({ ...t, belegt: belegt.get(t.id) ?? 0, wartend: _count.waitlist }))
}

/** Gibt nur weiter, was sich wirklich ändert. Sonst scheitert ein laufender Kurs an seiner Uhrzeit. */
export async function aendereTerminFuerTeam(
  sessionId: string,
  { capacity, ...e }: Omit<TerminEingabe, 'capacity'> & { capacity?: number },
  actor: string,
  vonTrainer?: string
): Promise<void> {
  const alt = await db.courseSession.findUnique({ where: { id: sessionId } })
  if (!alt) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const { startsAt, endsAt } = zeitraum(e)
  const aenderung: TerminAenderung = {}
  if (startsAt.getTime() !== alt.startsAt.getTime()) aenderung.startsAt = startsAt
  if (endsAt.getTime() !== alt.endsAt.getTime()) aenderung.endsAt = endsAt
  if (capacity !== undefined && capacity !== alt.capacity) aenderung.capacity = capacity
  if ((e.note || null) !== alt.note) aenderung.note = e.note || null
  if (e.trainerId !== alt.trainerId) {
    await pruefeTrainer(e.trainerId)
    aenderung.trainerId = e.trainerId
  }
  if (Object.keys(aenderung).length > 0) await aendereTermin({ sessionId, aenderung, actor, vonTrainer })
}

export async function legeSonderterminAn(e: z.infer<typeof sonderterminSchema>, actor: string) {
  const zeit = zeitraum(e)
  if (zeit.startsAt <= new Date()) throw new BuchungsFehler('EINGABE', 'Der Beginn muss in der Zukunft liegen.')
  await pruefeTrainer(e.trainerId)
  if (!(await db.courseOffer.count({ where: { courseId: e.courseId, bookable: true } }))) {
    throw new BuchungsFehler('EINGABE', 'Dieser Kurs ist nicht buchbar. Schalte ihn zuerst unter Angebote ein.')
  }
  return transaktion(async (tx) => {
    const termin = await tx.courseSession.create({
      data: {
        ...zeit,
        courseId: e.courseId,
        plannedStart: zeit.startsAt,
        capacity: e.capacity,
        trainerId: e.trainerId,
        note: e.note || null,
        manual: true,
      },
    })
    await protokolliere(tx, { actor, action: 'termin.angelegt', entity: 'session', entityId: termin.id })
    return { id: termin.id }
  }).catch((f) => {
    if (istDoppelt(f)) throw new BuchungsFehler('NICHT_MOEGLICH', 'Zu dieser Zeit gibt es den Kurs schon.')
    throw f
  })
}

// --------------------------------------------- Angebote und Trainer:innen

export const angebotSchema = z.object({
  bookable: z.boolean(),
  area: bereich,
  capacity: plaetze,
  forChildren: z.boolean(),
  urbanSports: z.boolean(),
  wellpass: z.boolean(),
  trainerId: id.nullable(),
})

export const ladeAngebote = () =>
  db.course.findMany({
    where: { OR: [{ status: { not: 'ARCHIVED' } }, { offer: { isNot: null } }] },
    select: {
      id: true,
      title: true,
      target: true,
      status: true,
      bookingUrl: true,
      offer: true,
      _count: { select: { slots: true } },
    },
    orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
  })

export async function speichereAngebot(
  courseId: string,
  e: z.infer<typeof angebotSchema>,
  actor: string
): Promise<Abgleich> {
  const kurs = await db.course.findUnique({ where: { id: courseId }, include: { offer: true } })
  if (!kurs) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (e.bookable && kurs.bookingUrl) {
    throw new BuchungsFehler('NICHT_MOEGLICH', 'Dieser Kurs wird über einen eigenen Link gebucht.')
  }
  if (e.trainerId !== (kurs.offer?.trainerId ?? null)) await pruefeTrainer(e.trainerId)
  await transaktion(async (tx) => {
    await tx.courseOffer.upsert({ where: { courseId }, create: { courseId, ...e }, update: e })
    await protokolliere(tx, { actor, action: 'angebot.geaendert', entity: 'course', entityId: courseId, details: e })
  })
  return gleicheTermineAb()
}

export const trainerSchema = z.object({ name, email: emailSchema, active: z.boolean() })

export const ladeTrainer = () => db.trainer.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }] })

export function speichereTrainer(trainerId: string | null, e: z.infer<typeof trainerSchema>, actor: string) {
  return transaktion(async (tx) => {
    if (trainerId && !(await tx.trainer.count({ where: { id: trainerId } }))) throw new BuchungsFehler('NICHT_GEFUNDEN')
    const t = trainerId
      ? await tx.trainer.update({ where: { id: trainerId }, data: e })
      : await tx.trainer.create({ data: e })
    await protokolliere(tx, {
      actor,
      action: trainerId ? 'trainer.geaendert' : 'trainer.angelegt',
      entity: 'trainer',
      entityId: t.id,
      details: { aktiv: t.active },
    })
    return { id: t.id }
  }).catch((f) => {
    if (istDoppelt(f)) throw new BuchungsFehler('NICHT_MOEGLICH', 'Diese Mailadresse ist schon eingetragen.')
    throw f
  })
}

// --------------------------------------------------------------- Personen

export const kundeSchema = z.object({ name, email: emailSchema, phone: profilSchema.shape.phone })
export const kundeAendernSchema = z.union([
  kundeSchema.strict(),
  z.object({ internalNote: z.string().trim().max(2000).nullable() }).strict(),
])

export const JE_SEITE = 25

export async function sucheKunden(suche: string, seite: number) {
  const contains = { contains: suche, mode: 'insensitive' as const }
  const where: Prisma.CustomerWhereInput = {
    anonymizedAt: null,
    ...(suche ? { OR: [{ name: contains }, { email: contains }] } : {}),
  }
  const [anzahl, personen] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      select: { id: true, name: true, email: true, phone: true, createdAt: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (seite - 1) * JE_SEITE,
      take: JE_SEITE,
    }),
  ])
  return { anzahl, personen, seiten: Math.max(1, Math.ceil(anzahl / JE_SEITE)) }
}

function mailVergeben(f: unknown): never {
  if (istDoppelt(f)) throw new BuchungsFehler('NICHT_MOEGLICH', 'Zu dieser Mailadresse gibt es schon ein Konto.')
  throw f
}

export function legeKundeAn(e: z.infer<typeof kundeSchema>, actor: string) {
  return transaktion(async (tx) => {
    const kunde = await tx.customer.create({ data: e })
    await protokolliere(tx, { actor, action: 'konto.angelegt', entity: 'customer', entityId: kunde.id })
    return { id: kunde.id }
  }).catch(mailVergeben)
}

export function aendereKunde(customerId: string, e: z.infer<typeof kundeAendernSchema>, actor: string) {
  return transaktion(async (tx) => {
    const { count } = await tx.customer.updateMany({ where: { id: customerId, anonymizedAt: null }, data: e })
    if (count === 0) throw new BuchungsFehler('NICHT_GEFUNDEN')
    await protokolliere(tx, {
      actor,
      action: 'konto.geaendert',
      entity: 'customer',
      entityId: customerId,
      details: { felder: Object.keys(e) },
    })
  }).catch(mailVergeben)
}

export async function ladeKunde(customerId: string) {
  const kunde = await db.customer.findUnique({
    where: { id: customerId },
    include: {
      participants: { orderBy: { createdAt: 'asc' } },
      bookings: {
        include: { session: { include: { course: { select: { title: true } } } }, participant: true },
        orderBy: { session: { startsAt: 'desc' } },
        take: 200,
      },
      passes: { include: { entries: { orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'desc' } },
      memberships: { include: { participant: true }, orderBy: { createdAt: 'desc' } },
      purchases: { include: { pass: { select: { id: true } } }, orderBy: { createdAt: 'desc' }, take: 200 },
    },
  })
  if (!kunde) return null
  const [regeln, staende] = await Promise.all([ladeRegeln(db), kartenStaende(db, kunde.passes.map((p) => p.id))])
  const stand = (passId: string) => staende.get(passId) ?? { guthaben: 0, zurueckgelegt: 0, frei: 0 }
  return {
    ...kunde,
    bookings: kunde.bookings.map((b) => ({ ...b, kostenlosBis: kostenlosBis(b.session, regeln) })),
    passes: kunde.passes.map((p) => ({ ...p, stand: stand(p.id) })),
    purchases: kunde.purchases.map((p) => ({ ...p, freieEinheiten: p.pass ? stand(p.pass.id).frei : 0 })),
  }
}

/** Termine, für die das Team jetzt jemanden eintragen kann, auch heute schon gelaufene. */
export const ladeBuchbareTermine = (jetzt = new Date()) =>
  db.courseSession.findMany({
    where: {
      status: 'GEPLANT',
      startsAt: { gte: berlinZuUtc(berlinTag(jetzt), '00:00') },
      course: { offer: { isNot: null } },
    },
    select: {
      id: true,
      startsAt: true,
      course: { select: { title: true, offer: { select: { forChildren: true, area: true } } } },
    },
    orderBy: { startsAt: 'asc' },
    take: 300,
  })

/**
 * Stornieren durch das Team. Es gilt dieselbe Frist wie auf der Website. Wer
 * danach noch Geld zurückgibt, erstattet aus Kulanz, und das darf nicht jede Rolle.
 */
export async function storniereFuerTeam(o: {
  bookingId: string
  trotzFrist: boolean
  darfErstatten: boolean
  actor: string
  jetzt?: Date
}) {
  const jetzt = o.jetzt ?? new Date()
  const b = await db.booking.findUnique({ where: { id: o.bookingId }, include: { session: true } })
  if (!b) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const rechtzeitig = jetzt <= kostenlosBis(b.session, await ladeRegeln(db))
  const onlineBezahlt = b.tariff === 'ONLINE' && b.paymentStatus === 'BEZAHLT'
  if (!rechtzeitig && o.trotzFrist && onlineBezahlt && !o.darfErstatten) {
    throw new BuchungsFehler('KEINE_BERECHTIGUNG')
  }
  return storniere({
    bookingId: b.id,
    actor: o.actor,
    grund: 'TEAM',
    erstatten: rechtzeitig || o.trotzFrist,
    jetzt,
  })
}

/** Konto anonymisieren und den Login löschen. Scheitert nur der Login, kommt seine Id zurück. */
export async function loescheKonto(customerId: string, actor: string): Promise<{ offenerLogin: string | null }> {
  const authUserId = await anonymisiere({ customerId, actor })
  if (!authUserId) return { offenerLogin: null }
  try {
    await loescheZugang(authUserId)
    return { offenerLogin: null }
  } catch (e) {
    console.error('[buchung] Login nicht gelöscht:', e instanceof Error ? e.message : e)
    return { offenerLogin: authUserId }
  }
}

/** Letzter Augenblick eines Berliner Tages. */
export function endeDesTages(tag: Tag): Date {
  const ende = new Date(berlinZuUtc(plusTage(tag, 1), '00:00').getTime() - 1000)
  if (ende <= new Date()) throw new BuchungsFehler('EINGABE', 'Das Datum muss in der Zukunft liegen.')
  return ende
}

// --------------------------------------------------------------- Produkte

const gemeinsam = {
  name,
  description: z.string().trim().max(500).nullable(),
  area: bereich.nullable(),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).max(999),
}
// Unter 50 Cent nimmt Stripe keine Zahlung an.
const preis = z.number().int().min(50).max(500_000)
const einzeln = { ...gemeinsam, priceCent: z.union([z.literal(0), preis]) }

export const produktSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('SCHNUPPER'), ...einzeln }),
  z.object({ type: z.literal('EINZEL'), ...einzeln }),
  z.object({
    type: z.literal('KARTE'),
    ...gemeinsam,
    priceCent: preis,
    units: z.number().int().min(1).max(100),
    validityMonths: z.number().int().min(1).max(120).nullable(),
  }),
  z.object({
    type: z.literal('ABO'),
    ...gemeinsam,
    priceCent: preis,
    bookingsPerMonth: z.number().int().min(1).max(100).nullable(),
    minMonths: z.number().int().min(0).max(24),
  }),
])

export const ladeProdukte = () =>
  db.product.findMany({ orderBy: [{ type: 'asc' }, { active: 'desc' }, { sortOrder: 'asc' }, { priceCent: 'asc' }] })

/** Die Art bleibt, wie sie ist. Verkaufte Karten und Abos hängen daran. */
export function speichereProdukt(productId: string | null, e: z.infer<typeof produktSchema>, actor: string) {
  return transaktion(async (tx) => {
    const alt = productId ? await tx.product.findUnique({ where: { id: productId } }) : null
    if (productId && !alt) throw new BuchungsFehler('NICHT_GEFUNDEN')
    if (alt && alt.type !== e.type) throw new BuchungsFehler('NICHT_MOEGLICH')
    const p = alt
      ? await tx.product.update({ where: { id: alt.id }, data: e })
      : await tx.product.create({ data: e })
    await protokolliere(tx, {
      actor,
      action: alt ? 'produkt.geaendert' : 'produkt.angelegt',
      entity: 'product',
      entityId: p.id,
      details: { vorherCent: alt?.priceCent ?? null, preisCent: p.priceCent, aktiv: p.active },
    })
    return { id: p.id }
  })
}
