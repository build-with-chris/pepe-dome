import { NextRequest, NextResponse } from 'next/server'
import { requireApiRole } from '@/lib/roles.server'
import { ROLES } from '@/lib/roles'
import prisma from '@/lib/prisma'
import { sortByEventStart } from '@/lib/event-time'
import { istTag, wochenbildFilter, type WochenbildTermin } from '@/lib/wochenbild/termine'
import { BILD_BREITE, FOTO_HOEHE, zeichneWochenbild } from '@/lib/wochenbild/bild'

export const runtime = 'nodejs'

/**
 * Foto über die vorhandene Newsletter-Bildroute holen.
 *
 * Die prüft die Herkunft, schneidet zu und liefert immer JPEG. Klappt es
 * nicht, kommt null zurück und das Bild nimmt das Dome-Foto. Ein fehlendes
 * Eventfoto soll nicht das ganze Wochenbild verhindern.
 */
async function ladeFoto(origin: string, src: string): Promise<Buffer | null> {
  const url = new URL('/api/newsletter-image', origin)
  url.searchParams.set('src', src)
  url.searchParams.set('w', String(BILD_BREITE))
  url.searchParams.set('ratio', `${BILD_BREITE}:${FOTO_HOEHE}`)

  try {
    const antwort = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!antwort.ok || !antwort.headers.get('content-type')?.startsWith('image/jpeg')) {
      console.error('[wochenbild] Foto nicht geladen:', src, antwort.status)
      return null
    }
    return Buffer.from(await antwort.arrayBuffer())
  } catch (error) {
    console.error('[wochenbild] Foto nicht geladen:', src, error)
    return null
  }
}

/** GET /api/admin/wochenbild/bild?start=JJJJ-MM-TT&ids=a,b liefert das PNG. */
export async function GET(request: NextRequest) {
  const guard = await requireApiRole(ROLES.VIEWER)
  if (guard.response) return guard.response

  const start = request.nextUrl.searchParams.get('start')
  const ids = (request.nextUrl.searchParams.get('ids') ?? '').split(',').filter(Boolean)
  if (!istTag(start) || ids.length === 0) {
    return NextResponse.json({ error: 'Startdatum oder Termine fehlen' }, { status: 400 })
  }

  // Der Filter gilt auch hier. Sonst ließe sich über eine id ein Entwurf oder
  // eine geschlossene Veranstaltung ins Bild holen.
  const gefunden: WochenbildTermin[] = await prisma.event.findMany({
    where: { AND: [{ id: { in: ids } }, wochenbildFilter(start)] },
    orderBy: { date: 'asc' },
  })
  const termine = sortByEventStart(gefunden)
  if (termine.length === 0) {
    return NextResponse.json({ error: 'Keine Termine gefunden' }, { status: 404 })
  }

  const fotoSrc = termine.find((termin) => termin.imageUrl?.trim())?.imageUrl?.trim()
  const foto = fotoSrc ? await ladeFoto(request.nextUrl.origin, fotoSrc) : null

  const bild = await zeichneWochenbild(termine, start, foto)
  // Erst fertig zeichnen: ImageResponse streamt, ein Fehler käme sonst als
  // leeres Bild mit Status 200 an.
  const png = await bild.arrayBuffer()

  return new Response(png, {
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': `inline; filename="pepe-dome-${start}.png"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
