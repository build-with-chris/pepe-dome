/**
 * 5 € für den ersten Showbesuch, als Dank für die Newsletter-Anmeldung.
 *
 * Wer eine Adresse zum ersten Mal bestätigt, bekommt genau einen Code. Er gilt
 * nur an der Abendkasse: Tickets im Vorverkauf laufen über rausgegangen, dort
 * hat die Website keinen Zugriff. Eingelöst wird im Admin unter Gutscheine.
 *
 * Aus, solange WILLKOMMENSGUTSCHEIN_AKTIV nicht gesetzt ist. Der Code kann also
 * vor der Migration auf Produktion liegen. Schon ausgegebene Codes lassen sich
 * auch nach dem Abschalten noch einlösen.
 */

import type { Subscriber } from '@prisma/client'
import prisma from '@/lib/prisma'
import { DEFAULT_FROM_EMAIL, resend } from '@/lib/resend'
import { berlinTag, plusMonate } from '@/lib/buchung/zeit'
import { neueNummer } from '@/lib/gutscheine/nummer'
import { euro } from '@/lib/gutscheine/pakete'

export const BETRAG_CENT = 500
export const MINDEST_CENT = 1500
export const MONATE = 6

type Umgebung = Record<string, string | undefined>

export function willkommensgutscheinAktiv(env: Umgebung = process.env): boolean {
  return ['1', 'true'].includes(env.WILLKOMMENSGUTSCHEIN_AKTIV?.trim().toLowerCase() ?? '')
}

export interface Gutschein {
  code: string
  gueltigBis: Date
}

/** Reines Datum, letzter gültiger Tag. */
const alsDatum = (tag: string) => new Date(`${tag}T00:00:00.000Z`)

/** An der Kasse abgetippt: Kleinbuchstaben, Leerzeichen und fehlende Striche sind egal. */
export function normalisiereCode(eingabe: string): string {
  const z = eingabe.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return `${z.slice(0, 2)}-${z.slice(2, 6)}-${z.slice(6)}`
}

const datum = (d: Date, lang: 'de' | 'en') =>
  new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'de-DE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)

