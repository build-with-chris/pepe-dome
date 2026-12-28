/** Öffentlicher Kursplan. Gibt nie Namen von Teilnehmenden heraus. */

import type { CourseArea, Customer, Prisma } from '@prisma/client'
import { kostenlosBis } from './buchen'
import { db } from './db'
import { BuchungsFehler } from './fehler'
import { kindMoeglich } from './person'
import { belegung } from './plaetze'
import { ladeRegeln, type Regeln } from './regeln'
import { stripeBereit } from './schalter'
import { dauerProdukte, einzelProdukte, ladeTarife, produktTarife, type Tarif } from './tarife'

export type TerminLage = 'FREI' | 'WENIGE' | 'AUSGEBUCHT' | 'ABGESAGT' | 'GESCHLOSSEN'

export interface PlanTermin {
  id: string
  courseId: string
  slug: string
  kurs: string
  area: CourseArea
  target: string
  alter: string | null
  trainer: string
  beginn: Date
  ende: Date
  hinweis: string | null
  lage: TerminLage
  /** Nur gesetzt, wenn wenige Plätze frei sind. */
  freiePlaetze: number | null
  /** Gebucht wird immer für ein Kind. */
  fuerKinder: boolean
  /** Für sich selbst oder für ein Kind, etwa bei Workshops. */
  auchKinder: boolean
  urbanSports: boolean
  wellpass: boolean
}

const mitKurs = {
  trainer: true,
  course: { include: { offer: true } },
} satisfies Prisma.CourseSessionInclude
type Zeile = Prisma.CourseSessionGetPayload<{ include: typeof mitKurs }>

function alsPlanTermin(z: Zeile, belegt: number, regeln: Regeln, jetzt: Date): PlanTermin {
  const frei = Math.max(0, z.capacity - belegt)
  const zu = jetzt.getTime() >= z.startsAt.getTime() - regeln.buchungsschlussMinuten * 60_000
  const lage: TerminLage =
    z.status === 'ABGESAGT' ? 'ABGESAGT' : zu ? 'GESCHLOSSEN' : frei === 0 ? 'AUSGEBUCHT' : frei <= 3 ? 'WENIGE' : 'FREI'
  return {
    id: z.id,
    courseId: z.courseId,
    slug: z.course.slug,
    kurs: z.course.title,
    area: z.course.offer!.area,
    target: z.course.target,
    alter: z.course.alter,
    trainer: z.trainer?.name ?? z.course.trainer,
    beginn: z.startsAt,
    ende: z.endsAt,
    hinweis: z.note,
    lage,
    freiePlaetze: lage === 'WENIGE' ? frei : null,
    fuerKinder: z.course.offer!.forChildren,
    auchKinder: !z.course.offer!.forChildren && kindMoeglich(z.course.offer!),
    urbanSports: z.course.offer!.urbanSports,
    wellpass: z.course.offer!.wellpass,
  }
}

export async function ladeKursplan(von: Date, bis: Date, jetzt = new Date()): Promise<PlanTermin[]> {
  const regeln = await ladeRegeln(db)
  const zeilen = await db.courseSession.findMany({
    where: {
      startsAt: { gte: von, lt: bis },
      course: { status: 'PUBLISHED', offer: { is: { bookable: true } } },
    },
    include: mitKurs,
    orderBy: [{ startsAt: 'asc' }, { course: { sortOrder: 'asc' } }],
  })
  const belegt = await belegung(db, zeilen.map((z) => z.id), jetzt)
  return zeilen.map((z) => alsPlanTermin(z, belegt.get(z.id) ?? 0, regeln, jetzt))
}

export interface TerminDetail extends PlanTermin {
  beschreibung: string
  fuerWen: string
  kostenlosBis: Date
  /** Ohne Anmeldung nur die Einzelpreise. */
  /** Karten und Abos für diesen Kurs, wenn es keinen Einzelpreis gibt. */
  kaufbar: { name: string; priceCent: number; imMonat: boolean }[]
  tarife: Tarif[]
  gebucht: boolean
  /** Auf der Warteliste, oder mit Angebot bis zu diesem Zeitpunkt. */
  warteliste: { id: string; angebotBis: Date | null } | null
}

export async function ladeTermin(
  id: string,
  kunde: Customer | null,
  participantId: string | null,
  jetzt = new Date()
): Promise<TerminDetail> {
  const regeln = await ladeRegeln(db)
  const z = await db.courseSession.findFirst({
    where: { id, course: { status: 'PUBLISHED', offer: { is: { bookable: true } } } },
    include: mitKurs,
  })
  if (!z) throw new BuchungsFehler('NICHT_GEFUNDEN')
  if (participantId && !(kunde && (await db.participant.count({ where: { id: participantId, customerId: kunde.id } })))) {
    throw new BuchungsFehler('NICHT_GEFUNDEN')
  }
  const person = { customerId: kunde?.id ?? '', participantId }
  // Wer die Bezahlseite abbricht, hält den Platz noch kurz selbst. Für diese
  // Person ist er frei, buche() gibt den alten Versuch beim Neubuchen auf.
  const eigene = kunde
    ? await db.booking.count({
        where: { sessionId: z.id, ...person, status: 'RESERVIERT', heldUntil: { gt: jetzt } },
      })
    : 0
  const belegt = ((await belegung(db, [z.id], jetzt)).get(z.id) ?? 0) - eigene
  const plan = alsPlanTermin(z, belegt, regeln, jetzt)
  const stripe = stripeBereit()
  const bereit = kunde && (!plan.fuerKinder || participantId)

  const tarife = bereit
    ? await ladeTarife(db, { termin: { id: z.id, startsAt: z.startsAt, area: plan.area }, ...person, regeln, stripe, jetzt })
    : produktTarife(await einzelProdukte(db, plan.area), { regeln, stripe, schnupper: true })
  const wartet = kunde
    ? await db.waitlistEntry.findFirst({
        where: {
          sessionId: z.id,
          ...person,
          OR: [{ status: 'WARTET' }, { status: 'ANGEBOTEN', offerUntil: { gt: jetzt } }],
        },
      })
    : null
  const gebucht = kunde
    ? await db.booking.count({ where: { sessionId: z.id, ...person, status: 'BESTAETIGT' } })
    : 0
  return {
    ...plan,
    beschreibung: z.course.description,
    fuerWen: z.course.fuerWen,
    kostenlosBis: kostenlosBis(z, regeln),
    tarife,
    // Nur gefragt, wenn es keinen Einzelpreis gibt, etwa beim Kinderkurs.
    kaufbar: tarife.length
      ? []
      : (await dauerProdukte(db, plan.area)).map((p) => ({ name: p.name, priceCent: p.priceCent, imMonat: p.type === 'ABO' })),
    gebucht: gebucht > 0,
    warteliste: wartet ? { id: wartet.id, angebotBis: wartet.offerUntil } : null,
  }
}
