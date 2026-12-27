/**
 * Regelmäßige Aufgaben, angestoßen vom Cron unter /api/cron/buchung.
 *
 * Jede Aufgabe darf jederzeit ausfallen oder doppelt laufen. Was fällig ist,
 * steht in der Datenbank, nicht im Zeitpunkt des Aufrufs. Scheitert eine
 * Aufgabe, laufen die anderen trotzdem.
 */

import { gleicheAboAb } from './abo'
import { loescheStripeKunden } from './bezahlen'
import { db, transaktion } from './db'
import { BuchungsFehler } from './fehler'
import { erstatteFaellige } from './erstattungen'
import { kartenStaende, lasseAblaufen } from './karten'
import { erinnerungsMail, karteMail, trainerMail, trainerMeldung } from './mails'
import { ladeRegeln } from './regeln'
import { stripeBereit } from './schalter'
import { raeumeAlleFristen } from './stornieren'
import { gleicheTermineAb } from './termine'
import { loescheKonto } from './verwaltung'
import { stelleEin, versende } from './warteschlange'
import { berlinTag, berlinZuUtc } from './zeit'

const STUNDE = 3_600_000
const TAG = 24 * STUNDE

const mailTermin = (s: {
  id: string
  startsAt: Date
  course: { title: string; trainer: string }
  trainer: { name: string } | null
}) => ({ id: s.id, startsAt: s.startsAt, kurs: s.course.title, trainer: s.trainer?.name ?? s.course.trainer })

export async function erinnereTeilnehmende(jetzt: Date): Promise<number> {
  const { erinnerungStunden, zweiteErinnerungStunden } = await ladeRegeln(db)
  let anzahl = 0
  for (const [stufe, stunden] of [erinnerungStunden, zweiteErinnerungStunden].entries()) {
    if (stunden === 0) continue
    const buchungen = await db.booking.findMany({
      where: {
        status: 'BESTAETIGT',
        customer: { is: { reminders: true, anonymizedAt: null } },
        session: { status: 'GEPLANT', startsAt: { gt: jetzt, lte: new Date(jetzt.getTime() + stunden * STUNDE) } },
      },
      include: { customer: true, participant: true, session: { include: { course: true, trainer: true } } },
    })
    for (const b of buchungen) {
      // Wer erst innerhalb dieser Frist gebucht hat, hat gerade eine Bestätigung bekommen.
      if (!b.customer || b.createdAt.getTime() > b.session.startsAt.getTime() - stunden * STUNDE) continue
      await stelleEin(db, {
        key: `erinnerung:${stufe}:${b.id}:${b.session.startsAt.getTime()}`,
        kind: 'erinnerung',
        an: b.customer.email,
        bookingId: b.id,
        mail: erinnerungsMail({ ...b.customer, kind: b.participant?.firstName }, mailTermin(b.session)),
      })
      anzahl += 1
    }
  }
  return anzahl
}

export async function informiereTrainer(jetzt: Date): Promise<number> {
  const { trainerErinnerungStunden } = await ladeRegeln(db)
  const mitListe = {
    course: true,
    trainer: true,
    bookings: { where: { status: 'BESTAETIGT' as const }, include: { customer: true, participant: true } },
  }
  const kommende =
    trainerErinnerungStunden === 0
      ? []
      : await db.courseSession.findMany({
          where: {
            status: 'GEPLANT',
            trainer: { is: { active: true } },
            startsAt: { gt: jetzt, lte: new Date(jetzt.getTime() + trainerErinnerungStunden * STUNDE) },
          },
          include: mitListe,
        })
  for (const s of kommende) {
    await stelleEin(db, {
      key: `trainer:${s.id}:${s.startsAt.getTime()}`,
      kind: 'trainer',
      an: s.trainer!.email,
      sessionId: s.id,
      mail: trainerMail(
        s.trainer!.name,
        mailTermin(s),
        s.bookings.map((b) => b.participant?.firstName ?? b.customer?.name ?? b.guestName ?? 'Gast'),
        s.capacity
      ),
    })
  }

  const offen = await db.courseSession.findMany({
    where: {
      status: 'GEPLANT',
      trainer: { is: { active: true } },
      endsAt: { gt: new Date(jetzt.getTime() - 2 * TAG), lte: new Date(jetzt.getTime() - 2 * STUNDE) },
      bookings: { some: { status: 'BESTAETIGT', attendance: 'OFFEN' } },
    },
    include: mitListe,
  })
  for (const s of offen) {
    await stelleEin(db, {
      key: `trainer-offen:${s.id}`,
      kind: 'trainer-meldung',
      an: s.trainer!.email,
      mail: trainerMeldung(
        s.trainer!.name,
        mailTermin(s),
        'Für diesen Kurs fehlt noch die Anwesenheit. Erst damit werden Karten entwertet.'
      ),
    })
  }
  return kommende.length + offen.length
}

