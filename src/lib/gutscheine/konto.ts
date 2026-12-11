/**
 * Schalter für den Gutscheinverkauf und die Bankverbindung der Vorauskasse.
 *
 * Überwiesen wird auf das Konto des Trägervereins, dasselbe wie auf der Seite
 * „Unterstützen“.
 *
 * Der Verkauf ist aus, solange `GUTSCHEINE_AKTIV` nicht gesetzt ist: Die Seite
 * /gutscheine antwortet dann mit 404 und die Bestell-Route mit 503. So geht
 * mit einem Push nichts live, bevor die Tabelle in der Datenbank liegt und die
 * Rechtstexte gegengelesen sind.
 */

import { TRAEGERVEREIN } from '@/lib/traegerverein'

type Umgebung = Record<string, string | undefined>

export function gutscheineAktiv(env: Umgebung = process.env): boolean {
  return ['1', 'true'].includes(env.GUTSCHEINE_AKTIV?.trim().toLowerCase() ?? '')
}

export const KONTO = {
  inhaber: TRAEGERVEREIN.name,
  iban: TRAEGERVEREIN.iban,
} as const

export type Konto = typeof KONTO

/** Wohin die Meldung über eine neue Bestellung geht. */
export function bestellungAn(env: Umgebung = process.env): string {
  return env.GUTSCHEIN_BESTELLUNG_AN?.trim() || 'info@pepe-dome.de'
}
