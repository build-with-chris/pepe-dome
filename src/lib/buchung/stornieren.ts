/**
 * Stornieren, Termine absagen und verlegen.
 *
 * Geld geht hier nicht zurück. Eine fällige Erstattung ergibt sich aus den
 * Daten: Buchung nicht mehr aktiv, `lateCancel` falsch, Kauf bezahlt. Die
 * Erstattung selbst macht erstattungen.ts nach der Transaktion, und der Cron
 * holt sie nach, falls Stripe gerade nicht antwortet.
 *
 * Fällt ein Termin aus, gibt es für online Bezahltes zuerst eine Gutschrift
 * über eine Einheit. Das Geld geht zurück, sobald die Person das möchte.
 */

import type { Booking } from '@prisma/client'
import { kostenlosBis } from './buchen'
import { db, transaktion, type Tx } from './db'
import { BuchungsFehler } from './fehler'
import { stelleKarteAus } from './kaeufe'
import { gibFrei, gueltigBis } from './karten'
import { aenderungsMail, baueMail, stornoMail, teamMeldung, trainerMeldung, type StornoGrund } from './mails'
import { sperreTermin, type TerminMitKurs } from './plaetze'
import { protokolliere } from './protokoll'
import { ladeRegeln, type Regeln } from './regeln'
import { teamAdresse } from './schalter'
import { mailTermin, raeumeFristen, vergibPlaetze } from './warteliste'
import { stelleEin } from './warteschlange'
import { datumText, terminText } from './zeit'

function folgeText(b: Booking, zuSpaet: boolean, en: boolean): string | null {
  if (b.tariff === 'KARTE') {
    return en ? 'The credit on your pass is free again.' : 'Die Einheit auf deiner Karte ist wieder frei.'
  }
  if (b.tariff === 'ONLINE' && b.paymentStatus === 'BEZAHLT') {
    if (zuSpaet) {
      return en
        ? 'The free cancellation period had passed, so there is no refund.'
        : 'Die Frist für eine kostenlose Stornierung war vorbei, deshalb gibt es keine Erstattung.'
    }
    return en ? 'We will refund your payment.' : 'Wir erstatten dir deine Zahlung.'
  }
  return null
}

/** Was nach einer Absage durch uns gilt: Ersatztermin oder Gutschrift, auf Wunsch Geld. */
function absageText(b: Booking, gutschriftBis: Date | null, en: boolean): string | null {
  const geld = en
    ? 'If you would rather have your money back, just reply to this email.'
    : 'Möchtest du lieber dein Geld zurück, antworte einfach auf diese Mail.'
  if (gutschriftBis) {
    return en
      ? `We have credited you with one class. You can use it to book another class until ${datumText(gutschriftBis, 'en')}. If you would rather have your money back, choose “Get a refund” next to the credit in your account, or reply to this email.`
      : `Wir haben dir dafür einen Kurs gutgeschrieben. Damit kannst du bis ${datumText(gutschriftBis)} einen anderen Termin buchen. Möchtest du lieber dein Geld zurück, wähle im Konto bei der Gutschrift „Geld zurück“ oder antworte auf diese Mail.`
  }
  if (b.tariff === 'KARTE') {
    return `${en ? 'The credit on your pass is free again, so you can book another class.' : 'Die Einheit auf deiner Karte ist wieder frei, du kannst einen anderen Termin buchen.'} ${geld}`
  }
  if (b.tariff === 'ABO') {
    return `${en ? 'The booking does not count towards your membership, so you can book another class.' : 'Die Buchung zählt in deinem Abo nicht mit, du kannst einen anderen Termin buchen.'} ${geld}`
  }
  return null
}

/** Eine Einheit für einen online bezahlten Kurs, der ausfällt. Hängt am Kauf, damit es sie nur einmal gibt. */
async function schreibeGut(tx: Tx, termin: TerminMitKurs, b: Booking, actor: string, jetzt: Date): Promise<Date | null> {
  if (b.tariff !== 'ONLINE' || b.paymentStatus !== 'BEZAHLT' || !b.purchaseId || !b.customerId) return null
  const validUntil = gueltigBis(jetzt, null)
  await stelleKarteAus(tx, {
    customerId: b.customerId,
    product: { id: null, name: `Gutschrift ${termin.course.title}`, area: termin.course.offer?.area ?? null },
    units: 1,
    validUntil,
    purchaseId: b.purchaseId,
    actor,
    reason: 'Kurs ausgefallen',
  })
  return validUntil
}

