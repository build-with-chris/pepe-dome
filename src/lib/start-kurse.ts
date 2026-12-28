/** Die nächsten freien Kurse für die Startseite, mit günstigstem Einzelpreis. */

import { db } from '@/lib/buchung/db'
import { ladeKursplan, type PlanTermin } from '@/lib/buchung/kursplan'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { einzelProdukte } from '@/lib/buchung/tarife'
import { naechsterKurs } from '@/lib/start-wege'

export interface StartKurs {
  termin: PlanTermin
  abCent: number | null
}

const TAGE = 62

async function mitPreis(termin: PlanTermin | null): Promise<StartKurs | null> {
  if (!termin) return null
  const preise = (await einzelProdukte(db, termin.area)).map((p) => p.priceCent)
  return { termin, abCent: preise.length ? Math.min(...preise) : null }
}

/** Ohne Kursbuchung gibt es keine Termine, dann zeigt die Seite nur den Weg. */
export async function naechsteKurse(
  jetzt: Date = new Date()
): Promise<{ training: StartKurs | null; kinder: StartKurs | null }> {
  if (!buchungAktiv()) return { training: null, kinder: null }
  const plan = await ladeKursplan(jetzt, new Date(jetzt.getTime() + TAGE * 86_400_000), jetzt)
  const [training, kinder] = await Promise.all([
    mitPreis(naechsterKurs(plan, false)),
    mitPreis(naechsterKurs(plan, true)),
  ])
  return { training, kinder }
}
