/**
 * Trainerbereich: wer darf was sehen, und die Listen dazu.
 *
 * Trainer sehen nur Termine, die ihnen zugeteilt sind. Mailadressen, private
 * Telefonnummern und interne Notizen werden hier gar nicht erst abgefragt.
 */

import type { Attendance, PartnerStatus, Prisma } from '@prisma/client'
import { redirect } from 'next/navigation'
import type { z as Zod } from 'zod'
import { canRoleEdit, hasAdminAccess, ROLES, type UserRole } from '@/lib/roles'
import { getCurrentAdmin } from '@/lib/roles.server'
import { db } from './db'
import { BuchungsFehler } from './fehler'
import { kartenStaende, type Stand } from './karten'
import { belegung } from './plaetze'
import { sageAb } from './stornieren'
import { aendereTerminFuerTeam, terminSchema } from './verwaltung'
import { berlinTag, berlinZuUtc, plusTage } from './zeit'

const TAGE = 14
/** Eigene Termine reichen weiter nach vorn, damit man Urlaub rechtzeitig absagen kann. */
const EIGENE_TAGE = 56

export interface Zugang {
  rolle: UserRole
  name: string
  actor: string
  /** Sieht alle Termine, nicht nur die eigenen. */
  alle: boolean
  /** Eigene Trainerzeile. Leer, wenn die Mailadresse keiner zugeordnet ist. */
  trainerId: string | null
  darfAendern: boolean
  darfUeberbuchen: boolean
}

type Person = NonNullable<Awaited<ReturnType<typeof getCurrentAdmin>>>

async function zugangFuer(person: Person): Promise<Zugang> {
  const alle = hasAdminAccess(person.role)
  const email = person.email?.trim().toLowerCase()
  const eintrag = email
    ? await db.trainer.findFirst({ where: { email, active: true }, select: { id: true, name: true } })
    : null
  const trainer = alle ? null : eintrag
  const bearbeiten = canRoleEdit(person.role)
  return {
    rolle: person.role,
    // Steht als Absender in Mails, deshalb nie ein Teil der privaten Mailadresse.
    name: eintrag?.name || person.fullName || 'Team Pepe Dome',
    actor: `team:${person.userId}`,
    alle,
    trainerId: trainer?.id ?? null,
    darfAendern: bearbeiten || trainer !== null,
    darfUeberbuchen: bearbeiten,
  }
}

/** Für Seiten: leitet weg, wer hier nichts zu suchen hat. */
export async function seitenZugang(): Promise<Zugang> {
  const person = await getCurrentAdmin()
  if (!person) redirect('/admin/sign-in')
  if (person.role === ROLES.NONE) redirect('/admin/zugang')
  return zugangFuer(person)
}

/** Für Routen, nach requireApiRole. */
export async function apiZugang(): Promise<Zugang> {
  const person = await getCurrentAdmin()
  if (!person) throw new BuchungsFehler('NICHT_ANGEMELDET')
  if (person.role === ROLES.NONE) throw new BuchungsFehler('KEINE_BERECHTIGUNG')
  return zugangFuer(person)
}

function sichtbar(z: Zugang): Prisma.CourseSessionWhereInput {
  // Der leere Text trifft nichts. Mit null kämen alle Termine ohne Trainer.
  return z.alle ? {} : { trainerId: z.trainerId ?? '' }
}

function pruefeAendern(z: Zugang): void {
  if (!z.darfAendern) throw new BuchungsFehler('KEINE_BERECHTIGUNG')
}

/** Darf hier geändert werden? Fremde Termine gibt es für Trainer nicht. */
export async function pruefeTermin(z: Zugang, sessionId: string): Promise<void> {
  pruefeAendern(z)
  if (!(await db.courseSession.count({ where: { id: sessionId, ...sichtbar(z) } }))) {
    throw new BuchungsFehler('NICHT_GEFUNDEN')
  }
}

