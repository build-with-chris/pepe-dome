/**
 * Übernimmt Trainer:innen, Kursangebote und Preise aus Eversports.
 *
 *   DATABASE_URL=… npx tsx --conditions=react-server scripts/eversports-uebernahme.ts lokal/eversports/daten.json
 *   DATABASE_URL=… npx tsx --conditions=react-server scripts/eversports-uebernahme.ts lokal/eversports/daten.json --schreiben
 *
 * Ohne --schreiben zeigt das Skript nur, was es täte. Mehrfach ausführen
 * schadet nicht: Was es schon gibt, lässt es in Ruhe, damit keine Änderung aus
 * dem Admin verloren geht.
 *
 * Preise legt es immer unsichtbar an. In den Verkauf kommen sie erst, wenn sie
 * jemand im Admin geprüft und aktiv geschaltet hat.
 *
 * Außerhalb des eigenen Rechners verlangt --schreiben zusätzlich
 * --ziel=<Name der Datenbank-Adresse>, damit niemand aus Versehen in der echten
 * Datenbank landet. Die Datei mit den Mailadressen gehört nicht ins Repo.
 */

import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { db } from '../src/lib/buchung/db'
import {
  angebotSchema,
  produktSchema,
  speichereAngebot,
  speichereProdukt,
  speichereTrainer,
  trainerSchema,
} from '../src/lib/buchung/verwaltung'

const ACTOR = 'uebernahme-eversports'

const datenSchema = z.object({
  trainer: z.array(z.object({ name: z.string(), email: z.string() })),
  kurse: z.array(
    z.object({
      slug: z.string(),
      trainer: z.string(),
      area: angebotSchema.shape.area,
      /** Leer heißt: Eversports kennt kein Limit. Dann muss es jemand festlegen. */
      capacity: z.number().int().nullable(),
      forChildren: z.boolean().default(false),
      bookable: z.boolean().default(false),
    })
  ),
  produkte: z.array(z.object({ name: z.string(), uebernahme: z.unknown().optional() })),
})

async function main() {
  const [datei, ...schalter] = process.argv.slice(2)
  if (!datei) throw new Error('Aufruf: eversports-uebernahme.ts <daten.json> [--schreiben] [--ziel=<Host>]')
  const schreiben = schalter.includes('--schreiben')
  const host = new URL(process.env.DATABASE_URL ?? 'postgresql://fehlt').hostname
  const lokal = ['localhost', '127.0.0.1'].includes(host)
  if (schreiben && !lokal && !schalter.includes(`--ziel=${host}`)) {
    throw new Error(`Das ist keine lokale Datenbank. Zum Schreiben --ziel=${host} angeben.`)
  }
  const daten = datenSchema.parse(JSON.parse(readFileSync(datei, 'utf8')))
  console.log(`${schreiben ? 'Schreibe in' : 'Probelauf gegen'} ${host}\n`)
  const zeige = (was: string, name: string, stand: string) => console.log(`${was.padEnd(8)} ${name.padEnd(34)} ${stand}`)

  const trainerIds = new Map<string, string>()
  for (const t of daten.trainer) {
    const e = trainerSchema.parse({ ...t, active: true })
    const da = await db.trainer.findUnique({ where: { email: e.email } })
    if (da) trainerIds.set(t.name, da.id)
    else if (schreiben) trainerIds.set(t.name, (await speichereTrainer(null, e, ACTOR)).id)
    zeige('Trainer', t.name, da ? 'schon da' : schreiben ? 'angelegt' : 'wird angelegt')
  }

  for (const k of daten.kurse) {
    const kurs = await db.course.findUnique({ where: { slug: k.slug }, include: { offer: true } })
    if (!kurs) zeige('Kurs', k.slug, 'FEHLT auf der Website, übersprungen')
    else if (kurs.offer) zeige('Kurs', k.slug, 'Angebot schon da')
    else if (k.capacity === null) zeige('Kurs', k.slug, 'OFFEN: Plätze festlegen und im Admin eintragen')
    else {
      const angebot = angebotSchema.parse({
        bookable: k.bookable,
        area: k.area,
        capacity: k.capacity,
        forChildren: k.forChildren,
        urbanSports: false,
        wellpass: false,
        trainerId: trainerIds.get(k.trainer) ?? null,
      })
      const termine = schreiben ? (await speichereAngebot(kurs.id, angebot, ACTOR)).angelegt : null
      zeige('Kurs', k.slug, `${k.capacity} Plätze, ${termine === null ? 'wird angelegt' : `${termine} Termine angelegt`}`)
    }
  }

  for (const [i, p] of daten.produkte.entries()) {
    if (!p.uebernahme) {
      zeige('Preis', p.name, 'OFFEN: passt nicht ohne Entscheidung, übersprungen')
      continue
    }
    const e = produktSchema.parse({ description: null, area: null, sortOrder: (i + 1) * 10, name: p.name, ...p.uebernahme, active: false })
    const da = await db.product.count({ where: { name: e.name, type: e.type } })
    if (!da && schreiben) await speichereProdukt(null, e, ACTOR)
    zeige('Preis', `${e.name}, ${(e.priceCent / 100).toFixed(2)} €`, da ? 'schon da' : schreiben ? 'unsichtbar angelegt' : 'wird unsichtbar angelegt')
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
