/**
 * Bausteine für die Buchungstests. Nur erfundene Personen unter example.org.
 */

import type { CourseArea, ProductType } from '@prisma/client'
import { db } from '../src/lib/buchung/db'
import { stelleKarteFuerTeamAus } from '../src/lib/buchung/kaeufe'

let nr = 0
export const STUNDE = 3_600_000
export const JETZT = new Date('2027-01-11T09:00:00Z')
export const inStunden = (h: number, von = JETZT) => new Date(von.getTime() + h * STUNDE)

export async function kurs(
  o: { area?: CourseArea; capacity?: number; forChildren?: boolean; trainerId?: string } = {}
) {
  nr += 1
  return db.course.create({
    data: {
      slug: `testkurs-${nr}`,
      title: `Testkurs ${nr}`,
      description: 'Nur für Tests',
      fuerWen: 'Alle',
      target: o.forChildren ? 'kinder' : 'erwachsene',
      trainer: 'Robin Beispiel',
      status: 'PUBLISHED',
      offer: {
        create: {
          bookable: true,
          area: o.area ?? 'CAPOEIRA',
          capacity: o.capacity ?? 10,
          forChildren: o.forChildren ?? false,
          trainerId: o.trainerId,
        },
      },
    },
  })
}

export async function termin(
  o: { startsAt?: Date; capacity?: number; courseId?: string; trainerId?: string } & Parameters<typeof kurs>[0] = {}
) {
  const courseId = o.courseId ?? (await kurs(o)).id
  const startsAt = o.startsAt ?? inStunden(72)
  return db.courseSession.create({
    data: {
      courseId,
      plannedStart: startsAt,
      startsAt,
      endsAt: new Date(startsAt.getTime() + STUNDE),
      capacity: o.capacity ?? 10,
      trainerId: o.trainerId,
    },
  })
}

export async function kundin(o: { name?: string; locale?: string } = {}) {
  nr += 1
  return db.customer.create({
    data: { email: `person${nr}@example.org`, name: o.name ?? `Person ${nr}`, locale: o.locale },
  })
}

export function produkt(
  type: ProductType,
  o: { priceCent?: number; area?: CourseArea | null; units?: number; bookingsPerMonth?: number; minMonths?: number } = {}
) {
  return db.product.create({
    data: {
      type,
      name: `Test ${type}`,
      priceCent: o.priceCent ?? 1500,
      area: o.area ?? null,
      units: type === 'KARTE' ? (o.units ?? 5) : null,
      bookingsPerMonth: o.bookingsPerMonth,
      minMonths: o.minMonths ?? 0,
      active: true,
    },
  })
}

export async function karte(customerId: string, units = 5, o: { area?: CourseArea; validUntil?: Date } = {}) {
  const p = await produkt('KARTE', { units, area: o.area })
  return stelleKarteFuerTeamAus({
    customerId,
    productId: p.id,
    units,
    betragCent: null,
    method: 'BAR',
    validUntil: o.validUntil,
    actor: 'test',
    jetzt: JETZT,
  })
}

export function abo(
  customerId: string,
  o: { area?: CourseArea; bookingsPerMonth?: number; participantId?: string; cancelAt?: Date; stripeSubscriptionId?: string } = {}
) {
  return db.membership.create({
    data: {
      customerId,
      name: 'Test Abo',
      priceCent: 4000,
      area: o.area ?? 'CAPOEIRA',
      status: 'AKTIV',
      startedAt: JETZT,
      bookingsPerMonth: o.bookingsPerMonth,
      participantId: o.participantId,
      cancelAt: o.cancelAt,
      stripeSubscriptionId: o.stripeSubscriptionId,
    },
  })
}

export const mails = (kind?: string) => db.mailJob.findMany({ where: { kind }, orderBy: { createdAt: 'asc' } })