/** Wie pruefeTermin, ausgehend von der Buchung. Liefert den Termin dazu. */
export async function pruefeBuchung(z: Zugang, bookingId: string): Promise<string> {
  pruefeAendern(z)
  const buchung = await db.booking.findFirst({
    where: { id: bookingId, session: { is: sichtbar(z) } },
    select: { sessionId: true },
  })
  if (!buchung) throw new BuchungsFehler('NICHT_GEFUNDEN')
  return buchung.sessionId
}

/** Wie pruefeTermin, aber der Kurs darf noch nicht vorbei sein. */
async function pruefeOffenenTermin(z: Zugang, sessionId: string, jetzt: Date): Promise<void> {
  await pruefeTermin(z, sessionId)
  if (!(await db.courseSession.count({ where: { id: sessionId, endsAt: { gt: jetzt } } }))) {
    throw new BuchungsFehler('NICHT_MOEGLICH', 'Der Kurs ist schon vorbei.')
  }
}

/** Ändert das Team selbst, braucht es keine Meldung an das Team. */
const trainerName = (z: Zugang) => (z.alle ? undefined : z.name)

export async function sageTerminAb(z: Zugang, sessionId: string, hinweis: string | null, jetzt = new Date()) {
  await pruefeOffenenTermin(z, sessionId, jetzt)
  return sageAb({ sessionId, hinweis, actor: z.actor, vonTrainer: trainerName(z), jetzt })
}

/** Ohne Plätze: Mehr Leute als vorgesehen lässt nur das Team zu. */
export const eigenerTerminSchema = terminSchema.omit({ capacity: true })

/** `abgegeben`: Den Termin leitet jetzt jemand anderes, er verschwindet aus der eigenen Liste. */
export async function aendereEigenenTermin(
  z: Zugang,
  sessionId: string,
  e: Zod.infer<typeof eigenerTerminSchema>
): Promise<{ abgegeben: boolean }> {
  await pruefeOffenenTermin(z, sessionId, new Date())
  if (!z.alle && !e.trainerId) {
    throw new BuchungsFehler('EINGABE', 'Bitte wähle aus, wer den Kurs leitet, oder sag ihn ab.')
  }
  await aendereTerminFuerTeam(sessionId, e, z.actor, trainerName(z))
  return { abgegeben: !z.alle && e.trainerId !== z.trainerId }
}

/** Kurse, die nach diesem Zeitpunkt endeten, lassen sich noch anschreiben, etwa wegen Fundsachen. */
export const schreibbarSeit = (jetzt: Date) => new Date(jetzt.getTime() - TAGE * 86_400_000)

const wartend = (jetzt: Date): Prisma.WaitlistEntryWhereInput => ({
  OR: [{ status: 'WARTET' }, { status: 'ANGEBOTEN', offerUntil: { gt: jetzt } }],
})

export interface ListenTermin {
  id: string
  kurs: string
  beginn: string
  ende: string
  trainer: string | null
  abgesagt: boolean
  hinweis: string | null
  plaetze: number
  angemeldet: number
  warteliste: number
  vorbei: boolean
  /** Personen ohne eingetragene Anwesenheit. */
  offen: number
}

export interface Terminliste {
  heute: ListenTermin[]
  kommende: ListenTermin[]
  /** Neueste zuerst. */
  vergangene: ListenTermin[]
}

