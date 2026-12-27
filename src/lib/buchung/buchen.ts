/**
 * Einen Platz buchen. Alles in einer Transaktion hinter der Sperre auf dem
 * Termin: Fristen, Doppelbuchung, freie Plätze, Tarif, Buchung, Karte, Mail.
 */

import type { Booking, BookingSource, Purchase } from '@prisma/client'
import { istDoppelt, transaktion, type Tx } from './db'
import { BuchungsFehler } from './fehler'
import { reserviere } from './karten'
import { bestaetigungsMail, trainerMeldung } from './mails'
import { pruefePerson } from './person'
import { freiePlaetze, sperreTermin, type TerminMitKurs } from './plaetze'
import { protokolliere } from './protokoll'
import { ladeRegeln, type Regeln } from './regeln'
import { ladeTarife, type Tarif, type TarifArt } from './tarife'
import { mailTermin, vergibPlaetze } from './warteliste'
import { stelleEin } from './warteschlange'
import { berlinTag, terminText } from './zeit'
import { euro } from '@/lib/gutscheine/pakete'

/** So lange hält eine laufende Zahlung den Platz. Stripe verlangt mindestens 30 Minuten. */
export const HALTEN_MINUTEN = 35

export function kostenlosBis(termin: { startsAt: Date; plannedStart: Date }, regeln: Regeln): Date {
  // Wurde der Termin verlegt, darf man bis zum Beginn kostenlos absagen.
  if (termin.startsAt.getTime() !== termin.plannedStart.getTime()) return termin.startsAt
  return new Date(termin.startsAt.getTime() - regeln.stornoStunden * 3_600_000)
}

function pruefeTermin(termin: TerminMitKurs, regeln: Regeln, jetzt: Date, team: boolean): void {
  if (!termin.course.offer) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (termin.status !== 'GEPLANT') throw new BuchungsFehler('ABGESAGT')
  if (team) {
    // Das Team trägt Leute auch noch nach, wenn der Kurs schon läuft.
    if (berlinTag(termin.startsAt) < berlinTag(jetzt)) throw new BuchungsFehler('FRIST_VORBEI')
    return
  }
  if (!termin.course.offer.bookable) throw new BuchungsFehler('NICHT_GEFUNDEN')
  const schluss = termin.startsAt.getTime() - regeln.buchungsschlussMinuten * 60_000
  if (jetzt.getTime() >= schluss) throw new BuchungsFehler('FRIST_VORBEI')
}

function bezahlText(tarif: Tarif, locale: string): string {
  const en = locale === 'en'
  switch (tarif.art) {
    case 'ABO':
      return en ? `Membership (${tarif.name})` : `Abo (${tarif.name})`
    case 'KARTE':
      return en ? `Pass (${tarif.name})` : `Karte (${tarif.name})`
    case 'ONLINE':
      return en ? `Paid online, ${euro(tarif.priceCent, 'en')}` : `Online bezahlt, ${euro(tarif.priceCent)}`
    case 'VOR_ORT':
      if (tarif.priceCent === 0) return en ? 'Free' : 'Kostenlos'
      return en ? `Pay on site, ${euro(tarif.priceCent, 'en')}` : `Vor Ort, ${euro(tarif.priceCent)}`
  }
}

/** Bestätigung an die Person, auf Wunsch Meldung an die Trainer. */
export async function meldeBuchung(
  tx: Tx,
  o: { booking: Booking; termin: TerminMitKurs; tarif: Tarif; regeln: Regeln; jetzt: Date }
): Promise<void> {
  const { booking, termin, tarif, regeln, jetzt } = o
  const customer = booking.customerId
    ? await tx.customer.findUnique({ where: { id: booking.customerId } })
    : null
  const kind = booking.participantId
    ? (await tx.participant.findUnique({ where: { id: booking.participantId } }))?.firstName
    : null
  if (customer && termin.startsAt > jetzt) {
    const bis = kostenlosBis(termin, regeln)
    await stelleEin(tx, {
      key: `bestaetigung:${booking.id}`,
      kind: 'bestaetigung',
      an: customer.email,
      bookingId: booking.id,
      mail: bestaetigungsMail({ ...customer, kind }, mailTermin(termin), {
        bezahlung: bezahlText(tarif, customer.locale),
        stornoBis: bis > jetzt ? bis : null,
        stornoStunden:
          (tarif.art === 'ONLINE' || tarif.art === 'VOR_ORT') && tarif.priceCent > 0 ? regeln.stornoStunden : undefined,
      }),
    })
  }
  if (regeln.trainerEinzelmeldungen && termin.trainer?.active) {
    const wer = kind ?? customer?.name ?? booking.guestName ?? 'Jemand'
    await stelleEin(tx, {
      key: `trainer-neu:${booking.id}`,
      kind: 'trainer-meldung',
      an: termin.trainer.email,
      mail: trainerMeldung(termin.trainer.name, mailTermin(termin), `${wer} hat gebucht.`),
    })
  }
}

