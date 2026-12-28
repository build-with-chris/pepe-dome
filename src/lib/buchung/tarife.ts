/**
 * Womit eine Person einen Termin buchen darf. Reihenfolge: Abo, Karte, dann
 * Produkte zum Einzelpreis.
 *
 * Die Website zeigt diese Liste an, und beim Buchen wird sie neu berechnet.
 * Vom Browser kommt nur, welcher Eintrag gewählt wurde, nie ein Preis.
 */

import type { CourseArea, Prisma, Product } from '@prisma/client'
import type { Db } from './db'
import { kartenStaende } from './karten'
import type { Regeln } from './regeln'
import { monatsgrenzen } from './zeit'

export type TarifArt = 'ABO' | 'KARTE' | 'ONLINE' | 'VOR_ORT'

export interface Tarif {
  art: TarifArt
  /** Id von Abo, Karte oder Produkt. */
  id: string
  name: string
  priceCent: number
  /** Karte: freie Einheiten. Abo: freie Buchungen im Monat, null = unbegrenzt. */
  frei?: number | null
  schnupper?: boolean
}

export interface TarifTermin {
  id: string
  startsAt: Date
  area: CourseArea
}

/**
 * Gilt etwas für diesen Bereich? Ohne Bereich gilt es für alle Kurse, aber
 * nicht für Workshops: Ein Workshoptag kostet mehr als eine Kurseinheit.
 */
const passt = (area: CourseArea): { OR: { area: CourseArea | null }[] } => ({
  OR: area === 'WORKSHOP' ? [{ area }] : [{ area: null }, { area }],
})

/** Buchungen, die ein Abo in dem Monat verbraucht, in dem der Termin liegt. */
export function aboBuchungenImMonat(d: Db, membershipId: string, startsAt: Date): Promise<number> {
  const { von, bis } = monatsgrenzen(startsAt)
  return d.booking.count({
    where: {
      membershipId,
      status: 'BESTAETIGT',
      session: { startsAt: { gte: von, lt: bis } },
    },
  })
}

/** Karten und Abos, mit denen man einen Kurs dieses Bereichs buchen kann. */
export function dauerProdukte(d: Db, area: CourseArea): Promise<Product[]> {
  return d.product.findMany({
    where: { active: true, type: { in: ['KARTE', 'ABO'] }, ...passt(area) },
    orderBy: [{ area: 'asc' }, { sortOrder: 'asc' }],
  })
}

/** Einzelpreise, wie sie auch ohne Anmeldung sichtbar sind. */
export function einzelProdukte(d: Db, area: CourseArea): Promise<Product[]> {
  return d.product.findMany({
    where: { active: true, type: { in: ['SCHNUPPER', 'EINZEL'] }, ...passt(area) },
    orderBy: [{ sortOrder: 'asc' }, { priceCent: 'asc' }],
  })
}

export function produktTarife(
  produkte: Product[],
  o: { regeln: Regeln; stripe: boolean; schnupper: boolean; team?: boolean }
): Tarif[] {
  const arten: TarifArt[] = []
  if (o.stripe && !o.team) arten.push('ONLINE')
  if (o.regeln.vorOrtErlaubt || o.team) arten.push('VOR_ORT')
  return produkte
    .filter((p) => o.schnupper || p.type !== 'SCHNUPPER')
    .flatMap((p) =>
      // Kostenlose Angebote brauchen keine Bezahlseite.
      (p.priceCent === 0 ? (['VOR_ORT'] as TarifArt[]) : arten).map((art) => ({
        art,
        id: p.id,
        name: p.name,
        priceCent: p.priceCent,
        schnupper: p.type === 'SCHNUPPER',
      }))
    )
}

export async function ladeTarife(
  d: Db,
  o: {
    termin: TarifTermin
    customerId: string
    participantId: string | null
    regeln: Regeln
    stripe: boolean
    jetzt: Date
    team?: boolean
  }
): Promise<Tarif[]> {
  const { termin, customerId, participantId, jetzt } = o
  const tarife: Tarif[] = []

  const abos = await d.membership.findMany({
    where: {
      customerId,
      participantId,
      status: 'AKTIV',
      AND: [passt(termin.area), { OR: [{ cancelAt: null }, { cancelAt: { gt: termin.startsAt } }] }],
    } satisfies Prisma.MembershipWhereInput,
    orderBy: { createdAt: 'asc' },
  })
  for (const abo of abos) {
    const frei =
      abo.bookingsPerMonth === null
        ? null
        : abo.bookingsPerMonth - (await aboBuchungenImMonat(d, abo.id, termin.startsAt))
    if (frei === null || frei > 0) tarife.push({ art: 'ABO', id: abo.id, name: abo.name, priceCent: 0, frei })
  }

  const karten = await d.pass.findMany({
    where: { customerId, validUntil: { gte: termin.startsAt }, ...passt(termin.area) },
    orderBy: { validUntil: 'asc' },
  })
  const staende = await kartenStaende(d, karten.map((k) => k.id))
  for (const karte of karten) {
    const frei = staende.get(karte.id)?.frei ?? 0
    if (frei > 0) tarife.push({ art: 'KARTE', id: karte.id, name: karte.name, priceCent: 0, frei })
  }

  const produkte = await einzelProdukte(d, termin.area)
  // Eine abgebrochene Bezahlung für genau diesen Termin zählt nicht, sonst
  // wäre das Schnupperangebot nach dem Abbruch eine halbe Stunde lang weg.
  const schnupper =
    produkte.some((p) => p.type === 'SCHNUPPER') &&
    (await d.booking.count({
      where: {
        customerId,
        participantId,
        OR: [
          { status: 'BESTAETIGT' },
          { status: 'RESERVIERT', heldUntil: { gt: jetzt }, sessionId: { not: termin.id } },
        ],
      },
    })) === 0
  return [...tarife, ...produktTarife(produkte, { ...o, schnupper })]
}