export async function ladeTerminliste(z: Zugang, jetzt = new Date()): Promise<Terminliste> {
  const heute = berlinTag(jetzt)
  const termine = await db.courseSession.findMany({
    where: {
      ...sichtbar(z),
      startsAt: {
        gte: berlinZuUtc(plusTage(heute, -TAGE), '00:00'),
        lt: berlinZuUtc(plusTage(heute, (z.alle ? TAGE : EIGENE_TAGE) + 1), '00:00'),
      },
    },
    include: { trainer: { select: { name: true } }, course: { select: { title: true } } },
    orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
  })
  const ids = termine.map((t) => t.id)
  const buchungen = await db.booking.groupBy({
    by: ['sessionId', 'attendance'],
    where: { sessionId: { in: ids }, status: 'BESTAETIGT' },
    _count: { _all: true },
  })
  const wartende = await db.waitlistEntry.groupBy({
    by: ['sessionId'],
    where: { sessionId: { in: ids }, ...wartend(jetzt) },
    _count: { _all: true },
  })

  const liste: Terminliste = { heute: [], kommende: [], vergangene: [] }
  for (const t of termine) {
    const eigene = buchungen.filter((b) => b.sessionId === t.id)
    const tag = berlinTag(t.startsAt)
    const ziel = tag === heute ? liste.heute : tag > heute ? liste.kommende : liste.vergangene
    ziel.push({
      id: t.id,
      kurs: t.course.title,
      beginn: t.startsAt.toISOString(),
      ende: t.endsAt.toISOString(),
      trainer: t.trainer?.name ?? null,
      abgesagt: t.status === 'ABGESAGT',
      hinweis: t.note,
      plaetze: t.capacity,
      angemeldet: eigene.reduce((n, b) => n + b._count._all, 0),
      warteliste: wartende.find((w) => w.sessionId === t.id)?._count._all ?? 0,
      vorbei: t.endsAt <= jetzt,
      offen: eigene.find((b) => b.attendance === 'OFFEN')?._count._all ?? 0,
    })
  }
  liste.vergangene.reverse()
  return liste
}

const teilnehmerFelder = {
  id: true,
  guestName: true,
  source: true,
  tariff: true,
  paymentStatus: true,
  priceCent: true,
  trial: true,
  attendance: true,
  partnerStatus: true,
  passId: true,
  customer: { select: { name: true, emergencyPhone: true, anonymizedAt: true } },
  participant: { select: { firstName: true, birthYear: true } },
} satisfies Prisma.BookingSelect
type Zeile = Prisma.BookingGetPayload<{ select: typeof teilnehmerFelder }>

export interface Teilnehmer {
  id: string
  name: string
  /** Bei Kindern: Alter nach Jahrgang, Elternteil und Notfallnummer. */
  kind: { alter: number | null; eltern: string | null; notfall: string | null } | null
  marken: string[]
  /** Freie Einheiten, wenn mit einer Karte gebucht wurde. */
  karteFrei: number | null
  anwesenheit: Attendance
  /** Hat ein Konto und lässt sich anschreiben. Die Adresse selbst bleibt auf dem Server. */
  perMail: boolean
  vorOrt: { betragCent: number; bezahlt: boolean } | null
  partner: { name: 'Urban Sports' | 'Wellpass'; status: PartnerStatus } | null
}

export interface TerminDetail extends Omit<ListenTermin, 'vorbei' | 'offen'> {
  /** Plätze, die gerade für eine Zahlung oder ein Angebot freigehalten werden. */
  gehalten: number
  /** Anwesenheit geht erst am Kurstag. */
  zuFrueh: boolean
  darfAendern: boolean
  darfUeberbuchen: boolean
  gastMoeglich: boolean
  trainerId: string | null
  /** Ändern, vertreten lassen und absagen geht nur bis zum Ende des Kurses. */
  aenderbar: boolean
  schreibbar: boolean
  /** Wer als Vertretung infrage kommt. */
  trainerWahl: { id: string; name: string; active: boolean }[]
  geladen: string
  teilnehmer: Teilnehmer[]
}

function marken(b: Zeile): string[] {
  const liste: string[] = []
  if (b.tariff === 'KARTE') liste.push('Karte')
  if (b.tariff === 'ABO') liste.push('Abo')
  if (b.trial) liste.push('Schnupperstunde')
  else if (b.tariff === 'ONLINE' || b.tariff === 'VOR_ORT') liste.push('Einzelstunde')
  if (b.tariff === 'KOSTENLOS') liste.push('kostenlos')
  if (b.tariff === 'ONLINE' && b.paymentStatus === 'BEZAHLT') liste.push('online bezahlt')
  if (b.source === 'URBAN_SPORTS') liste.push('Urban Sports')
  if (b.source === 'WELLPASS') liste.push('Wellpass')
  if (b.source === 'TEAM') liste.push('vom Team')
  return liste
}

