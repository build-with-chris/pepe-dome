/**
 * Newsletter-Gutscheine an der Abendkasse: Code prüfen und einlösen.
 *
 * Ab `editor`, wie das Einlösen gekaufter Gutscheine. Zurück kommt nur der
 * Stand des Codes, nie die Adresse dahinter. Die braucht die Kasse nicht.
 */

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import { loeseCodeEin, pruefeCode } from '@/lib/willkommensgutschein'

const eingabe = z.object({ code: z.string().trim().min(1).max(40), einloesen: z.boolean() })

export async function POST(request: NextRequest) {
  const guard = await requireApiRole(ROLES.EDITOR)
  if (guard.response) return guard.response

  const parsed = eingabe.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Bitte einen Code eingeben.' }, { status: 400 })
  const { code, einloesen } = parsed.data

  const geklappt = einloesen && (await loeseCodeEin(code, guard.userId))
  const stand = await pruefeCode(code)
  if (einloesen && !geklappt) {
    return NextResponse.json({ error: 'Dieser Code lässt sich nicht mehr einlösen.', stand }, { status: 409 })
  }
  return NextResponse.json({ stand })
}
