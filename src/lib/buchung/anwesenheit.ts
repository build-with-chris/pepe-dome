/**
 * Anwesenheit, Entwertung und Partner-Check-in in der Trainerliste.
 *
 * Zurück kommt nur der neue Zustand, nie die Buchungszeile: An ihr hängen
 * Kundendaten, die Trainer nicht sehen sollen.
 */

import type { Attendance, PartnerStatus } from '@prisma/client'
import { transaktion, type Tx } from './db'
import { BuchungsFehler } from './fehler'
import { bucheEintrag, kartenStand, wechselEintrag, type Stand } from './karten'
import { karteMail } from './mails'
import { protokolliere } from './protokoll'
import { stelleEin } from './warteschlange'
import { berlinTag } from './zeit'

async function sperreBuchung(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${id} FOR UPDATE`
  const b = await tx.booking.findUnique({ where: { id }, include: { session: true, customer: true, pass: true } })
  if (!b) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (b.status !== 'BESTAETIGT') throw new BuchungsFehler('NICHT_MOEGLICH')
  return b
}

/**
 * Trägt die Anwesenheit ein und entwertet dabei die Karte. Derselbe Stand noch
 * einmal gesendet ändert nichts, ein Doppeltipp kostet also keine Einheit.
 */
export function setzeAnwesenheit(o: {
  bookingId: string
  anwesenheit: Attendance
  actor: string
  jetzt?: Date
}): Promise<{ stand: Stand | null }> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    const b = await sperreBuchung(tx, o.bookingId)
    if (berlinTag(b.session.startsAt) > berlinTag(jetzt)) throw new BuchungsFehler('ZU_FRUEH')
    if (b.session.status !== 'GEPLANT') throw new BuchungsFehler('ABGESAGT')
    if (b.attendance === o.anwesenheit) {
      return { stand: b.passId ? await kartenStand(tx, b.passId) : null }
    }

    const seq = b.attendanceSeq + 1
    let stand: Stand | null = null
    if (b.pass) {
      stand = await bucheEintrag(tx, {
        ...wechselEintrag(b.attendance, o.anwesenheit),
        passId: b.pass.id,
        bookingId: b.id,
        actor: o.actor,
        key: `${b.id}:anwesenheit:${seq}`,
      })
      if (o.anwesenheit === 'ANWESEND' && stand.guthaben === 1 && b.customer) {
        await stelleEin(tx, {
          key: `karte-wenig:${b.pass.id}`,
          kind: 'karte',
          an: b.customer.email,
          mail: karteMail(b.customer, { art: 'WENIG', name: b.pass.name, frei: stand.frei, gueltigBis: b.pass.validUntil }),
        })
      }
    }
    await tx.booking.update({
      where: { id: b.id },
      data: { attendance: o.anwesenheit, attendanceSeq: seq, attendanceAt: jetzt, attendanceBy: o.actor },
    })
    if (b.attendance !== 'OFFEN') {
      await protokolliere(tx, {
        actor: o.actor,
        action: 'anwesenheit.korrigiert',
        entity: 'booking',
        entityId: b.id,
        details: { von: b.attendance, nach: o.anwesenheit },
      })
    }
    return { stand }
  })
}

/**
 * Was das Team beim Partnergast gesehen hat. „Vom Partner bestätigt“ kann hier
 * niemand setzen, das darf nur eine Meldung des Partners.
 */
export function setzePartnerStatus(o: {
  bookingId: string
  status: Exclude<PartnerStatus, 'VOM_PARTNER_BESTAETIGT'>
  actor: string
}): Promise<void> {
  return transaktion(async (tx) => {
    const b = await sperreBuchung(tx, o.bookingId)
    if (b.tariff !== 'PARTNER' || b.partnerStatus === 'VOM_PARTNER_BESTAETIGT') {
      throw new BuchungsFehler('NICHT_MOEGLICH')
    }
    await protokolliere(tx, {
      actor: o.actor,
      action: 'partner.status',
      entity: 'booking',
      entityId: b.id,
      details: { von: b.partnerStatus, nach: o.status },
    })
    await tx.booking.update({ where: { id: b.id }, data: { partnerStatus: o.status } })
  })
}

/** Zahlung vor Ort als erhalten vermerken oder den Vermerk zurücknehmen. */
export function setzeVorOrtBezahlt(o: { bookingId: string; bezahlt: boolean; actor: string }): Promise<void> {
  return transaktion(async (tx) => {
    const b = await sperreBuchung(tx, o.bookingId)
    if (b.tariff !== 'VOR_ORT') throw new BuchungsFehler('NICHT_MOEGLICH')
    const paymentStatus = o.bezahlt ? 'BEZAHLT' : 'OFFEN'
    if (b.paymentStatus === paymentStatus) return
    await protokolliere(tx, {
      actor: o.actor,
      action: o.bezahlt ? 'zahlung.vor_ort' : 'zahlung.vor_ort_zurueck',
      entity: 'booking',
      entityId: b.id,
      details: { betragCent: b.priceCent },
    })
    await tx.booking.update({ where: { id: b.id }, data: { paymentStatus } })
  })
}
