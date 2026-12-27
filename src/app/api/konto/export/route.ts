import { exportiereDaten } from '@/lib/buchung/konto'
import { brauchtKunde } from '@/lib/buchung/kunden-auth'
import { route } from '@/lib/buchung/route'

/** GET: alle eigenen Daten als JSON-Datei. */
export const GET = route(async () => {
  const daten = await exportiereDaten((await brauchtKunde()).id)
  return new Response(JSON.stringify(daten, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="pepe-dome-meine-daten.json"',
      'Cache-Control': 'private, no-store',
    },
  })
})