/** Eine Buchung lösen. Termin ist gesperrt. */
async function loese(
  tx: Tx,
  termin: TerminMitKurs,
  bookingId: string,
  o: { grund: StornoGrund; actor: string; zuSpaet: boolean; hinweis?: string | null; regeln: Regeln; jetzt: Date }
): Promise<Booking> {
  await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`
  const b = await tx.booking.findUnique({
    where: { id: bookingId },
    include: { customer: true, participant: true },
  })
  if (!b) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (b.status !== 'BESTAETIGT' && b.status !== 'RESERVIERT') throw new BuchungsFehler('NICHT_MOEGLICH')
  if (b.attendance !== 'OFFEN') {
    throw new BuchungsFehler('NICHT_MOEGLICH', 'Die Anwesenheit ist schon eingetragen.')
  }
  if (b.passId) await gibFrei(tx, b.passId, b.id, o.actor)
  const neu = await tx.booking.update({
    where: { id: b.id },
    data: {
      status: 'STORNIERT',
      heldUntil: null,
      cancelledAt: o.jetzt,
      cancelledBy: o.actor,
      // Eine unbezahlte Reservierung ist nie zu spät: Käme noch Geld, ginge es zurück.
      lateCancel: o.zuSpaet && b.status === 'BESTAETIGT',
      // Vor Ort wird nichts mehr kassiert, online bleibt der Kauf maßgeblich.
      paymentStatus: b.tariff === 'VOR_ORT' && b.paymentStatus === 'OFFEN' ? 'NICHT_NOETIG' : b.paymentStatus,
    },
  })
  const absage = o.grund === 'ABSAGE'
  const gutschriftBis = absage ? await schreibeGut(tx, termin, b, o.actor, o.jetzt) : null
  if (b.customer && b.status === 'BESTAETIGT') {
    const en = b.customer.locale === 'en'
    await stelleEin(tx, {
      key: `storno:${b.id}`,
      kind: 'storno',
      an: b.customer.email,
      bookingId: b.id,
      mail: stornoMail({ ...b.customer, kind: b.participant?.firstName }, mailTermin(termin), {
        grund: o.grund,
        folge: absage ? absageText(b, gutschriftBis, en) : folgeText(b, o.zuSpaet, en),
        hinweis: o.hinweis,
      }),
    })
  }
  if (o.grund === 'KUNDE' && o.regeln.trainerEinzelmeldungen && termin.trainer?.active) {
    await stelleEin(tx, {
      key: `trainer-storno:${b.id}`,
      kind: 'trainer-meldung',
      an: termin.trainer.email,
      mail: trainerMeldung(
        termin.trainer.name,
        mailTermin(termin),
        `${b.participant?.firstName ?? b.customer?.name ?? 'Jemand'} hat abgesagt.`
      ),
    })
  }
  if (o.grund !== 'KUNDE') {
    await protokolliere(tx, {
      actor: o.actor,
      action: 'buchung.storniert',
      entity: 'booking',
      entityId: b.id,
      details: { grund: o.grund, erstatten: !o.zuSpaet },
    })
  }
  return neu
}

export function storniere(o: {
  bookingId: string
  actor: string
  grund: Exclude<StornoGrund, 'ABSAGE'>
  /** Pflicht, wenn eine Kundin oder ein Kunde selbst storniert. */
  customerId?: string
  /** Nur Team: Soll eine Onlinezahlung zurückgehen? */
  erstatten?: boolean
  jetzt?: Date
}): Promise<Booking> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    if (o.grund === 'KUNDE' && !o.customerId) throw new BuchungsFehler('KEINE_BERECHTIGUNG')
    const b = await tx.booking.findFirst({ where: { id: o.bookingId, customerId: o.customerId } })
    if (!b) throw new BuchungsFehler('NICHT_GEFUNDEN')
    const regeln = await ladeRegeln(tx)
    const termin = await sperreTermin(tx, b.sessionId)
    const kunde = o.grund === 'KUNDE'
    if (kunde && termin.startsAt <= jetzt) throw new BuchungsFehler('SCHON_BEGONNEN')
    const zuSpaet = kunde ? jetzt > kostenlosBis(termin, regeln) : o.erstatten === false
    const neu = await loese(tx, termin, b.id, { ...o, zuSpaet, regeln, jetzt })
    await vergibPlaetze(tx, termin, regeln, jetzt)
    return neu
  })
}

/** Termin fällt aus: alle Buchungen lösen, alle benachrichtigen. */
export function sageAb(o: {
  sessionId: string
  actor: string
  hinweis?: string | null
  /** Name, wenn eine Trainerin oder ein Trainer absagt. Dann erfährt es auch das Team. */
  vonTrainer?: string
  jetzt?: Date
}): Promise<{ geloest: number }> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    const regeln = await ladeRegeln(tx)
    const termin = await sperreTermin(tx, o.sessionId)
    if (termin.status !== 'GEPLANT') throw new BuchungsFehler('ABGESAGT')
    const aktive = await tx.booking.findMany({
      where: { sessionId: termin.id, status: { in: ['BESTAETIGT', 'RESERVIERT'] } },
    })
    if (aktive.some((b) => b.attendance !== 'OFFEN')) {
      throw new BuchungsFehler('NICHT_MOEGLICH', 'Für diesen Termin ist schon Anwesenheit eingetragen.')
    }
    await tx.courseSession.update({
      where: { id: termin.id },
      data: { status: 'ABGESAGT', note: o.hinweis || termin.note, manual: true },
    })
    for (const b of aktive) {
      await loese(tx, termin, b.id, {
        grund: 'ABSAGE',
        actor: o.actor,
        zuSpaet: false,
        hinweis: o.hinweis,
        regeln,
        jetzt,
      })
    }
    const wartende = await tx.waitlistEntry.findMany({
      where: { sessionId: termin.id, status: { in: ['WARTET', 'ANGEBOTEN'] } },
      include: { customer: true, participant: true },
    })
    for (const w of wartende) {
      await stelleEin(tx, {
        key: `absage-warteliste:${w.id}`,
        kind: 'storno',
        an: w.customer.email,
        mail: stornoMail({ ...w.customer, kind: w.participant?.firstName }, mailTermin(termin), {
          grund: 'ABSAGE',
          folge: null,
          hinweis: o.hinweis,
        }),
      })
    }
    await tx.waitlistEntry.updateMany({
      where: { id: { in: wartende.map((w) => w.id) } },
      data: { status: 'ZURUECKGEZOGEN', offerUntil: null },
    })
    if (termin.trainer?.active) {
      await stelleEin(tx, {
        key: `trainer-absage:${termin.id}`,
        kind: 'trainer-meldung',
        an: termin.trainer.email,
        mail: trainerMeldung(termin.trainer.name, mailTermin(termin), 'Dieser Termin ist abgesagt.'),
      })
    }
    if (o.vonTrainer) {
      await stelleEin(tx, {
        key: `team-absage:${termin.id}`,
        kind: 'team-meldung',
        an: teamAdresse(),
        mail: teamMeldung(mailTermin(termin), `${o.vonTrainer} hat diesen Termin abgesagt.`, [
          ['Gelöste Buchungen', String(aktive.length)],
          ...(o.hinweis ? ([['Hinweis', o.hinweis]] as [string, string][]) : []),
        ]),
      })
    }
    await protokolliere(tx, {
      actor: o.actor,
      action: 'termin.abgesagt',
      entity: 'session',
      entityId: termin.id,
      details: { buchungen: aktive.length },
    })
    return { geloest: aktive.length }
  })
}

export interface TerminAenderung {
  startsAt?: Date
  endsAt?: Date
  capacity?: number
  trainerId?: string | null
  note?: string | null
}

/** Einzelnen Termin ändern. Wer gebucht hat, erfährt von neuer Zeit und Vertretung. */
export function aendereTermin(o: {
  sessionId: string
  aenderung: TerminAenderung
  actor: string
  /** Name, wenn eine Trainerin oder ein Trainer ändert. Dann erfährt es auch das Team. */
  vonTrainer?: string
  jetzt?: Date
}): Promise<void> {
  const jetzt = o.jetzt ?? new Date()
  return transaktion(async (tx) => {
    const regeln = await ladeRegeln(tx)
    const alt = await sperreTermin(tx, o.sessionId)
    if (alt.status !== 'GEPLANT') throw new BuchungsFehler('ABGESAGT')
    if (alt.startsAt <= jetzt && (o.aenderung.startsAt || o.aenderung.endsAt)) {
      throw new BuchungsFehler('SCHON_BEGONNEN')
    }
    const start = o.aenderung.startsAt ?? alt.startsAt
    const ende = o.aenderung.endsAt ?? alt.endsAt
    if (ende <= start || (o.aenderung.startsAt && start <= jetzt)) throw new BuchungsFehler('EINGABE')
    await tx.courseSession.update({ where: { id: alt.id }, data: { ...o.aenderung, manual: true } })
    const neu = await sperreTermin(tx, alt.id)

    const verlegt = neu.startsAt.getTime() !== alt.startsAt.getTime()
    const vertretung = neu.trainerId !== alt.trainerId && neu.trainerId !== null
    if (neu.startsAt > jetzt && (verlegt || vertretung)) {
      const buchungen = await tx.booking.findMany({
        where: { sessionId: neu.id, status: 'BESTAETIGT', customerId: { not: null } },
        include: { customer: true, participant: true },
      })
      for (const b of buchungen) {
        if (!b.customer) continue
        await stelleEin(tx, {
          key: `aenderung:${b.id}:${neu.startsAt.getTime()}:${neu.trainerId}`,
          kind: 'aenderung',
          an: b.customer.email,
          bookingId: b.id,
          mail: aenderungsMail(
            { ...b.customer, kind: b.participant?.firstName },
            mailTermin(neu),
            verlegt ? alt.startsAt : null
          ),
        })
      }
      for (const t of [alt.trainer, neu.trainer]) {
        if (!t?.active || (t.id === alt.trainerId && !verlegt && !vertretung)) continue
        const bleibt = t.id === neu.trainerId
        await stelleEin(tx, {
          key: `trainer-aenderung:${neu.id}:${t.id}:${neu.startsAt.getTime()}:${neu.trainerId}`,
          kind: 'trainer-meldung',
          an: t.email,
          mail: bleibt
            ? trainerMeldung(
                t.name,
                mailTermin(neu),
                verlegt ? `Dieser Termin wurde verlegt. Geplant war ${terminText(alt.startsAt)}.` : 'Du leitest diesen Termin.'
              )
            : baueMail(`${neu.course.title}, ${terminText(alt.startsAt)}`, neu.course.title, [
                `Hallo ${t.name},`,
                'diesen Termin übernimmt jemand anderes. Du musst nichts weiter tun.',
              ]),
        })
      }
    }
    if (o.vonTrainer) {
      await stelleEin(tx, {
        key: `team-aenderung:${neu.id}:${jetzt.getTime()}`,
        kind: 'team-meldung',
        an: teamAdresse(),
        mail: teamMeldung(mailTermin(neu), `${o.vonTrainer} hat diesen Termin geändert.`, [
          ...(verlegt ? ([['Vorher', terminText(alt.startsAt)]] as [string, string][]) : []),
          ['Ende', terminText(neu.endsAt)],
          ['Trainer:in', neu.trainer?.name ?? 'Niemand eingetragen'],
          ...(neu.note ? ([['Hinweis', neu.note]] as [string, string][]) : []),
        ]),
      })
    }
    await protokolliere(tx, {
      actor: o.actor,
      action: 'termin.geaendert',
      entity: 'session',
      entityId: neu.id,
      details: { felder: Object.keys(o.aenderung), von: alt.startsAt.toISOString(), nach: neu.startsAt.toISOString() },
    })
    // Mehr Plätze heißt: Die Warteliste rückt nach.
    await vergibPlaetze(tx, neu, regeln, jetzt)
  })
}

/** Fristen aller kommenden Termine prüfen. Läuft im Cron. */
export async function raeumeAlleFristen(jetzt = new Date()): Promise<number> {
  const termine = await db.courseSession.findMany({
    where: {
      status: 'GEPLANT',
      OR: [
        { bookings: { some: { status: 'RESERVIERT', heldUntil: { lte: jetzt } } } },
        { waitlist: { some: { status: 'ANGEBOTEN', offerUntil: { lte: jetzt } } } },
        { startsAt: { gt: jetzt }, waitlist: { some: { status: 'WARTET' } } },
      ],
    },
    select: { id: true },
  })
  let angeboten = 0
  for (const { id } of termine) {
    angeboten += await transaktion(async (tx) => {
      const termin = await sperreTermin(tx, id)
      await raeumeFristen(tx, id, jetzt)
      return vergibPlaetze(tx, termin, await ladeRegeln(tx), jetzt)
    })
  }
  return angeboten
}
