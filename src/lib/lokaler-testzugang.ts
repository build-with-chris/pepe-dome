/**
 * Lokaler Testzugang zum Admin, ohne Clerk.
 *
 * Wozu: Der Admin laesst sich lokal sonst nur mit einer echten Clerk-Sitzung
 * ansehen. Klappt die Anmeldung nicht, bleibt jede Aenderung unter /admin
 * ungeprueft. Mit diesem Zugang waehlt man auf /admin/sign-in eine Rolle und
 * ist als feste Testperson im Panel.
 *
 * Der Zugang ist eine Hintertuer und deshalb an vier Bedingungen gebunden,
 * die alle gleichzeitig gelten muessen:
 *
 *   1. NODE_ENV ist "development". Das setzt nur `next dev`. Ein Build und
 *      damit jeder Vercel-Lauf, auch eine Vorschau, hat "production".
 *   2. NEXT_PUBLIC_DISABLE_CLERK_IN_DEV=true. Clerk ist also bewusst aus.
 *   3. Die Umgebung ist nicht Vercel (VERCEL ist dort immer gesetzt).
 *   4. Die Datenbank laeuft auf diesem Rechner, oder es gibt gar keine.
 *
 * Bedingung 4 ist die wichtigste. Die `.env` zeigt auf die Produktions-DB.
 * Ohne diese Bedingung stuende mit `npm run dev` ein Panel ohne Login offen,
 * das Newsletter an echte Abonnenten schicken und echte Daten loeschen kann,
 * und zwar fuer jeden im selben WLAN, denn `next dev` hoert auf allen
 * Netzwerkadressen. Mit einer gehosteten Datenbank gibt es deshalb keinen
 * Testzugang, auch nicht per Schalter.
 */

import { skipClerkInDev } from './clerk-dev'
import { isAssignableRole, type UserRole } from './roles'

/** Cookie mit der gewaehlten Rolle. Wird nur gelesen, wenn der Zugang aktiv ist. */
export const TESTZUGANG_COOKIE = 'pepe-testzugang-rolle'

/** Die Testperson. Die Adresse endet auf .test und kann nie zugestellt werden. */
export const TESTPERSON = {
  userId: 'lokaler-testzugang',
  email: 'testzugang@pepe-dome.test',
  fullName: 'Lokaler Testzugang',
} as const

const LOKALE_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

/**
 * Laeuft die Datenbank auf diesem Rechner?
 *
 * Bewusst enger als tests/db-guard.ts: Dort reicht ein Datenbankname mit
 * "test", hier zaehlt nur der Host. Eine gehostete Datenbank namens
 * "pepe_test" waere fuer Loesch-Tests in Ordnung, haengt aber im Internet
 * und soll kein Panel ohne Login bekommen.
 *
 * Ohne URL laeuft Prisma als Mock (src/lib/prisma.ts). Da gibt es nichts zu
 * schuetzen.
 */
export function istLokaleDatenbank(url: string | undefined): boolean {
  if (!url) return true
  try {
    // WHATWG-URL liefert IPv6 in eckigen Klammern.
    const host = new URL(url).hostname.replace(/^\[|\]$/g, '')
    return LOKALE_HOSTS.has(host)
  } catch {
    return false
  }
}

type Umgebung = Record<string, string | undefined>

/**
 * Warum es keinen Testzugang gibt, oder null, wenn alles passt.
 * Rein, damit sich jede Bedingung einzeln testen laesst.
 */
export function testzugangHindernis(env: Umgebung): string | null {
  if (env.NODE_ENV !== 'development') {
    return 'Den Testzugang gibt es nur im Entwicklungsserver (next dev).'
  }
  if (env.NEXT_PUBLIC_DISABLE_CLERK_IN_DEV !== 'true') {
    return 'Clerk ist an. Der Testzugang braucht NEXT_PUBLIC_DISABLE_CLERK_IN_DEV=true.'
  }
  if (env.VERCEL) {
    return 'Auf Vercel gibt es keinen Testzugang.'
  }
  if (!istLokaleDatenbank(env.DATABASE_URL)) {
    return 'DATABASE_URL zeigt nicht auf diesen Rechner. Den Testzugang gibt es nur mit einer lokalen Datenbank.'
  }
  return null
}

/**
 * Ist der Testzugang in diesem Prozess aktiv?
 *
 * skipClerkInDev steht zusaetzlich davor: Next ersetzt NODE_ENV und
 * NEXT_PUBLIC_* beim Bauen durch feste Werte. In einem Produktions-Build ist
 * der Ausdruck damit schon im Bundle `false`, unabhaengig davon, was zur
 * Laufzeit in der Umgebung steht.
 */
export function testzugangAktiv(): boolean {
  return skipClerkInDev && testzugangHindernis(process.env) === null
}

export type Testperson = {
  userId: string
  email: string
  fullName: string
  role: Exclude<UserRole, 'none'>
}

/**
 * Die Testperson mit der Rolle aus dem Cookie.
 * null, wenn der Zugang nicht aktiv ist oder noch keine Rolle gewaehlt wurde.
 */
export async function leseTestperson(): Promise<Testperson | null> {
  if (!testzugangAktiv()) return null

  // Erst hier laden: next/headers gibt es nur innerhalb einer Anfrage.
  const { cookies } = await import('next/headers')
  const rolle = (await cookies()).get(TESTZUGANG_COOKIE)?.value
  if (!isAssignableRole(rolle)) return null

  return { ...TESTPERSON, role: rolle }
}
