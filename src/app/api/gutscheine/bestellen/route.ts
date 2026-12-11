/**
 * Gutschein per Vorauskasse bestellen.
 * POST /api/gutscheine/bestellen
 *
 * Legt die Bestellung an und schickt zwei Mails: die Bankdaten an die
 * Käuferin oder den Käufer, eine Meldung ans Team. Der Gutschein selbst
 * entsteht erst, wenn das Team den Zahlungseingang bestätigt
 * (/api/admin/gutscheine/[id]).
 *
 * Die Antwort enthält die Bankdaten ebenfalls. Scheitert die Mail, steht auf
 * der Seite trotzdem, was zu überweisen ist.
 *
 * Rate-Limit: 5 Bestellungen pro Stunde pro IP.
 */

import { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'
import {
  successResponse,
  errorResponse,
  validationErrorResponse,
  addRateLimitHeaders,
} from '@/lib/api-response'
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit'
import { botGrund } from '@/lib/bot-schutz'
import { prisma } from '@/lib/prisma'
import { resend, DEFAULT_FROM_EMAIL, EMAIL_CONFIG } from '@/lib/resend'
import { KONTO, bestellungAn, gutscheineAktiv } from '@/lib/gutscheine/konto'
import { bestellMail, teamMail } from '@/lib/gutscheine/mail'
import { neueNummer } from '@/lib/gutscheine/nummer'
import { paketFuer } from '@/lib/gutscheine/pakete'
import { bestellungSchema } from '@/lib/gutscheine/validation'

const LIMIT = 5

const antwort = (number: string, tickets: number, priceCent: number) =>
  successResponse({ number, tickets, priceCent, konto: KONTO }, undefined, 201)

export async function POST(request: NextRequest) {
  if (!gutscheineAktiv()) {
    return errorResponse('NOT_AVAILABLE', 'Gutscheine gibt es gerade nicht.', 503)
  }

  const identifier = getClientIdentifier(request)
  const rateLimit = checkRateLimit(identifier, { maxRequests: LIMIT, windowMs: 60 * 60 * 1000 })
  if (!rateLimit.allowed) {
    return addRateLimitHeaders(
      errorResponse(
        'RATE_LIMIT_EXCEEDED',
        'Zu viele Bestellungen. Bitte versuche es später erneut.',
        429
      ),
      LIMIT,
      rateLimit.remaining,
      rateLimit.resetAt
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse('INVALID_JSON', 'Ungültige Anfrage.', 400)
  }

  const validation = bestellungSchema.safeParse(body)
  if (!validation.success) return validationErrorResponse(validation.error)

  const { tickets, buyerName, buyerEmail, locale, fuer, gruss, von } = validation.data
  const paket = paketFuer(tickets)
  if (!paket) return errorResponse('VALIDATION_ERROR', 'Dieses Paket gibt es nicht.', 400)

  // Bots bekommen dieselbe Antwort wie Menschen, aber es entsteht weder eine
  // Bestellung noch eine Mail an ein fremdes Postfach.
  const grund = botGrund(validation.data)
  if (grund) {
    console.warn('[GUTSCHEIN] vermutlich automatisiert, verworfen:', grund)
    return antwort(neueNummer(), paket.tickets, paket.preisCent)
  }

  try {
    const bestellung = await anlegen({
      tickets: paket.tickets,
      priceCent: paket.preisCent,
      buyerName,
      buyerEmail,
      locale,
      recipientName: fuer ?? null,
      greeting: gruss ?? null,
      giverName: von ?? null,
    })

    // Die Bestellung steht. Eine gescheiterte Mail bricht sie nicht ab: Die
    // Bankdaten stehen auch in der Antwort, und das Team sieht die Bestellung
    // im Admin.
    const team = bestellungAn()
    const kaeuferMail = bestellMail(bestellung, KONTO)
    const meldung = teamMail(bestellung, `${EMAIL_CONFIG.BASE_URL}/admin/gutscheine`)
    const ergebnisse = await Promise.allSettled([
      resend.emails.send({
        from: DEFAULT_FROM_EMAIL,
        to: bestellung.buyerEmail,
        replyTo: team,
        ...kaeuferMail,
      }),
      resend.emails.send({
        from: DEFAULT_FROM_EMAIL,
        to: team,
        replyTo: bestellung.buyerEmail,
        ...meldung,
      }),
    ])
    for (const ergebnis of ergebnisse) {
      const fehler = ergebnis.status === 'rejected' ? ergebnis.reason : ergebnis.value.error
      if (fehler) console.error('[GUTSCHEIN] Mail zur Bestellung fehlgeschlagen:', fehler)
    }

    return addRateLimitHeaders(
      antwort(bestellung.number, bestellung.tickets, bestellung.priceCent),
      LIMIT,
      rateLimit.remaining,
      rateLimit.resetAt
    )
  } catch (error) {
    console.error('[GUTSCHEIN] Bestellung fehlgeschlagen:', error)
    return errorResponse(
      'INTERNAL_ERROR',
      'Die Bestellung ließ sich nicht speichern. Bitte versuche es später erneut.',
      500
    )
  }
}

/**
 * Legt die Bestellung mit einer frischen Nummer an. Trifft die Nummer auf
 * eine vorhandene, wird neu gewürfelt statt abgebrochen.
 */
async function anlegen(daten: Omit<Prisma.VoucherOrderCreateInput, 'number'>) {
  for (let versuch = 1; ; versuch++) {
    try {
      return await prisma.voucherOrder.create({ data: { ...daten, number: neueNummer() } })
    } catch (error) {
      const doppelt =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
      if (!doppelt || versuch >= 3) throw error
    }
  }
}