function alsTeilnehmer(
  b: Zeile,
  jahr: number,
  staende: Map<string, Stand>
): Teilnehmer {
  const kind = b.participant
  return {
    id: b.id,
    name: kind?.firstName ?? b.customer?.name ?? b.guestName ?? 'Ohne Namen',
    kind: kind
      ? {
          // Nach einer Löschanfrage steht der Jahrgang auf 0.
          alter: kind.birthYear > 0 ? jahr - kind.birthYear : null,
          eltern: b.customer?.name ?? null,
          notfall: b.customer?.emergencyPhone ?? null,
        }
      : null,
    marken: marken(b),
    karteFrei: b.passId ? (staende.get(b.passId)?.frei ?? 0) : null,
    anwesenheit: b.attendance,
    perMail: b.customer !== null && b.customer.anonymizedAt === null,
    vorOrt:
      b.tariff === 'VOR_ORT' ? { betragCent: b.priceCent ?? 0, bezahlt: b.paymentStatus === 'BEZAHLT' } : null,
    partner:
      b.tariff === 'PARTNER'
        ? { name: b.source === 'WELLPASS' ? 'Wellpass' : 'Urban Sports', status: b.partnerStatus ?? 'AUSSTEHEND' }
        : null,
  }
}

export async function ladeTerminDetail(z: Zugang, id: string, jetzt = new Date()): Promise<TerminDetail> {
  const t = await db.courseSession.findFirst({
    where: { id, ...sichtbar(z) },
    include: {
      trainer: { select: { name: true } },
      course: { select: { title: true, offer: { select: { area: true } } } },
    },
  })
  if (!t) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const zeilen = await db.booking.findMany({
    where: { sessionId: id, status: 'BESTAETIGT' },
    select: teilnehmerFelder,
    orderBy: { createdAt: 'asc' },
  })
  const staende = await kartenStaende(db, [...new Set(zeilen.flatMap((b) => b.passId ?? []))])
  const belegt = (await belegung(db, [id], jetzt)).get(id) ?? 0
  const warteliste = await db.waitlistEntry.count({ where: { sessionId: id, ...wartend(jetzt) } })
  const tag = berlinTag(t.startsAt)
  const abgesagt = t.status === 'ABGESAGT'
  const aenderbar = z.darfAendern && !abgesagt && t.endsAt > jetzt
  const trainerWahl = aenderbar
    ? await db.trainer.findMany({ select: { id: true, name: true, active: true }, orderBy: { name: 'asc' } })
    : []

  return {
    id: t.id,
    kurs: t.course.title,
    beginn: t.startsAt.toISOString(),
    ende: t.endsAt.toISOString(),
    trainer: t.trainer?.name ?? null,
    abgesagt,
    hinweis: t.note,
    plaetze: t.capacity,
    angemeldet: zeilen.length,
    gehalten: Math.max(0, belegt - zeilen.length),
    warteliste,
    zuFrueh: tag > berlinTag(jetzt),
    darfAendern: z.darfAendern,
    darfUeberbuchen: z.darfUeberbuchen,
    gastMoeglich: z.darfAendern && !abgesagt && t.course.offer !== null && tag >= berlinTag(jetzt),
    trainerId: t.trainerId,
    aenderbar,
    schreibbar: z.darfAendern && !abgesagt && t.endsAt > schreibbarSeit(jetzt),
    trainerWahl,
    geladen: jetzt.toISOString(),
    teilnehmer: zeilen
      .map((b) => alsTeilnehmer(b, Number(tag.slice(0, 4)), staende))
      .sort((a, b) => a.name.localeCompare(b.name, 'de')),
  }
}

/** Eine Zeile der Liste nach einer Änderung, in derselben Form wie im Detail. */
export async function ladeTeilnehmer(z: Zugang, sessionId: string, bookingId: string): Promise<Teilnehmer> {
  const { teilnehmer } = await ladeTerminDetail(z, sessionId)
  const zeile = teilnehmer.find((t) => t.id === bookingId)
  if (!zeile) throw new BuchungsFehler('NICHT_GEFUNDEN')
  return zeile
}
