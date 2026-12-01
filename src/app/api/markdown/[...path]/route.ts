/**
 * Markdown-Fassung einer öffentlichen Seite
 *
 * Wird nicht direkt verlinkt. Die Middleware schreibt /de/events.md und
 * /de/events mit `Accept: text/markdown` hierher um (src/lib/agent-discovery.ts).
 *
 * Die Route holt die HTML-Seite über HTTP, so wie ein Besucher sie bekäme,
 * und wandelt sie um. Seiten mit ISR kommen dabei aus dem Zwischenspeicher,
 * der Umweg kostet also kaum etwas. Und es bleibt bei einer einzigen Quelle
 * für jeden Text.
 */

import type { NextRequest } from 'next/server'
import { SITE_URL } from '@/lib/seo'
import {
  CONTENT_SIGNAL,
  MARKDOWN_QUELLE_HEADER,
  istMarkdownSeite,
} from '@/lib/agent-discovery'
import { geschaetzteTokens, htmlZuMarkdown } from '@/lib/agent-markdown'

export const dynamic = 'force-dynamic'

/**
 * Bei wem die HTML-Seite abgeholt wird.
 *
 * Der eigene Host, aber nur, wenn er bekannt ist. Sonst könnte jemand mit
 * einem gefälschten Host-Header den Server dazu bringen, eine fremde Seite
 * abzurufen. Unbekannt heisst: die Produktionsadresse.
 */
function quellUrsprung(req: NextRequest): string {
  const bekannt = new Set(
    [
      new URL(SITE_URL).host,
      'pepe-dome.de',
      process.env.VERCEL_URL,
      process.env.VERCEL_BRANCH_URL,
      process.env.VERCEL_PROJECT_PRODUCTION_URL,
    ].filter(Boolean)
  )
  const { host, hostname, origin } = req.nextUrl
  if (bekannt.has(host)) return origin
  if (hostname === 'localhost' || hostname === '127.0.0.1') return origin
  return SITE_URL
}

function textAntwort(status: number, text: string) {
  return new Response(text, {
    status,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      Vary: 'Accept',
      'Cache-Control': 'no-store',
    },
  })
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params
  const seitenPfad = `/${path.map(encodeURIComponent).join('/')}`
  if (!istMarkdownSeite(seitenPfad)) {
    return textAntwort(404, '# Nicht gefunden\n\nFür diese Adresse gibt es keine Markdown-Fassung.\n')
  }

  const quelle = new URL(seitenPfad + req.nextUrl.search, quellUrsprung(req))

  const headers: Record<string, string> = {
    Accept: 'text/html',
    [MARKDOWN_QUELLE_HEADER]: '1',
  }
  // Vorschau-Deployments stehen hinter dem Vercel-Passwortschutz. Ohne den
  // Bypass bekäme der interne Abruf dort nur die Anmeldeseite.
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
  if (bypass) headers['x-vercel-protection-bypass'] = bypass

  let antwort: Response
  try {
    antwort = await fetch(quelle, { headers, redirect: 'manual', cache: 'no-store' })
  } catch (error) {
    console.error('[api/markdown] HTML-Abruf fehlgeschlagen', {
      quelle: quelle.toString(),
      message: error instanceof Error ? error.message : String(error),
    })
    return textAntwort(502, '# Fehler\n\nDie Seite konnte gerade nicht geladen werden.\n')
  }

  if (antwort.status === 404) {
    return textAntwort(404, '# Nicht gefunden\n\nDiese Seite gibt es nicht.\n')
  }
  if (antwort.status !== 200) {
    console.error('[api/markdown] unerwarteter Status beim HTML-Abruf', {
      quelle: quelle.toString(),
      status: antwort.status,
    })
    return textAntwort(502, '# Fehler\n\nDie Seite konnte gerade nicht geladen werden.\n')
  }

  const { markdown, canonical } = htmlZuMarkdown(await antwort.text(), quelle.toString())

  return new Response(markdown, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      // Dieselbe Adresse liefert je nach Accept HTML oder Markdown. Ohne
      // Vary könnte ein Zwischenspeicher dem nächsten Besucher das Falsche
      // geben.
      Vary: 'Accept',
      // Suchmaschinen sollen die HTML-Seite indexieren, nicht diese Fassung.
      Link: `<${canonical}>; rel="canonical"`,
      'Content-Signal': CONTENT_SIGNAL,
      'x-markdown-tokens': String(geschaetzteTokens(markdown)),
      // Wie die ISR-Seiten: höchstens eine Minute alt, danach im Hintergrund
      // erneuert.
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
    },
  })
}
