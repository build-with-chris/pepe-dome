/**
 * Wie KI-Agenten an die Inhalte der Seite kommen
 *
 * Ein Agent, der für jemanden nachschaut, was im Dome läuft, kann das HTML
 * lesen. Er kommt aber schneller und mit weniger Fehlern ans Ziel, wenn er
 * dieselbe Seite als Markdown bekommt: ohne Navigation, Partikel, Formulare
 * und Einwilligungsbanner, nur der Inhalt.
 *
 * Zwei Wege führen zur Markdown-Fassung einer Seite:
 *
 *   /de/events.md                          eigene Adresse, steht in der llms.txt
 *   /de/events mit Accept: text/markdown   dieselbe Adresse, andere Darstellung
 *
 * Beide schreibt die Middleware auf /api/markdown/de/events um. Dort wird die
 * fertige HTML-Seite geholt und umgewandelt (src/lib/agent-markdown.ts). So
 * gibt es keinen zweiten Satz Texte, der neben der Seite gepflegt werden muss.
 *
 * Diese Datei läuft in der Middleware, also auf der Edge. Sie darf deshalb
 * nichts importieren, was einen HTML-Parser oder Prisma mitzieht.
 */

import { LOCALES, matchLocalizedPath } from '@/i18n/config'

/**
 * Was die Seite KI-Anbietern erlaubt, als Content-Signal in der robots.txt
 * und als Header auf jeder Markdown-Antwort.
 *
 *   search=yes    in Suchergebnissen auftauchen
 *   ai-input=yes  als Quelle für KI-Antworten dienen
 *   ai-train=no   nicht zum Trainieren von Modellen verwendet werden
 *
 * Am 01.12.2026 so entschieden. Content-Signal ist eine erklärte Präferenz,
 * keine Sperre: Ein Crawler, der sich nicht daran hält, wird davon nicht
 * aufgehalten.
 */
export const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=no'

/** Wohin die Middleware Markdown-Anfragen intern umschreibt. */
export const MARKDOWN_ROUTE = '/api/markdown'

/** Diese Header-Markierung trägt der interne Abruf der HTML-Seite. */
export const MARKDOWN_QUELLE_HEADER = 'x-agent-markdown-quelle'

/**
 * Servicepfade, die es als Markdown nicht gibt. Sie stehen auch in der
 * robots.txt unter Disallow und tragen noindex, für Agenten sind sie wertlos.
 */
const AUSGENOMMEN = /^\/newsletter\/(confirm|unsubscribe|unsubscribed)(\/|$)/

/**
 * Gibt es diese Seite als Markdown?
 *
 * '/de'                      → ja (Startseite)
 * '/en/events/holi-poldini'  → ja
 * '/de/newsletter/confirm'   → nein
 * '/admin', '/fr/events'     → nein
 */
export function istMarkdownSeite(pathname: string): boolean {
  const [, lang, ...rest] = pathname.split('/')
  if (!(LOCALES as readonly string[]).includes(lang)) return false
  const unterpfad = rest.length === 0 ? '/' : `/${rest.join('/')}`
  if (unterpfad !== '/' && unterpfad.endsWith('/')) return false
  if (AUSGENOMMEN.test(unterpfad)) return false
  return matchLocalizedPath(unterpfad) !== null
}

/** '/de' → '/de.md', '/de/events' → '/de/events.md' */
export function markdownPfad(seitenPfad: string): string {
  return `${seitenPfad}.md`
}

/**
 * Zieht der Absender Markdown dem HTML vor?
 *
 * Browser schicken etwas wie `text/html,…,*\/*;q=0.8` und bekommen weiter
 * HTML. Ein Agent mit `text/markdown` oder `text/markdown, text/html;q=0.9`
 * bekommt Markdown. Der Platzhalter `*\/*` zählt bewusst nicht: Sonst bekäme
 * jedes Werkzeug, das ohne genauen Wunsch anfragt, plötzlich Markdown.
 */
export function bevorzugtMarkdown(accept: string | null): boolean {
  if (!accept) return false
  let markdown = 0
  let html = 0
  for (const teil of accept.split(',')) {
    const [typ, ...parameter] = teil.split(';').map((s) => s.trim().toLowerCase())
    const q = parameter.find((p) => p.startsWith('q='))
    const gewicht = q === undefined ? 1 : Number(q.slice(2))
    if (!Number.isFinite(gewicht)) continue
    if (typ === 'text/markdown') markdown = Math.max(markdown, gewicht)
    if (typ === 'text/html') html = Math.max(html, gewicht)
  }
  return markdown > 0 && markdown >= html
}

/**
 * Auf welche Seite zielt eine Markdown-Anfrage, oder ist es keine?
 *
 * Liefert den Pfad der HTML-Seite, deren Markdown-Fassung gefragt ist.
 */
export function markdownZiel(
  pathname: string,
  accept: string | null,
  methode: string
): string | null {
  if (methode !== 'GET' && methode !== 'HEAD') return null

  if (pathname.endsWith('.md')) {
    const seite = pathname.slice(0, -'.md'.length)
    return istMarkdownSeite(seite) ? seite : null
  }

  return bevorzugtMarkdown(accept) && istMarkdownSeite(pathname) ? pathname : null
}

/**
 * Link-Header (RFC 8288) für eine HTML-Seite.
 *
 * Er sagt einem Agenten schon beim ersten Abruf, wo es dieselbe Seite als
 * Markdown gibt und wo die maschinenlesbaren Schnittstellen beschrieben sind,
 * ohne dass er das HTML durchsuchen muss.
 */
export function agentLinkHeader(seitenPfad: string): string {
  return [
    `<${markdownPfad(seitenPfad)}>; rel="alternate"; type="text/markdown"`,
    '</.well-known/api-catalog>; rel="api-catalog"',
  ].join(', ')
}
