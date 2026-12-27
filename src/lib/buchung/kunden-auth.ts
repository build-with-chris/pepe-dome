/**
 * Anmeldung der Kundinnen und Kunden: Mailadresse eingeben, Code eintippen.
 *
 * Benutzer und Sitzungen verwaltet Supabase Auth, nur vom Server aus. Den Code
 * verschicken wir selbst über Resend, damit Absender und Text stimmen. Das
 * Admin-Panel läuft getrennt davon über Clerk, eine Kundensitzung öffnet dort
 * nichts.
 */

import 'server-only'
import { createHash } from 'crypto'
import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import type { Customer } from '@prisma/client'
import { testzugangAktiv } from '@/lib/lokaler-testzugang'
import { getSupabaseAdmin } from '@/lib/supabase-server'
import { db } from './db'
import { BuchungsFehler } from './fehler'
import { codeMail } from './mails'

const FENSTER_MS = 15 * 60_000
const GRENZEN = { code: 3, 'code-ip': 20, falsch: 5 } as const

const istLokal = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(`${url}/`)

function zugang(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Supabase ist nicht eingerichtet (URL oder Schlüssel fehlt)')
  // Beim Testen am eigenen Rechner sollen keine Konten im echten Projekt entstehen.
  if (testzugangAktiv() && !istLokal(url)) {
    throw new Error('Im lokalen Testzugang muss auch Supabase Auth lokal laufen')
  }
  return { url, key }
}

async function sitzung() {
  const speicher = await cookies()
  const { url, key } = zugang()
  return createServerClient(url, key, {
    cookieOptions: {
      name: 'pepe-konto',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    },
    cookies: {
      getAll: () => speicher.getAll(),
      setAll: (neue) => {
        try {
          for (const { name, value, options } of neue) speicher.set(name, value, options)
        } catch {
          // In Server Components lassen sich keine Cookies setzen. Die
          // Sitzung wird dann beim nächsten Aufruf einer Route erneuert.
        }
      },
    },
  })
}

const hash = (wert: string) => createHash('sha256').update(`pepe-buchung:${wert}`).digest('hex')

/**
 * Erst eintragen, dann zählen: So kommt auch bei gleichzeitigen Anfragen
 * niemand über die Grenze.
 */
async function zaehle(kind: keyof typeof GRENZEN, wert: string): Promise<void> {
  const eintrag = { kind, hash: hash(wert) }
  await db.loginAttempt.create({ data: eintrag })
  const anzahl = await db.loginAttempt.count({
    where: { ...eintrag, createdAt: { gt: new Date(Date.now() - FENSTER_MS) } },
  })
  if (anzahl > GRENZEN[kind]) throw new BuchungsFehler('ZU_VIELE_VERSUCHE')
}

export async function fordereCodeAn(o: { email: string; locale: string; ip: string }): Promise<void> {
  zugang()
  await zaehle('code-ip', o.ip)
  await zaehle('code', o.email)
  const admin = getSupabaseAdmin()
  if (!admin) throw new Error('Supabase ist nicht eingerichtet')
  // Gibt es die Adresse noch nicht, legt Supabase den Benutzer dabei an.
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: o.email })
  const code = data?.properties?.email_otp
  if (error || !code) throw new Error(`Code ließ sich nicht erzeugen: ${error?.message ?? 'leer'}`)

  if (testzugangAktiv()) {
    console.info(`[testzugang] Anmeldecode für ${o.email}: ${code}`)
    return
  }
  // Nicht über die Warteschlange: Dort stünde der Code lesbar in der Datenbank.
  const { resend, DEFAULT_FROM_EMAIL } = await import('@/lib/resend')
  const antwort = await resend.emails.send({ from: DEFAULT_FROM_EMAIL, to: o.email, ...codeMail(code, o.locale) })
  if (antwort.error) throw new Error(`Code ließ sich nicht verschicken: ${antwort.error.message}`)
}

export async function meldeAn(o: { email: string; code: string }): Promise<{ neu: boolean }> {
  const seit = new Date(Date.now() - FENSTER_MS)
  const fehlversuche = await db.loginAttempt.count({
    where: { kind: 'falsch', hash: hash(o.email), createdAt: { gt: seit } },
  })
  if (fehlversuche >= GRENZEN.falsch) throw new BuchungsFehler('ZU_VIELE_VERSUCHE')
  // Vor der Prüfung eintragen und bei Erfolg wieder löschen, sonst ließen sich
  // viele Codes auf einmal probieren.
  await zaehle('falsch', o.email)
  const auth = (await sitzung()).auth
  const { data, error } = await auth.verifyOtp({ email: o.email, token: o.code, type: 'email' })
  if (error || !data.user?.email) throw new BuchungsFehler('CODE_FALSCH')
  await db.loginAttempt.deleteMany({ where: { kind: 'falsch', hash: hash(o.email) } })
  return { neu: (await verknuepfe(data.user.id, data.user.email)) === null }
}

export async function meldeAb(): Promise<void> {
  await (await sitzung()).auth.signOut({ scope: 'local' })
}

/** Konto zum Login finden. Verbunden wird über die Adresse, die durch den Code bestätigt ist. */
async function verknuepfe(authUserId: string, email: string): Promise<Customer | null> {
  const direkt = await db.customer.findUnique({ where: { authUserId } })
  if (direkt) return direkt.anonymizedAt ? null : direkt
  const { count } = await db.customer.updateMany({
    where: { email: email.toLowerCase(), anonymizedAt: null },
    data: { authUserId },
  })
  return count > 0 ? db.customer.findUnique({ where: { authUserId } }) : null
}

export interface Sitzung {
  authUserId: string
  email: string
  /** Fehlt direkt nach der ersten Anmeldung, bis der Name eingetragen ist. */
  kunde: Customer | null
}

export async function leseSitzung(): Promise<Sitzung | null> {
  // Ohne Cookie gar nicht erst bei Supabase nachfragen.
  if (!(await cookies()).getAll().some((c) => c.name.startsWith('pepe-konto'))) return null
  const { data } = await (await sitzung()).auth.getUser()
  if (!data.user?.email || !data.user.email_confirmed_at) return null
  return {
    authUserId: data.user.id,
    email: data.user.email.toLowerCase(),
    kunde: await verknuepfe(data.user.id, data.user.email),
  }
}

export async function brauchtKunde(): Promise<Customer> {
  const kunde = (await leseSitzung())?.kunde
  if (!kunde) throw new BuchungsFehler('NICHT_ANGEMELDET')
  return kunde
}

/** Zugang bei Supabase löschen, wenn ein Konto gelöscht wird. */
export async function loescheZugang(authUserId: string): Promise<void> {
  zugang()
  const { error } = (await getSupabaseAdmin()?.auth.admin.deleteUser(authUserId)) ?? {}
  if (error && error.status !== 404) throw new Error(`Zugang ließ sich nicht löschen: ${error.message}`)
}