export interface Buchungswunsch {
  sessionId: string
  customerId: string
  participantId: string | null
  tarif: { art: TarifArt; id: string }
  actor: string
  /** Steht Stripe bereit? Kommt vom Aufrufer, damit Tests es steuern können. */
  stripe: boolean
  team?: boolean
  /** Nur das Team: auch dann eintragen, wenn der Kurs voll ist. */
  ueberbuchen?: boolean
  jetzt?: Date
}

export interface Buchungsergebnis {
  booking: Booking
  /** Gesetzt, wenn jetzt online bezahlt werden muss. */
  purchase: Purchase | null
  /** Eine ältere, abgebrochene Bezahlseite für denselben Platz. */
  alteSitzung: string | null
}

export function buche(w: Buchungswunsch): Promise<Buchungsergebnis> {
  const jetzt = w.jetzt ?? new Date()
  const team = w.team ?? false
  return transaktion(async (tx) => {
    const regeln = await ladeRegeln(tx)
    const termin = await sperreTermin(tx, w.sessionId)
    pruefeTermin(termin, regeln, jetzt, team)
    const { customer, participant } = await pruefePerson(tx, termin, w.customerId, w.participantId)
    const person = { customerId: customer.id, participantId: participant?.id ?? null }

    // Wer die Bezahlseite verlassen hat und neu anfängt, gibt den alten
    // Versuch auf. Kommt dafür doch noch Geld, wird es erstattet.
    const alt = await tx.booking.findFirst({
      where: { sessionId: termin.id, ...person, status: { in: ['RESERVIERT', 'BESTAETIGT'] } },
      include: { purchase: true },
    })
    if (alt?.status === 'BESTAETIGT') throw new BuchungsFehler('SCHON_GEBUCHT')
    if (alt) await tx.booking.update({ where: { id: alt.id }, data: { status: 'ABGELAUFEN' } })

    // Erst die Warteliste bedienen, sonst überholt sie, wer gerade hinsieht.
    await vergibPlaetze(tx, termin, regeln, jetzt)
    const angebot = await tx.waitlistEntry.findFirst({
      where: { sessionId: termin.id, ...person, status: { in: ['ANGEBOTEN', 'WARTET'] } },
    })
    const frei = (await freiePlaetze(tx, termin, jetzt)) + (angebot?.status === 'ANGEBOTEN' ? 1 : 0)
    if (frei <= 0 && !(team && w.ueberbuchen)) throw new BuchungsFehler('AUSGEBUCHT')

    const area = termin.course.offer!.area
    const tarife = await ladeTarife(tx, {
      termin: { id: termin.id, startsAt: termin.startsAt, area },
      ...person,
      regeln,
      stripe: w.stripe,
      jetzt,
      team,
    })
    const tarif = tarife.find((t) => t.art === w.tarif.art && t.id === w.tarif.id)
    if (!tarif) throw new BuchungsFehler('TARIF_UNGUELTIG')

    if (tarif.art === 'ABO') {
      // Zwei Buchungen zugleich dürfen das Monatslimit nicht überziehen.
      await tx.$queryRaw`SELECT id FROM memberships WHERE id = ${tarif.id} FOR UPDATE`
      const nochmal = await ladeTarife(tx, {
        termin: { id: termin.id, startsAt: termin.startsAt, area },
        ...person,
        regeln,
        stripe: w.stripe,
        jetzt,
        team,
      })
      if (!nochmal.some((t) => t.art === 'ABO' && t.id === tarif.id)) {
        throw new BuchungsFehler('TARIF_UNGUELTIG')
      }
    }

    const online = tarif.art === 'ONLINE'
    const kostenlos = tarif.art === 'VOR_ORT' && tarif.priceCent === 0
    const purchase = online
      ? await tx.purchase.create({
          data: {
            customerId: customer.id,
            productId: tarif.id,
            productName: `${tarif.name}: ${termin.course.title}, ${terminText(termin.startsAt)}`,
            amountCent: tarif.priceCent,
            method: 'STRIPE',
            termsAcceptedAt: jetzt,
          },
        })
      : null

    const booking = await tx.booking.create({
      data: {
        sessionId: termin.id,
        ...person,
        source: team ? 'TEAM' : 'WEBSITE',
        status: online ? 'RESERVIERT' : 'BESTAETIGT',
        heldUntil: online ? new Date(jetzt.getTime() + HALTEN_MINUTEN * 60_000) : null,
        tariff: kostenlos ? 'KOSTENLOS' : tarif.art,
        paymentStatus: online || (tarif.art === 'VOR_ORT' && !kostenlos) ? 'OFFEN' : 'NICHT_NOETIG',
        priceCent: online || tarif.art === 'VOR_ORT' ? tarif.priceCent : null,
        trial: tarif.schnupper ?? false,
        passId: tarif.art === 'KARTE' ? tarif.id : null,
        membershipId: tarif.art === 'ABO' ? tarif.id : null,
        purchaseId: purchase?.id,
        termsAcceptedAt: team ? null : jetzt,
        createdBy: w.actor,
      },
    })
    if (tarif.art === 'KARTE') await reserviere(tx, tarif.id, booking.id, w.actor)
    if (angebot) {
      await tx.waitlistEntry.update({
        where: { id: angebot.id },
        data: { status: 'ANGENOMMEN', offerUntil: null },
      })
    }
    if (!online) await meldeBuchung(tx, { booking, termin, tarif, regeln, jetzt })
    if (team) {
      await protokolliere(tx, {
        actor: w.actor,
        action: 'buchung.angelegt',
        entity: 'booking',
        entityId: booking.id,
        details: { tarif: booking.tariff, ueberbucht: frei <= 0 },
      })
    }
    return { booking, purchase, alteSitzung: alt?.purchase?.stripeSessionId ?? null }
  }).catch((e) => {
    if (istDoppelt(e)) throw new BuchungsFehler('SCHON_GEBUCHT')
    throw e
  })
}

