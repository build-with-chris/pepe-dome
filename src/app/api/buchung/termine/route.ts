import { BuchungsFehler } from '@/lib/buchung/fehler'
import { ladeKursplan } from '@/lib/buchung/kursplan'
import { route } from '@/lib/buchung/route'
import { berlinZuUtc, plusTage } from '@/lib/buchung/zeit'

export const dynamic = 'force-dynamic'

/** GET /api/buchung/termine?von=YYYY-MM-DD&tage=7 */
export const GET = route(async (request) => {
  const von = request.nextUrl.searchParams.get('von') ?? ''
  const tage = Number(request.nextUrl.searchParams.get('tage') ?? 7)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(von) || Number.isNaN(Date.parse(von)) || !(tage >= 1 && tage <= 62)) {
    throw new BuchungsFehler('EINGABE')
  }
  return ladeKursplan(berlinZuUtc(von, '00:00'), berlinZuUtc(plusTage(von, Math.floor(tage)), '00:00'))
})
