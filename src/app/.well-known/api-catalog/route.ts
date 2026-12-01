/**
 * API-Katalog nach RFC 9727
 *
 * Sagt Agenten, welche maschinenlesbaren Schnittstellen es gibt und wo sie
 * beschrieben sind. Öffentlich ist genau eine: /api/events, dieselbe, mit der
 * die Eventseite beim Monatswechsel nachlädt. Alles unter /api/admin bleibt
 * hinter dem Login und gehört nicht hierher.
 *
 * Verlinkt im Link-Header jeder Seite (src/lib/agent-discovery.ts).
 */

import { SITE_URL } from '@/lib/seo'

export const dynamic = 'force-static'

export function GET() {
  const katalog = {
    linkset: [
      {
        anchor: `${SITE_URL}/api/events`,
        'service-desc': [
          {
            href: `${SITE_URL}/openapi.json`,
            type: 'application/vnd.oai.openapi+json;version=3.1',
          },
        ],
        'service-doc': [{ href: `${SITE_URL}/llms.txt`, type: 'text/markdown' }],
      },
    ],
  }

  return new Response(JSON.stringify(katalog, null, 2), {
    headers: {
      'Content-Type': 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"',
      'Access-Control-Allow-Origin': '*',
    },
  })
}