/**
 * Gast ohne Konto: Urban Sports, Wellpass oder jemand, der spontan da ist. Bei
 * Partnern heißt das nur „steht auf der Liste“. Den Check-in, für den der
 * Partner zahlt, macht das Mitglied selbst in seiner App.
 */
export function trageGastEin(o: {
  sessionId: string
  name: string
  source: Extract<BookingSource, 'TEAM' | 'URBAN_SPORTS' | 'WELLPASS'>
  partnerRef?: string | null
  priceCent?: number
  ueberbuchen?: boolean
  actor: string
  jetzt?: Date
}): Promise<Booking> {
  const jetzt = o.jetzt ?? new Date()
  const partner = o.source !== 'TEAM'
  const preis = partner ? 0 : (o.priceCent ?? 0)
  return transaktion(async (tx) => {
    const regeln = await ladeRegeln(tx)
    const termin = await sperreTermin(tx, o.sessionId)
    pruefeTermin(termin, regeln, jetzt, true)
    await vergibPlaetze(tx, termin, regeln, jetzt)
    const frei = await freiePlaetze(tx, termin, jetzt)
    if (frei <= 0 && !o.ueberbuchen) throw new BuchungsFehler('AUSGEBUCHT')
    const booking = await tx.booking.create({
      data: {
        sessionId: termin.id,
        guestName: o.name,
        source: o.source,
        status: 'BESTAETIGT',
        tariff: partner ? 'PARTNER' : preis > 0 ? 'VOR_ORT' : 'KOSTENLOS',
        paymentStatus: preis > 0 ? 'OFFEN' : 'NICHT_NOETIG',
        priceCent: preis > 0 ? preis : null,
        partnerStatus: partner ? 'AUSSTEHEND' : null,
        partnerRef: partner ? o.partnerRef || null : null,
        createdBy: o.actor,
      },
    })
    await protokolliere(tx, {
      actor: o.actor,
      action: 'gast.eingetragen',
      entity: 'booking',
      entityId: booking.id,
      details: { quelle: o.source, ueberbucht: frei <= 0 },
    })
    return booking
  }).catch((e) => {
    if (istDoppelt(e)) throw new BuchungsFehler('SCHON_GEBUCHT', 'Diese Partnerbuchung ist schon eingetragen.')
    throw e
  })
}
