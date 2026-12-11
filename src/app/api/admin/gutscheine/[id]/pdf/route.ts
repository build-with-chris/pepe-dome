/**
 * Gutschein-PDF zum Ansehen oder Ausdrucken. Ab `editor`.
 *
 * Nur für bezahlte Bestellungen: Vor dem Zahlungseingang gibt es keinen
 * Gutschein, auch nicht zur Ansicht.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import prisma from '@/lib/prisma'
import { gutscheinDaten, pdfDateiname, renderGutscheinPdf } from '@/lib/gutscheine/pdf'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await requireApiRole(ROLES.EDITOR)
  if (guard.response) return guard.response

  const { id } = await params
  const bestellung = await prisma.voucherOrder.findUnique({ where: { id } })
  if (!bestellung) {
    return NextResponse.json({ error: 'Bestellung nicht gefunden' }, { status: 404 })
  }
  if (bestellung.status !== 'BEZAHLT' && bestellung.status !== 'EINGELOEST') {
    return NextResponse.json(
      { error: 'Für diese Bestellung gibt es noch keinen Gutschein.' },
      { status: 409 }
    )
  }

  try {
    const pdf = await renderGutscheinPdf(gutscheinDaten(bestellung))
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${pdfDateiname(bestellung.number)}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    console.error('[GUTSCHEIN] PDF fehlgeschlagen:', error)
    // Die Ursache geht mit zurück, wie bei den Verträgen: Ein Fehler, der nur
    // auf Vercel auftritt, lässt sich sonst von außen nicht einordnen.
    return NextResponse.json(
      {
        error: 'Das PDF ließ sich nicht erzeugen.',
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}
