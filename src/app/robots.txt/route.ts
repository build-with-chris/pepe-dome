/**
 * robots.txt
 *
 * Als Route statt als src/app/robots.ts, weil das Metadaten-Format von Next
 * nur User-Agent, Allow, Disallow, Sitemap und Host kennt. Content-Signal
 * liesse sich dort nicht eintragen.
 *
 * Die Newsletter-Servicepfade liegen unter /de/... bzw. /en/..., nicht direkt
 * unter /newsletter/... — die alte Regel `/newsletter/unsubscribed` traf
 * deshalb keine einzige echte URL. Mit dem `*`-Wildcard greifen beide Sprachen.
 *
 * Diese Seiten tragen zusätzlich `robots: noindex` in ihren Metadaten. robots.txt
 * verhindert das Crawlen, noindex das Indexieren — beides zusammen, weil eine
 * Seite, die nur per robots.txt gesperrt ist, trotzdem als URL-only-Treffer in
 * den Suchergebnissen landen kann.
 *
 * /api/events ist die einzige öffentliche Schnittstelle und steht im
 * API-Katalog (/.well-known/api-catalog). Sie ist deshalb ausdrücklich
 * erlaubt. Die längere Regel gewinnt (RFC 9309), der Rest von /api/ bleibt
 * gesperrt.
 */

import { SITE_URL } from '@/lib/seo'
import { CONTENT_SIGNAL } from '@/lib/agent-discovery'

export const dynamic = 'force-static'

const ALLOW = ['/', '/api/events']

// Gilt für alle Bots und wird für die KI-Crawler wörtlich wiederholt.
const DISALLOW = [
  '/admin/',
  '/api/',
  '/*/newsletter/confirm',
  '/*/newsletter/unsubscribe',
  '/*/newsletter/unsubscribed',
]

// Grosse KI-Crawler ausdrücklich benennen. Über `*` sind sie ohnehin erlaubt;
// der eigene Eintrag macht die Absicht sichtbar und verhindert, dass ein später
// ergänztes generelles Verbot sie versehentlich mit aussperrt.
//
// Content-Signal steht in jeder Gruppe einzeln. Ein Crawler liest nur die
// Gruppe, die zu ihm passt, und sähe ein Signal unter `*` sonst nicht.
const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-Web',
  'Google-Extended',
  'PerplexityBot',
  'CCBot',
  'Applebot-Extended',
]

function gruppe(userAgent: string): string {
  return [
    `User-Agent: ${userAgent}`,
    `Content-Signal: ${CONTENT_SIGNAL}`,
    ...ALLOW.map((pfad) => `Allow: ${pfad}`),
    ...DISALLOW.map((pfad) => `Disallow: ${pfad}`),
  ].join('\n')
}

export function GET() {
  const text = [
    ...['*', ...AI_CRAWLERS].map(gruppe),
    `Host: ${SITE_URL}`,
    `Sitemap: ${SITE_URL}/sitemap.xml`,
  ].join('\n\n')

  return new Response(`${text}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
