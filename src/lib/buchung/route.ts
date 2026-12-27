/**
 * Rahmen für alle Routen der Buchung: Schalter, Herkunft der Anfrage,
 * Eingabeprüfung und einheitliche Fehler.
 *
 * Antworten: Erfolg `{ data }`, Fehler `{ error: { code, message } }`.
 */

import { after, NextResponse, type NextRequest } from 'next/server'
import type { z } from 'zod'
import { BuchungsFehler } from './fehler'
import { buchungAktiv } from './schalter'
import { versende } from './warteschlange'

type Kontext = { params: Promise<Record<string, string>> }
type Bearbeiter = (request: NextRequest, params: Record<string, string>) => Promise<unknown>

export const spracheVon = (request: Request) =>
  request.headers.get('x-sprache') === 'en' ? 'en' : 'de'

/**
 * Schreibende Anfragen müssen von der eigenen Seite kommen. SameSite-Cookies
 * verhindern das meiste schon, das hier ist der zweite Riegel.
 */
export function vonEigenerSeite(request: Request): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return true
  const herkunft = request.headers.get('origin')
  if (!herkunft) return request.headers.get('sec-fetch-site') !== 'cross-site'
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  try {
    return new URL(herkunft).host === host
  } catch {
    return false
  }
}

export function route(bearbeite: Bearbeiter) {
  return async (request: NextRequest, kontext: Kontext): Promise<Response> => {
    try {
      if (!buchungAktiv()) throw new BuchungsFehler('NICHT_AKTIV')
      if (!vonEigenerSeite(request)) throw new BuchungsFehler('KEINE_BERECHTIGUNG')
      const ergebnis = await bearbeite(request, (await kontext.params) ?? {})
      if (ergebnis instanceof Response) return ergebnis
      return NextResponse.json({ data: ergebnis ?? null }, { headers: { 'Cache-Control': 'private, no-store' } })
    } catch (e) {
      if (e instanceof BuchungsFehler) {
        return NextResponse.json(
          { error: { code: e.code, message: e.text(spracheVon(request)) } },
          { status: e.status }
        )
      }
      // Pfad und Methode kommen von außen: ohne Zeilenumbrüche und nie als Formatvorlage.
      const wo = `${request.method} ${request.nextUrl.pathname}`.replace(/[\r\n]/g, '')
      console.error('[buchung] %s:', wo, e instanceof Error ? e.message : e)
      const message =
        spracheVon(request) === 'en'
          ? 'Something went wrong. Please try again.'
          : 'Da ist etwas schiefgelaufen. Bitte versuch es noch einmal.'
      return NextResponse.json({ error: { code: 'UNBEKANNT', message } }, { status: 500 })
    }
  }
}

export async function lies<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const geprueft = schema.safeParse(await request.json().catch(() => null))
  if (!geprueft.success) throw new BuchungsFehler('EINGABE')
  return geprueft.data
}

/** Eingestellte Mails gleich nach der Antwort verschicken. Der Cron holt Reste nach. */
export function verschickeGleich(davor?: () => Promise<unknown>): void {
  after(async () => {
    try {
      await davor?.()
      await versende({ hoechstens: 10 })
    } catch (e) {
      console.error('[buchung] Nacharbeit fehlgeschlagen:', e instanceof Error ? e.message : e)
    }
  })
}
