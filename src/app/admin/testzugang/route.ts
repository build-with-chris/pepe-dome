/**
 * Rolle fuer den lokalen Testzugang waehlen oder ablegen.
 *
 * POST mit `rolle` setzt das Cookie und fuehrt ins Panel. POST ohne gueltige
 * Rolle loescht es und fuehrt zurueck zur Anmeldeseite. Das ist das Abmelden.
 *
 * Ausserhalb des lokalen Testzugangs antwortet die Route mit 404 und setzt
 * nichts. In Produktion kommt ohnehin nur hierher, wer bei Clerk angemeldet
 * ist, und das Cookie liest dort niemand.
 *
 * Bedingungen und Begruendung: src/lib/lokaler-testzugang.ts
 */

import { NextResponse, type NextRequest } from 'next/server'
import { TESTZUGANG_COOKIE, testzugangAktiv } from '@/lib/lokaler-testzugang'
import { isAssignableRole } from '@/lib/roles'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  if (!testzugangAktiv()) {
    return new NextResponse(null, { status: 404 })
  }

  const rolle = (await req.formData()).get('rolle')

  if (!isAssignableRole(rolle)) {
    const response = NextResponse.redirect(new URL('/admin/sign-in', req.url), 303)
    response.cookies.delete(TESTZUGANG_COOKIE)
    return response
  }

  const response = NextResponse.redirect(new URL('/admin', req.url), 303)
  response.cookies.set(TESTZUGANG_COOKIE, rolle, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
  })
  return response
}
