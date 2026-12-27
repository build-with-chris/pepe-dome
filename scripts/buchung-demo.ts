/**
 * Beispieldaten für die Kursbuchung am eigenen Rechner. Alles erfunden.
 *
 *   DATABASE_URL=postgresql://…localhost…/pepe_buchung_demo npx tsx scripts/buchung-demo.ts
 *
 * Läuft nur gegen eine Datenbank auf diesem Rechner und bricht sonst ab.
 */

import { buche, trageGastEin } from '../src/lib/buchung/buchen'
import { db } from '../src/lib/buchung/db'
import { stelleKarteFuerTeamAus } from '../src/lib/buchung/kaeufe'
import { gleicheTermineAb } from '../src/lib/buchung/termine'
import { TESTPERSON } from '../src/lib/lokaler-testzugang'

const host = new URL(process.env.DATABASE_URL ?? 'postgresql://fehlt').hostname
if (!['localhost', '127.0.0.1'].includes(host)) {
  console.error('Abbruch: Dieses Skript läuft nur gegen eine lokale Datenbank.')
  process.exit(1)
}

const KURSE = [
  { slug: 'demo-capoeira', title: 'Demo Capoeira', area: 'CAPOEIRA', weekday: 1, von: '18:00', bis: '19:30', plaetze: 12 },
  { slug: 'demo-luftakrobatik', title: 'Demo Luftakrobatik', area: 'AKROBATIK', weekday: 2, von: '19:00', bis: '20:30', plaetze: 4 },
  { slug: 'demo-kinder', title: 'Demo Kinder Akrobatik', area: 'KINDER', weekday: 3, von: '16:00', bis: '17:00', plaetze: 10 },
  { slug: 'demo-boden', title: 'Demo Bodenakrobatik', area: 'AKROBATIK', weekday: 7, von: '11:00', bis: '12:30', plaetze: 8 },
] as const

async function main() {
  if ((await db.course.count({ where: { slug: { startsWith: 'demo-' } } })) > 0) {
    console.log('Beispieldaten sind schon da.')
    return
  }
  const trainer = await db.trainer.create({
    data: { name: 'Robin Beispiel', email: TESTPERSON.email },
  })
  for (const k of KURSE) {
    const kinder = k.area === 'KINDER'
    await db.course.create({
      data: {
        slug: k.slug,
        title: k.title,
        description: 'Beispielkurs für die lokale Ansicht. Diese Beschreibung ist erfunden.',
        fuerWen: kinder ? 'Kinder ab 5 Jahren' : 'Alle, die Lust haben',
        alter: kinder ? 'ab 5 Jahren' : null,
        target: kinder ? 'kinder' : 'erwachsene',
        trainer: trainer.name,
        status: 'PUBLISHED',
        slots: { create: { weekday: k.weekday, startTime: k.von, endTime: k.bis } },
        offer: {
          create: {
            bookable: true,
            area: k.area,
            capacity: k.plaetze,
            forChildren: kinder,
            urbanSports: !kinder,
            trainerId: trainer.id,
          },
        },
      },
    })
  }
  await gleicheTermineAb()
  await db.product.createMany({
    data: [
      { type: 'SCHNUPPER', name: 'Demo Schnupperstunde', priceCent: 1000, active: true, sortOrder: 1 },
      { type: 'EINZEL', name: 'Demo Einzelstunde', priceCent: 2000, active: true, sortOrder: 2 },
      { type: 'KARTE', name: 'Demo Fünferkarte', priceCent: 9000, units: 5, validityMonths: 6, active: true, sortOrder: 3 },
      { type: 'ABO', name: 'Demo Abo Capoeira', priceCent: 4000, area: 'CAPOEIRA', minMonths: 3, active: true, sortOrder: 4 },
    ],
  })
  const karte = await db.product.findFirstOrThrow({ where: { type: 'KARTE' } })
  const einzel = await db.product.findFirstOrThrow({ where: { type: 'EINZEL' } })
  const kim = await db.customer.create({ data: { email: 'kim@example.org', name: 'Kim Muster' } })
  const alex = await db.customer.create({ data: { email: 'alex@example.org', name: 'Alex Muster' } })
  const pass = await stelleKarteFuerTeamAus({
    customerId: kim.id, productId: karte.id, units: 5, betragCent: null, method: 'BAR', reason: 'Beispiel', actor: 'demo',
  })
  const termine = await db.courseSession.findMany({
    where: { startsAt: { gt: new Date() }, course: { slug: { not: 'demo-kinder' } } },
    orderBy: { startsAt: 'asc' },
    take: 3,
  })
  for (const t of termine) {
    const basis = { sessionId: t.id, participantId: null, actor: 'demo', stripe: false }
    await buche({ ...basis, customerId: kim.id, tarif: { art: 'KARTE', id: pass.id } })
    await buche({ ...basis, customerId: alex.id, tarif: { art: 'VOR_ORT', id: einzel.id } })
    await trageGastEin({ sessionId: t.id, name: 'Sam Beispiel', source: 'URBAN_SPORTS', actor: 'demo' })
  }
  console.log('Beispieldaten angelegt.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
