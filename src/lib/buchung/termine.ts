/**
 * Termine aus den Wochenzeiten der Kurse.
 *
 * Der Abgleich läuft im Cron und nach jeder Änderung an Kurs oder Angebot. Er
 * legt fehlende Termine an, zieht unberührte nach und räumt weg, was nicht
 * mehr im Wochenplan steht. Termine mit Buchungen löscht er nie, die muss das
 * Team absagen. Von Hand geänderte Termine lässt er in Ruhe.
 */

import type { CourseSession } from '@prisma/client'
import { db, type Db } from './db'
import { ladeRegeln } from './regeln'
import { berlinTag, berlinZuUtc, plusTage, wochentag } from './zeit'

interface Slot {
  weekday: number
  startTime: string
  endTime: string
}

export function planeTermine(slots: Slot[], abTag: string, tage: number) {
  const termine: { plannedStart: Date; endsAt: Date }[] = []
  for (let i = 0; i < tage; i += 1) {
    const tag = plusTage(abTag, i)
    for (const slot of slots) {
      if (slot.weekday !== wochentag(tag)) continue
      // Endet ein Kurs laut Plan vor seinem Beginn, geht er über Mitternacht.
      const endTag = slot.endTime <= slot.startTime ? plusTage(tag, 1) : tag
      termine.push({
        plannedStart: berlinZuUtc(tag, slot.startTime),
        endsAt: berlinZuUtc(endTag, slot.endTime),
      })
    }
  }
  return termine
}

export interface Abgleich {
  angelegt: number
  geaendert: number
  entfernt: number
}

export async function gleicheTermineAb(jetzt = new Date(), d: Db = db): Promise<Abgleich> {
  const { wochenVoraus } = await ladeRegeln(d)
  const heute = berlinTag(jetzt)
  const angebote = await d.courseOffer.findMany({
    include: { course: { include: { slots: true } } },
  })
  const ergebnis: Abgleich = { angelegt: 0, geaendert: 0, entfernt: 0 }

  for (const { course, ...angebot } of angebote) {
    const laeuft = angebot.bookable && course.status === 'PUBLISHED' && !course.bookingUrl
    const soll = new Map(
      (laeuft ? planeTermine(course.slots, heute, wochenVoraus * 7) : [])
        .filter((t) => t.plannedStart > jetzt)
        .map((t) => [t.plannedStart.getTime(), t])
    )
    const vorhanden = await d.courseSession.findMany({
      where: { courseId: course.id, plannedStart: { gt: jetzt } },
    })
    const bekannt = new Set(vorhanden.map((v) => v.plannedStart.getTime()))

    const neu = [...soll.entries()].filter(([start]) => !bekannt.has(start)).map(([, t]) => t)
    if (neu.length > 0) {
      const { count } = await d.courseSession.createMany({
        data: neu.map((t) => ({
          courseId: course.id,
          plannedStart: t.plannedStart,
          startsAt: t.plannedStart,
          endsAt: t.endsAt,
          capacity: angebot.capacity,
          trainerId: angebot.trainerId,
        })),
        skipDuplicates: true,
      })
      ergebnis.angelegt += count
    }

    for (const termin of vorhanden) {
      if (termin.manual || termin.status !== 'GEPLANT') continue
      const plan = soll.get(termin.plannedStart.getTime())
      if (!plan) {
        ergebnis.entfernt += await raeumeWeg(d, termin)
      } else if (
        termin.endsAt.getTime() !== plan.endsAt.getTime() ||
        termin.capacity !== angebot.capacity ||
        termin.trainerId !== angebot.trainerId
      ) {
        const { count } = await d.courseSession.updateMany({
          where: { id: termin.id, manual: false, status: 'GEPLANT' },
          data: { endsAt: plan.endsAt, capacity: angebot.capacity, trainerId: angebot.trainerId },
        })
        ergebnis.geaendert += count
      }
    }
  }
  return ergebnis
}

async function raeumeWeg(d: Db, termin: CourseSession): Promise<number> {
  const geloescht = await d.courseSession.deleteMany({
    where: { id: termin.id, manual: false, bookings: { none: {} }, waitlist: { none: {} } },
  })
  if (geloescht.count > 0) return geloescht.count
  // Es gab schon einmal eine Buchung. Ist keine mehr aktiv, wird der Termin
  // geschlossen, sonst bleibt er stehen, bis das Team entscheidet.
  const geschlossen = await d.courseSession.updateMany({
    where: {
      id: termin.id,
      manual: false,
      bookings: { none: { status: { in: ['RESERVIERT', 'BESTAETIGT'] } } },
      waitlist: { none: { status: { in: ['WARTET', 'ANGEBOTEN'] } } },
    },
    data: { status: 'ABGESAGT' },
  })
  return geschlossen.count
}
