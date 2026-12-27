/**
 * Workshop „Salto & Flick-Flack“ am 29. und 30.12.2026 buchbar machen und die
 * Einzelpreise der Kurse freigeben. Mehrfach ausführbar, legt nichts doppelt an.
 *
 *   npx tsx --env-file=.env --conditions=react-server scripts/workshop-salto.ts            Probelauf
 *   npx tsx --env-file=.env --conditions=react-server scripts/workshop-salto.ts --anwenden
 */

import { db, transaktion } from '../src/lib/buchung/db'
import { protokolliere } from '../src/lib/buchung/protokoll'
import { berlinZuUtc } from '../src/lib/buchung/zeit'

const anwenden = process.argv.includes('--anwenden')
const actor = 'skript:workshop-salto'
const PLAETZE = 15

const KURS = {
  title: 'Salto & Flick-Flack',
  description:
    'Ein Tag Bodenakrobatik mit vielen Vorübungen für Salto und Flick-Flack, auf Matten und mit Hilfestellung. Jeder Tag wird einzeln gebucht. Wer beide Tage mitmacht, hat am meisten davon.',
  alter: '10 bis 60 Jahre',
  fuerWen: 'Alle ab 10 Jahren. Etwas Erfahrung ist willkommen, zum Beispiel ein sicheres Rad, Handstand und Rolle.',
  target: 'erwachsene',
  trainer: 'Team Pepe Dome',
  status: 'PUBLISHED',
} as const

const TAGE = [
  {
    event: 'salto-flick-flack-tag-1',
    tag: '2026-12-29',
    von: '14:00',
    bis: '17:00',
    note: 'Tag 1. Bei Minderjährigen brauchen wir eine Einverständniserklärung der Eltern.',
  },
  {
    event: 'salto-flick-flack-tag-2',
    tag: '2026-12-30',
    von: '11:00',
    bis: '17:00',
    note: 'Tag 2. Für den Intensivteil mit Jakob ab 15 Uhr brauchst du sichere Grundtechnik. Bei Minderjährigen brauchen wir eine Einverständniserklärung der Eltern.',
  },
]

const FREIGEBEN = ['Probestunde Capoeira', 'Schnupperstunde', 'Einzelstunde', 'Einzelstunde Capoeira']

/** Nur diese Zeilen der Eventtexte ändern sich, erkannt am Anfang der Zeile. */
const ZEILEN: Record<string, string> = {
  '**Bezahlung:**': 'online beim Buchen oder vor Ort',
  '**Anmeldung:**':
    'erforderlich, online über den Knopf auf dieser Seite. Jeden Tag buchst du einzeln. Bei Minderjährigen brauchen wir eine Einverständniserklärung der Eltern.',
  '**Payment:**': 'online when you book, or on site',
  '**Registration:**':
    'required, online via the button on this page. You book each day separately. For minors we need a declaration of consent from their parents.',
}

function neuerText(text: string): string {
  return text
    .split('\n')
    .map((zeile) => {
      const anfang = Object.keys(ZEILEN).find((a) => zeile.startsWith(a))
      if (!anfang) return zeile
      const neu = `${anfang} ${ZEILEN[anfang]}`
      if (neu !== zeile) console.log(`  alt: ${zeile}\n  neu: ${neu}`)
      return neu
    })
    .join('\n')
}

async function main() {
  console.log(anwenden ? 'ANWENDEN' : 'Probelauf', 'auf', new URL(process.env.DATABASE_URL!).hostname)

  await transaktion(async (tx) => {
    const kurs = await tx.course.upsert({
      where: { slug: 'salto-flick-flack' },
      create: { slug: 'salto-flick-flack', ...KURS },
      update: KURS,
    })
    const angebot = { bookable: true, area: 'WORKSHOP', capacity: PLAETZE, forChildren: false } as const
    await tx.courseOffer.upsert({
      where: { courseId: kurs.id },
      create: { courseId: kurs.id, ...angebot },
      update: angebot,
    })

    if (!(await tx.product.count({ where: { area: 'WORKSHOP', type: 'EINZEL' } }))) {
      const p = await tx.product.create({
        data: { type: 'EINZEL', name: 'Workshop-Tag', priceCent: 3500, area: 'WORKSHOP', active: true },
      })
      await protokolliere(tx, { actor, action: 'produkt.angelegt', entity: 'product', entityId: p.id })
    }
    for (const p of await tx.product.findMany({ where: { name: { in: FREIGEBEN }, active: false } })) {
      await tx.product.update({ where: { id: p.id }, data: { active: true } })
      await protokolliere(tx, {
        actor,
        action: 'produkt.geaendert',
        entity: 'product',
        entityId: p.id,
        details: { aktiv: true },
      })
    }

    for (const t of TAGE) {
      const startsAt = berlinZuUtc(t.tag, t.von)
      let termin = await tx.courseSession.findFirst({ where: { courseId: kurs.id, plannedStart: startsAt } })
      if (!termin) {
        termin = await tx.courseSession.create({
          data: {
            courseId: kurs.id,
            plannedStart: startsAt,
            startsAt,
            endsAt: berlinZuUtc(t.tag, t.bis),
            capacity: PLAETZE,
            note: t.note,
            manual: true,
          },
        })
        await protokolliere(tx, { actor, action: 'termin.angelegt', entity: 'session', entityId: termin.id })
      }
      const event = await tx.event.findUnique({ where: { slug: t.event } })
      console.log(t.tag, startsAt.toISOString(), 'Plätze', termin.capacity, event ? '' : '(kein Event)')
      if (!event) continue
      const uebersetzt = (event.translations ?? {}) as Record<string, { description?: string }>
      await tx.event.update({
        where: { id: event.id },
        data: {
          ticketUrl: `https://www.pepe-dome.de/kursplan?termin=${termin.id}`,
          description: neuerText(event.description),
          translations: {
            ...uebersetzt,
            en: { ...uebersetzt.en, description: neuerText(uebersetzt.en?.description ?? '') },
          },
        },
      })
    }

    const preise = await tx.product.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }] })
    for (const p of preise) console.log(p.active ? 'an ' : 'aus', p.type, p.name, p.priceCent / 100, p.area ?? 'alle')
    if (!anwenden) throw new Error('Probelauf, nichts gespeichert')
  })
  console.log('Gespeichert.')
}

main()
  .catch((e: Error) => {
    console.error(e.message)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
