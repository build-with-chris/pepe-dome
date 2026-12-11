/**
 * Gutschein-Bestellungen auflisten.
 *
 * Ab `editor`: Wer an der Abendkasse steht, muss nachsehen können, ob eine
 * Nummer echt und noch offen ist. Die Liste enthält Namen und Mailadressen
 * der Käufer:innen, deshalb sieht sie ein Viewer nicht.
 */

import { NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import prisma from '@/lib/prisma'

export async function GET() {
  const guard = await requireApiRole(ROLES.EDITOR)
  if (guard.response) return guard.response

  const bestellungen = await prisma.voucherOrder.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      number: true,
      status: true,
      tickets: true,
      priceCent: true,
      buyerName: true,
      buyerEmail: true,
      recipientName: true,
      validUntil: true,
      paidAt: true,
      voucherSentAt: true,
      redeemedAt: true,
      createdAt: true,
    },
  })

  return NextResponse.json({ bestellungen })
}