export async function pflegeKarten(jetzt: Date): Promise<number> {
  const abgelaufen = await db.pass.findMany({
    where: { validUntil: { lte: jetzt, gt: new Date(jetzt.getTime() - 30 * TAG) } },
    select: { id: true },
  })
  let einheiten = 0
  for (const { id } of abgelaufen) einheiten += await transaktion((tx) => lasseAblaufen(tx, id, jetzt))

  const bald = await db.pass.findMany({
    where: { validUntil: { gt: jetzt, lte: new Date(jetzt.getTime() + 14 * TAG) } },
    include: { customer: true },
  })
  const staende = await kartenStaende(db, bald.map((k) => k.id))
  for (const k of bald) {
    const frei = staende.get(k.id)?.frei ?? 0
    if (frei <= 0 || k.customer.anonymizedAt) continue
    await stelleEin(db, {
      key: `karte-ablauf:${k.id}`,
      kind: 'karte',
      an: k.customer.email,
      mail: karteMail(k.customer, { art: 'ABLAUF', name: k.name, frei, gueltigBis: k.validUntil }),
    })
  }
  return einheiten
}

/** Abos, deren Zeitraum laut unserem Stand vorbei ist: Da ging wohl eine Meldung verloren. */
export async function pruefeAbos(jetzt: Date): Promise<number> {
  if (!stripeBereit()) return 0
  const alte = await db.membership.findMany({
    where: {
      stripeSubscriptionId: { not: null },
      status: { not: 'BEENDET' },
      paidUntil: { lt: new Date(jetzt.getTime() - 6 * STUNDE) },
    },
    take: 20,
    orderBy: { updatedAt: 'asc' },
  })
  for (const a of alte) await gleicheAboAb(a.stripeSubscriptionId!)
  return alte.length
}

/** Drei volle Jahre ab dem Ende des Jahres: Alles vor diesem Augenblick darf weg. */
export function dreiJahresGrenze(jetzt: Date): Date {
  return berlinZuUtc(`${Number(berlinTag(jetzt).slice(0, 4)) - 3}-01-01`, '00:00')
}

/** Konten, in denen seit drei Jahren nichts gebucht, gekauft oder geändert wurde. */
export async function loescheAlteKonten(jetzt: Date): Promise<number> {
  const vor = dreiJahresGrenze(jetzt)
  const seitdem = { updatedAt: { gte: vor } }
  const alte = await db.customer.findMany({
    where: {
      anonymizedAt: null,
      updatedAt: { lt: vor },
      bookings: { none: { OR: [seitdem, { session: { startsAt: { gte: vor } } }] } },
      purchases: { none: seitdem },
      memberships: { none: { OR: [seitdem, { status: { not: 'BEENDET' } }] } },
      passes: { none: { validUntil: { gt: jetzt } } },
      waitlist: { none: { createdAt: { gte: vor } } },
    },
    select: { id: true },
    take: 20,
  })
  let anzahl = 0
  for (const { id } of alte) {
    try {
      await loescheKonto(id, 'system')
      anzahl += 1
    } catch (e) {
      if (!(e instanceof BuchungsFehler)) throw e
    }
  }
  return anzahl
}

/** Was nicht mehr gebraucht wird, verschwindet. */
export async function raeumeAuf(jetzt: Date): Promise<number> {
  const vor = (tage: number) => new Date(jetzt.getTime() - tage * TAG)
  const versuche = await db.loginAttempt.deleteMany({ where: { createdAt: { lt: vor(1) } } })
  const post = await db.mailJob.deleteMany({ where: { status: { not: 'OFFEN' }, createdAt: { lt: vor(90) } } })
  const ereignisse = await db.stripeEvent.deleteMany({
    where: { processedAt: { not: null }, receivedAt: { lt: vor(90) } },
  })
  const erklaerungen = await db.contractRequest.deleteMany({ where: { createdAt: { lt: dreiJahresGrenze(jetzt) } } })
  return versuche.count + post.count + ereignisse.count + erklaerungen.count
}

export async function erledigeAlles(jetzt = new Date()): Promise<{ ok: boolean; bericht: Record<string, unknown> }> {
  const aufgaben: [string, () => Promise<unknown>][] = [
    ['termine', () => gleicheTermineAb(jetzt)],
    ['warteliste', () => raeumeAlleFristen(jetzt)],
    ['erstattungen', () => erstatteFaellige()],
    ['abos', () => pruefeAbos(jetzt)],
    ['karten', () => pflegeKarten(jetzt)],
    ['erinnerungen', () => erinnereTeilnehmende(jetzt)],
    ['trainer', () => informiereTrainer(jetzt)],
    ['mails', () => versende({ jetzt })],
    ['aufgeraeumt', () => raeumeAuf(jetzt)],
    ['alteKonten', () => loescheAlteKonten(jetzt)],
    ['stripeKunden', () => loescheStripeKunden()],
  ]
  const bericht: Record<string, unknown> = {}
  let ok = true
  for (const [name, aufgabe] of aufgaben) {
    try {
      bericht[name] = await aufgabe()
    } catch (e) {
      ok = false
      bericht[name] = 'fehlgeschlagen'
      console.error(`[buchung] Aufgabe ${name} fehlgeschlagen:`, e instanceof Error ? e.message : e)
    }
  }
  return { ok, bericht }
}
