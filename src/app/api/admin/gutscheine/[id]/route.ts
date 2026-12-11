/**
 * Statuswechsel einer Gutschein-Bestellung.
 * PATCH /api/admin/gutscheine/[id] mit { aktion }
 *
 * - `bezahlt`: Zahlung ist eingegangen. Der Gutschein wird gezeichnet und per
 *   Mail verschickt. Nur `super_admin`, denn wer das klickt, gibt einen
 *   Gutschein mit Geldwert heraus.
 * - `erneut-senden`: Mail mit dem PDF noch einmal schicken. Nur `super_admin`.
 * - `storniert`: Bestellung aussortieren, weil sie nie bezahlt oder nach der
 *   Zahlung widerrufen wurde. Der Gutschein gilt danach nicht mehr. Das Geld
 *   überweist das Team von Hand zurück. Nur `super_admin`.
 * - `eingeloest`: An der Abendkasse gegen Tickets getauscht. Ab `editor`.
 *
 * Jeder Wechsel ist eine bedingte Änderung auf den erwarteten Ausgangsstatus.
 * Zwei Leute, die gleichzeitig klicken, können einen Gutschein so weder
 * zweimal einlösen noch zweimal verschicken.
 */

import { NextRequest, NextResponse } from 'next/server'
import type { VoucherOrder } from '@prisma/client'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import prisma from '@/lib/prisma'
import { resend, DEFAULT_FROM_EMAIL } from '@/lib/resend'
import { bestellungAn } from '@/lib/gutscheine/konto'
import { gutscheinMail } from '@/lib/gutscheine/mail'
import { gueltigBis } from '@/lib/gutscheine/pakete'
import { gutscheinDaten, pdfDateiname, renderGutscheinPdf } from '@/lib/gutscheine/pdf'
import { aktionSchema } from '@/lib/gutscheine/validation'

const fehler = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return fehler('Ungültiges JSON', 400)
  }
  const parsed = aktionSchema.safeParse(body)
  // Die Rolle hängt an der Aktion. Ohne gültige Aktion gilt die strengere.
  const aktion = parsed.success ? parsed.data.aktion : null

  const guard = await requireApiRole(aktion === 'eingeloest' ? ROLES.EDITOR : ROLES.SUPER_ADMIN)
  if (guard.response) return guard.response
  if (!aktion) return fehler('Unbekannte Aktion', 400)

  const { id } = await params
  const bestellung = await prisma.voucherOrder.findUnique({ where: { id } })
  if (!bestellung) return fehler('Bestellung nicht gefunden', 404)

  const jetzt = new Date()

  if (aktion === 'eingeloest') {
    const { count } = await prisma.voucherOrder.updateMany({
      where: { id, status: 'BEZAHLT' },
      data: { status: 'EINGELOEST', redeemedAt: jetzt, redeemedBy: guard.userId },
    })
    if (count === 0) {
      return fehler(
        bestellung.status === 'EINGELOEST'
          ? 'Dieser Gutschein wurde schon eingelöst.'
          : 'Dieser Gutschein ist nicht bezahlt und kann nicht eingelöst werden.',
        409
      )
    }
    return aktuell(id)
  }

  if (aktion === 'storniert') {
    const { count } = await prisma.voucherOrder.updateMany({
      where: { id, status: { in: ['BESTELLT', 'BEZAHLT'] } },
      data: { status: 'STORNIERT' },
    })
    if (count === 0) {
      return fehler('Eingelöste oder schon stornierte Gutscheine lassen sich nicht stornieren.', 409)
    }
    return aktuell(id)
  }

  if (aktion === 'bezahlt') {
    const { count } = await prisma.voucherOrder.updateMany({
      where: { id, status: 'BESTELLT' },
      data: {
        status: 'BEZAHLT',
        paidAt: jetzt,
        paidBy: guard.userId,
        validUntil: gueltigBis(jetzt),
      },
    })
    if (count === 0) return fehler('Diese Bestellung wartet nicht mehr auf eine Zahlung.', 409)
  } else if (bestellung.status !== 'BEZAHLT') {
    return fehler('Nur ein bezahlter, offener Gutschein lässt sich erneut senden.', 409)
  }

  // Ab hier ist die Bestellung bezahlt. Scheitert der Versand, bleibt sie es:
  // Die Liste zeigt dann „Mail offen“, und „Erneut senden“ holt es nach.
  const bezahlt = await prisma.voucherOrder.findUnique({ where: { id } })
  if (!bezahlt) return fehler('Bestellung nicht gefunden', 404)

  const mailFehler = await verschicken(bezahlt)
  if (mailFehler) {
    console.error('[GUTSCHEIN] Versand fehlgeschlagen:', mailFehler)
    return NextResponse.json({ bestellung: bezahlt, mailFehler })
  }

  const verschickt = await prisma.voucherOrder.update({
    where: { id },
    data: { voucherSentAt: new Date() },
  })
  return NextResponse.json({ bestellung: verschickt })
}

async function aktuell(id: string) {
  const bestellung = await prisma.voucherOrder.findUnique({ where: { id } })
  return NextResponse.json({ bestellung })
}

/** Zeichnet das PDF und schickt es raus. Gibt die Fehlerursache zurück, sonst null. */
async function verschicken(bestellung: VoucherOrder): Promise<string | null> {
  try {
    const pdf = await renderGutscheinPdf(gutscheinDaten(bestellung))
    const { error } = await resend.emails.send({
      from: DEFAULT_FROM_EMAIL,
      to: bestellung.buyerEmail,
      replyTo: bestellungAn(),
      ...gutscheinMail(bestellung),
      attachments: [{ filename: pdfDateiname(bestellung.number), content: pdf }],
    })
    return error ? error.message : null
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}
