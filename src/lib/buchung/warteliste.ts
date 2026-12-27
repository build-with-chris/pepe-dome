/**
 * Warteliste. Wird ein Platz frei, bekommt ihn die erste Person angeboten und
 * er bleibt für sie reserviert, bis die Frist abläuft. Gebucht wird nie von
 * selbst, weil dabei eine Zahlung oder eine Karteneinheit im Spiel sein kann.
 */

import type { WaitlistEntry } from '@prisma/client'
import { istDoppelt, transaktion, type Tx } from './db'
import { BuchungsFehler } from './fehler'
import { angebotsMail, wartelistenMail } from './mails'
import { freiePlaetze, sperreTermin, type TerminMitKurs } from './plaetze'
import { ladeRegeln, type Regeln } from './regeln'
import { pruefePerson } from './person'
import { stelleEin } from './warteschlange'

/** So kurz vor Beginn wird nichts mehr angeboten. */
const VORLAUF_MS = 30 * 60_000

export const mailTermin = (t: TerminMitKurs) => ({
  id: t.id,
  startsAt: t.startsAt,
  kurs: t.course.title,
  trainer: t.trainer?.name ?? t.course.trainer,
})

/** Abgelaufene Reservierungen und Angebote schließen. Termin ist gesperrt. */
export async function raeumeFristen(tx: Tx, sessionId: string, jetzt: Date): Promise<void> {
  await tx.booking.updateMany({
    where: { sessionId, status: 'RESERVIERT', heldUntil: { lte: jetzt } },
    data: { status: 'ABGELAUFEN' },
  })
  await tx.waitlistEntry.updateMany({
    where: { sessionId, status: 'ANGEBOTEN', offerUntil: { lte: jetzt } },
    data: { status: 'ABGELAUFEN' },
  })
}

/** Freie Plätze der Reihe nach anbieten. Termin ist gesperrt. */
export async function vergibPlaetze(
  tx: Tx,
  termin: TerminMitKurs,
  regeln: Regeln,
  jetzt: Date
): Promise<number> {
  await raeumeFristen(tx, termin.id, jetzt)
  if (termin.status !== 'GEPLANT' || termin.startsAt.getTime() - jetzt.getTime() < VORLAUF_MS) return 0
  const frei = await freiePlaetze(tx, termin, jetzt)
  if (frei <= 0) return 0
  const naechste = await tx.waitlistEntry.findMany({
    where: { sessionId: termin.id, status: 'WARTET' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: frei,
    include: { customer: true, participant: true },
  })
  const offerUntil = new Date(
    Math.min(jetzt.getTime() + regeln.angebotMinuten * 60_000, termin.startsAt.getTime())
  )
  for (const eintrag of naechste) {
    await tx.waitlistEntry.update({
      where: { id: eintrag.id },
      data: { status: 'ANGEBOTEN', offerUntil },
    })
    await stelleEin(tx, {
      key: `angebot:${eintrag.id}`,
      kind: 'angebot',
      an: eintrag.customer.email,
      sessionId: termin.id,
      mail: angebotsMail(
        { ...eintrag.customer, kind: eintrag.participant?.firstName },
        mailTermin(termin),
        offerUntil
      ),
    })
  }
  return naechste.length
}

export function aufWarteliste(o: {
  sessionId: string
  customerId: string
  participantId: string | null
  jetzt?: Date
}): Promise<WaitlistEntry> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    const termin = await sperreTermin(tx, o.sessionId)
    if (!termin.course.offer?.bookable) throw new BuchungsFehler('NICHT_GEFUNDEN')
    if (termin.status !== 'GEPLANT') throw new BuchungsFehler('ABGESAGT')
    if (termin.startsAt <= jetzt) throw new BuchungsFehler('FRIST_VORBEI')
    const { customer, participant } = await pruefePerson(tx, termin, o.customerId, o.participantId)

    await raeumeFristen(tx, termin.id, jetzt)
    const wartende = await tx.waitlistEntry.count({ where: { sessionId: termin.id, status: 'WARTET' } })
    if (wartende === 0 && (await freiePlaetze(tx, termin, jetzt)) > 0) {
      throw new BuchungsFehler('NICHT_MOEGLICH', 'Es gibt noch freie Plätze, du kannst direkt buchen.')
    }
    const gebucht = await tx.booking.count({
      where: {
        sessionId: termin.id,
        customerId: customer.id,
        participantId: participant?.id ?? null,
        status: { in: ['RESERVIERT', 'BESTAETIGT'] },
      },
    })
    if (gebucht > 0) throw new BuchungsFehler('SCHON_GEBUCHT')

    const eintrag = await tx.waitlistEntry.create({
      data: { sessionId: termin.id, customerId: customer.id, participantId: participant?.id ?? null },
    })
    await stelleEin(tx, {
      key: `warteliste:${eintrag.id}`,
      kind: 'warteliste',
      an: customer.email,
      mail: wartelistenMail({ ...customer, kind: participant?.firstName }, mailTermin(termin)),
    })
    return eintrag
  }).catch((e) => {
    if (istDoppelt(e)) throw new BuchungsFehler('SCHON_GEBUCHT', 'Du stehst schon auf der Warteliste.')
    throw e
  })
}

/** `customerId` fehlt, wenn das Team jemanden von der Liste nimmt. */
export async function vonWarteliste(o: { id: string; customerId?: string; jetzt?: Date }): Promise<void> {
  const jetzt = o.jetzt ?? new Date()
  await transaktion(async (tx) => {
    const eintrag = await tx.waitlistEntry.findFirst({ where: { id: o.id, customerId: o.customerId } })
    if (!eintrag) throw new BuchungsFehler('NICHT_GEFUNDEN')
    const termin = await sperreTermin(tx, eintrag.sessionId)
    const { count } = await tx.waitlistEntry.updateMany({
      where: { id: eintrag.id, status: { in: ['WARTET', 'ANGEBOTEN'] } },
      data: { status: 'ZURUECKGEZOGEN', offerUntil: null },
    })
    if (count > 0) await vergibPlaetze(tx, termin, await ladeRegeln(tx), jetzt)
  })
}
