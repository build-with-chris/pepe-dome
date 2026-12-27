import { timingSafeEqual } from 'crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { erledigeAlles } from '@/lib/buchung/aufgaben'
import { buchungAktiv } from '@/lib/buchung/schalter'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

function erlaubt(request: NextRequest): boolean {
  const geheimnis = process.env.CRON_SECRET
  if (!geheimnis) return process.env.NODE_ENV === 'development'
  const soll = Buffer.from(`Bearer ${geheimnis}`)
  const ist = Buffer.from(request.headers.get('authorization') ?? '')
  return soll.length === ist.length && timingSafeEqual(soll, ist)
}

/** GET /api/cron/buchung, alle 15 Minuten. Was er tut, steht in aufgaben.ts. */
export async function GET(request: NextRequest) {
  if (!erlaubt(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!buchungAktiv()) return NextResponse.json({ ausgeschaltet: true })
  const { ok, bericht } = await erledigeAlles()
  return NextResponse.json({ ok, bericht }, { status: ok ? 200 : 500 })
}
