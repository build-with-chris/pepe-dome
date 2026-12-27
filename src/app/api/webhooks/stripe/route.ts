import { NextResponse, type NextRequest } from 'next/server'
import type Stripe from 'stripe'
import { verschickeGleich } from '@/lib/buchung/route'
import { stripeBereit } from '@/lib/buchung/schalter'
import { stripeClient } from '@/lib/buchung/stripe-client'
import { nimmEreignisAn } from '@/lib/buchung/stripe-ereignisse'

/**
 * POST /api/webhooks/stripe
 *
 * Läuft auch bei ausgeschaltetem BUCHUNG_AKTIV weiter: Wer schon bezahlt hat,
 * muss sein Ergebnis bekommen. Bei einem Fehler antwortet die Route mit 500,
 * dann stellt Stripe die Meldung später noch einmal zu.
 */
export async function POST(request: NextRequest) {
  if (!stripeBereit()) return NextResponse.json({ error: 'Nicht eingerichtet' }, { status: 503 })
  let ereignis: Stripe.Event
  try {
    ereignis = stripeClient().webhooks.constructEvent(
      await request.text(),
      request.headers.get('stripe-signature') ?? '',
      process.env.STRIPE_WEBHOOK_SECRET!.trim()
    )
  } catch {
    return NextResponse.json({ error: 'Ungültige Signatur' }, { status: 400 })
  }
  try {
    const ergebnis = await nimmEreignisAn(ereignis)
    verschickeGleich()
    return NextResponse.json({ ergebnis })
  } catch (e) {
    console.error(`[buchung] Stripe-Ereignis ${ereignis.id} (${ereignis.type}):`, e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'Verarbeitung fehlgeschlagen' }, { status: 500 })
  }
}
