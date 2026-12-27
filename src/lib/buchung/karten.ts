/**
 * Mehrfachkarten als Journal mit zwei Summen je Karte.
 *
 *   Guthaben      Summe units      so viele Einheiten hat die Karte noch
 *   zurückgelegt  Summe reserved   davon für gebuchte Termine
 *   frei          Guthaben minus zurückgelegt
 *
 * Entwertet wird erst, wenn die Anwesenheit eingetragen ist. Vor jeder
 * Änderung wird die Karte gesperrt. Reihenfolge der Sperren überall gleich:
 * Termin, Buchung, Abo, Karte.
 */

import type { Attendance, PassEntryType } from '@prisma/client'
import type { Db, Tx } from './db'
import { BuchungsFehler } from './fehler'
import { berlinTag, berlinZuUtc, plusMonate, plusTage } from './zeit'

export interface Stand {
  guthaben: number
  zurueckgelegt: number
  frei: number
}

const stand = (units: number, reserved: number): Stand => ({
  guthaben: units,
  zurueckgelegt: reserved,
  frei: units - reserved,
})

export async function kartenStaende(d: Db, passIds: string[]): Promise<Map<string, Stand>> {
  if (passIds.length === 0) return new Map()
  const summen = await d.passEntry.groupBy({
    by: ['passId'],
    where: { passId: { in: passIds } },
    _sum: { units: true, reserved: true },
  })
  return new Map(summen.map((s) => [s.passId, stand(s._sum.units ?? 0, s._sum.reserved ?? 0)]))
}

export async function kartenStand(d: Db, passId: string): Promise<Stand> {
  return (await kartenStaende(d, [passId])).get(passId) ?? stand(0, 0)
}

/**
 * Letzter Augenblick der Gültigkeit. Ohne Angabe gelten drei Jahre ab Ende des
 * Kaufjahres, wie bei den Gutscheinen.
 */
export function gueltigBis(gekauft: Date, monate: number | null): Date {
  const tag = berlinTag(gekauft)
  const letzter = monate ? plusMonate(tag, monate) : `${Number(tag.slice(0, 4)) + 3}-12-31`
  return new Date(berlinZuUtc(plusTage(letzter, 1), '00:00').getTime() - 1000)
}

export interface Eintrag {
  passId: string
  type: PassEntryType
  units: number
  reserved: number
  key: string
  actor: string
  bookingId?: string
  reason?: string
}

/**
 * Schreibt einen Eintrag und lässt dabei weder Guthaben noch freie Einheiten
 * unter null fallen. Gibt es den Schlüssel schon, passiert nichts.
 */
export async function bucheEintrag(tx: Tx, e: Eintrag): Promise<Stand> {
  await tx.$queryRaw`SELECT id FROM passes WHERE id = ${e.passId} FOR UPDATE`
  const vorher = await kartenStand(tx, e.passId)
  if (await tx.passEntry.findUnique({ where: { key: e.key } })) return vorher

  const nachher = stand(vorher.guthaben + e.units, vorher.zurueckgelegt + e.reserved)
  if (nachher.guthaben < 0 || nachher.frei < 0) throw new BuchungsFehler('KARTE_LEER')
  if (nachher.zurueckgelegt < 0) throw new BuchungsFehler('NICHT_MOEGLICH')
  await tx.passEntry.create({ data: e })
  return nachher
}

export function reserviere(tx: Tx, passId: string, bookingId: string, actor: string) {
  return bucheEintrag(tx, {
    passId,
    bookingId,
    actor,
    type: 'RESERVIERUNG',
    units: 0,
    reserved: 1,
    key: `${bookingId}:reservierung`,
  })
}

export function gibFrei(tx: Tx, passId: string, bookingId: string, actor: string) {
  return bucheEintrag(tx, {
    passId,
    bookingId,
    actor,
    type: 'FREIGABE',
    units: 0,
    reserved: -1,
    key: `${bookingId}:freigabe`,
  })
}

/**
 * Was eine Buchung je nach Anwesenheit auf der Karte bewirkt, als Summe. Der
 * Eintrag bei einem Wechsel ist die Differenz. Nicht erscheinen kostet keine
 * Einheit.
 */
const WIRKUNG: Record<Attendance, { units: number; reserved: number }> = {
  OFFEN: { units: 0, reserved: 1 },
  ANWESEND: { units: -1, reserved: 0 },
  NICHT_ERSCHIENEN: { units: 0, reserved: 0 },
}

export function wechselEintrag(von: Attendance, nach: Attendance) {
  const units = WIRKUNG[nach].units - WIRKUNG[von].units
  const reserved = WIRKUNG[nach].reserved - WIRKUNG[von].reserved
  const type: PassEntryType =
    units < 0 ? 'ENTWERTUNG' : units > 0 ? 'RUECKNAHME' : reserved > 0 ? 'RESERVIERUNG' : 'FREIGABE'
  return { type, units, reserved }
}

/** Freie Einheiten abgelaufener Karten ausbuchen. Läuft im Cron. */
export async function lasseAblaufen(tx: Tx, passId: string, jetzt: Date): Promise<number> {
  await tx.$queryRaw`SELECT id FROM passes WHERE id = ${passId} FOR UPDATE`
  const karte = await tx.pass.findUnique({
    where: { id: passId },
    include: { _count: { select: { entries: true } } },
  })
  if (!karte || karte.validUntil > jetzt) return 0
  const { frei } = await kartenStand(tx, passId)
  if (frei <= 0) return 0
  await bucheEintrag(tx, {
    passId,
    type: 'ABLAUF',
    units: -frei,
    reserved: 0,
    key: `${passId}:ablauf:${karte._count.entries}`,
    actor: 'system',
  })
  return frei
}
