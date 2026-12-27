/**
 * Plätze eines Termins. Alle Kanäle teilen sich dieselbe Zahl: Website, Team,
 * Urban Sports, Wellpass und offene Angebote von der Warteliste.
 *
 * Wer einen Platz vergibt, sperrt vorher den Termin mit `sperreTermin`. Damit
 * laufen zwei Buchungen auf den letzten Platz nacheinander, nicht zugleich.
 */

import type { Prisma } from '@prisma/client'
import type { Db, Tx } from './db'
import { BuchungsFehler } from './fehler'

const mitKurs = {
  trainer: true,
  course: { include: { offer: true } },
} satisfies Prisma.CourseSessionInclude

export type TerminMitKurs = Prisma.CourseSessionGetPayload<{ include: typeof mitKurs }>

export async function sperreTermin(tx: Tx, sessionId: string): Promise<TerminMitKurs> {
  await tx.$queryRaw`SELECT id FROM course_sessions WHERE id = ${sessionId} FOR UPDATE`
  const termin = await tx.courseSession.findUnique({ where: { id: sessionId }, include: mitKurs })
  if (!termin) throw new BuchungsFehler('NICHT_GEFUNDEN')
  return termin
}

/** Belegung vieler Termine mit zwei Abfragen, für Kursplan und Listen. */
export async function belegung(d: Db, ids: string[], jetzt: Date): Promise<Map<string, number>> {
  const summe = new Map<string, number>()
  if (ids.length === 0) return summe
  const buchungen = await d.booking.groupBy({
    by: ['sessionId'],
    where: {
      sessionId: { in: ids },
      OR: [{ status: 'BESTAETIGT' }, { status: 'RESERVIERT', heldUntil: { gt: jetzt } }],
    },
    _count: { _all: true },
  })
  const angebote = await d.waitlistEntry.groupBy({
    by: ['sessionId'],
    where: { sessionId: { in: ids }, status: 'ANGEBOTEN', offerUntil: { gt: jetzt } },
    _count: { _all: true },
  })
  for (const { sessionId, _count } of [...buchungen, ...angebote]) {
    summe.set(sessionId, (summe.get(sessionId) ?? 0) + _count._all)
  }
  return summe
}

export async function freiePlaetze(
  d: Db,
  termin: { id: string; capacity: number },
  jetzt: Date
): Promise<number> {
  return termin.capacity - ((await belegung(d, [termin.id], jetzt)).get(termin.id) ?? 0)
}