export function gutscheinMail(g: Gutschein, lang: 'de' | 'en') {
  const betrag = euro(BETRAG_CENT, lang).replace(/[.,]00/, '')
  const ab = euro(MINDEST_CENT, lang).replace(/[.,]00/, '')
  const bis = datum(g.gueltigBis, lang)
  const t =
    lang === 'en'
      ? {
          subject: `Your ${betrag} voucher for a show at the Pepe Dome`,
          hallo: 'Thank you for subscribing to our newsletter. This is your voucher:',
          so: `Show the code at the box office before the show. You pay ${betrag} less for a ticket from ${ab}. It cannot be used for tickets bought in advance.`,
          bis: `Valid until ${bis}, for one ticket.`,
          gruss: 'See you under the dome!\nYour Pepe Dome team',
        }
      : {
          subject: `Dein ${betrag} Gutschein für eine Show im Pepe Dome`,
          hallo: 'Danke, dass du unseren Newsletter abonniert hast. Hier ist dein Gutschein:',
          so: `Zeig den Code vor der Show an der Abendkasse. Du zahlst dann ${betrag} weniger für ein Ticket ab ${ab}. Im Vorverkauf lässt er sich nicht einlösen.`,
          bis: `Gültig bis ${bis}, für ein Ticket.`,
          gruss: 'Bis bald unter der Kuppel!\nDein Pepe Dome Team',
        }
  return {
    subject: t.subject,
    text: [t.hallo, g.code, t.so, t.bis, t.gruss].join('\n\n'),
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0b1b2b;line-height:1.5">
<p>${t.hallo}</p>
<p style="margin:24px 0;padding:20px;border-radius:12px;background:#f7cf78;text-align:center;font-size:28px;font-weight:800;letter-spacing:1px">${g.code}</p>
<p>${t.so}</p>
<p><strong>${t.bis}</strong></p>
<p>${t.gruss.replace('\n', '<br>')}</p>
</div>`,
  }
}

/**
 * Gutschein für eine gerade bestätigte Anmeldung. Wirft nie: Die Anmeldung ist
 * da schon gespeichert und darf an einem Gutschein nicht scheitern. Die Seite
 * zeigt den Code gleich an, deshalb schadet auch eine verlorene Mail nicht.
 */
export async function vergibWillkommensgutschein(
  subscriber: Pick<Subscriber, 'id' | 'email'>,
  lang: 'de' | 'en',
  jetzt = new Date()
): Promise<Gutschein | null> {
  if (!willkommensgutscheinAktiv()) return null
  let g: Gutschein
  try {
    const neu = await prisma.welcomeVoucher.create({
      data: {
        code: neueNummer('WK'),
        subscriberId: subscriber.id,
        amountCent: BETRAG_CENT,
        minCent: MINDEST_CENT,
        validUntil: alsDatum(plusMonate(berlinTag(jetzt), MONATE)),
      },
    })
    g = { code: neu.code, gueltigBis: neu.validUntil }
  } catch (error) {
    // Zwei Aufrufe zugleich: Der andere hat den Gutschein schon angelegt.
    const vorhanden = await offenerWillkommensgutschein(subscriber.id, jetzt)
    if (!vorhanden) console.error('[WILLKOMMEN] Gutschein nicht angelegt:', error)
    return vorhanden
  }
  try {
    const { error } = await resend.emails.send({
      from: DEFAULT_FROM_EMAIL,
      to: subscriber.email,
      ...gutscheinMail(g, lang),
      tags: [{ name: 'type', value: 'welcome-voucher' }],
    })
    if (error) throw new Error(error.message)
    await prisma.welcomeVoucher.update({ where: { code: g.code }, data: { mailSentAt: new Date() } })
  } catch (error) {
    console.error('[WILLKOMMEN] Mail mit Gutschein fehlgeschlagen:', error)
  }
  return g
}

/**
 * Der schon vergebene Gutschein, für alle, die den Bestätigungslink noch einmal
 * öffnen. Nur solange er sich einlösen lässt. Wirft nie: Vor der Migration fehlt
 * die Tabelle, und die Bestätigung soll trotzdem durchgehen.
 */
export async function offenerWillkommensgutschein(
  subscriberId: string,
  jetzt = new Date()
): Promise<Gutschein | null> {
  try {
    const g = await prisma.welcomeVoucher.findFirst({
      where: { subscriberId, redeemedAt: null, validUntil: { gte: alsDatum(berlinTag(jetzt)) } },
    })
    return g && { code: g.code, gueltigBis: g.validUntil }
  } catch {
    return null
  }
}

export type Kassenstand =
  | { lage: 'UNBEKANNT' }
  | { lage: 'GUELTIG' | 'ABGELAUFEN' | 'EINGELOEST'; code: string; betragCent: number; mindestCent: number; gueltigBis: Date; eingeloestAm: Date | null }

export async function pruefeCode(eingabe: string, jetzt = new Date()): Promise<Kassenstand> {
  const g = await prisma.welcomeVoucher.findUnique({ where: { code: normalisiereCode(eingabe) } })
  if (!g) return { lage: 'UNBEKANNT' }
  const abgelaufen = g.validUntil < alsDatum(berlinTag(jetzt))
  return {
    lage: g.redeemedAt ? 'EINGELOEST' : abgelaufen ? 'ABGELAUFEN' : 'GUELTIG',
    code: g.code,
    betragCent: g.amountCent,
    mindestCent: g.minCent,
    gueltigBis: g.validUntil,
    eingeloestAm: g.redeemedAt,
  }
}

/**
 * Zeigt der Admin das Feld zum Einlösen? Auch nach dem Ende der Aktion, solange
 * noch gültige Codes unterwegs sind. Vor der Migration fehlt die Tabelle, dann nicht.
 */
export async function kasseBrauchtCodes(jetzt = new Date()): Promise<boolean> {
  if (willkommensgutscheinAktiv()) return true
  try {
    const offen = await prisma.welcomeVoucher.count({
      where: { redeemedAt: null, validUntil: { gte: alsDatum(berlinTag(jetzt)) } },
    })
    return offen > 0
  } catch {
    return false
  }
}

/** Bedingte Änderung: Zwei Kassen gleichzeitig können denselben Code nicht zweimal einlösen. */
export async function loeseCodeEin(eingabe: string, userId: string | null, jetzt = new Date()): Promise<boolean> {
  const { count } = await prisma.welcomeVoucher.updateMany({
    where: { code: normalisiereCode(eingabe), redeemedAt: null, validUntil: { gte: alsDatum(berlinTag(jetzt)) } },
    data: { redeemedAt: jetzt, redeemedBy: userId },
  })
  return count === 1
}
