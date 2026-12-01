import { clerkMiddleware } from '@clerk/nextjs/server'
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server'
import { LOCALES, DEFAULT_LOCALE, matchLocalizedPath, type Locale } from './i18n/config'
import { isProtectedRoute, requiresAuth } from './lib/admin-routes'
import {
  MARKDOWN_QUELLE_HEADER,
  MARKDOWN_ROUTE,
  agentLinkHeader,
  istMarkdownSeite,
  markdownZiel,
} from './lib/agent-discovery'

// ── i18n helpers ────────────────────────────────────────────────────────

/** Reads the preferred locale from `Accept-Language`, falls back to default. */
function detectLocale(req: NextRequest): Locale {
  const header = req.headers.get('accept-language') || ''
  for (const part of header.split(',')) {
    const tag = part.split(';')[0].trim().toLowerCase()
    if (tag.startsWith('de')) return 'de'
    if (tag.startsWith('en')) return 'en'
  }
  return DEFAULT_LOCALE
}

/**
 * Wenn der User auf einen Pfad geht der bereits unter /[lang]/... liegt,
 * aber ohne Locale-Prefix — leiten wir auf die richtige Locale-URL um.
 *
 * Welche Pfade das sind, steht ausschliesslich in LOCALIZED_PATHS
 * (src/i18n/config.ts). Diese Datei hatte die Liste früher ein zweites Mal,
 * und die zwei Fassungen waren nicht deckungsgleich — `/cafe` und `/spenden`
 * fehlten hier und liefen deshalb in einen 404 statt in die Weiterleitung.
 */
function maybeRedirectToLocale(req: NextRequest): NextResponse | null {
  const { pathname } = req.nextUrl
  // Skip already-localized paths
  const firstSegment = pathname.split('/')[1]
  if ((LOCALES as readonly string[]).includes(firstSegment)) return null

  if (matchLocalizedPath(pathname) !== null) {
    const locale = detectLocale(req)
    const url = req.nextUrl.clone()
    url.pathname = pathname === '/' ? `/${locale}` : `/${locale}${pathname}`
    return NextResponse.redirect(url)
  }
  return null
}

// ── KI-Agenten ──────────────────────────────────────────────────────────

/**
 * /de/events.md oder /de/events mit `Accept: text/markdown` → Markdown.
 * Intern umgeschrieben, die Adresse bleibt für den Agenten dieselbe.
 * Hintergrund in src/lib/agent-discovery.ts.
 */
function maybeRewriteToMarkdown(req: NextRequest): NextResponse | null {
  // Der interne HTML-Abruf der Markdown-Route darf nie selbst wieder hier
  // landen, auch nicht über einen Umweg.
  if (req.headers.has(MARKDOWN_QUELLE_HEADER)) return null

  const seite = markdownZiel(req.nextUrl.pathname, req.headers.get('accept'), req.method)
  if (!seite) return null

  const url = req.nextUrl.clone()
  url.pathname = `${MARKDOWN_ROUTE}${seite}`
  return NextResponse.rewrite(url)
}

/** Link-Header auf jeder Seite, die es auch als Markdown gibt. */
function withAgentLinks(req: NextRequest, response: NextResponse) {
  if (istMarkdownSeite(req.nextUrl.pathname)) {
    response.headers.set('Link', agentLinkHeader(req.nextUrl.pathname))
  }
  return response
}

// ── Setup ───────────────────────────────────────────────────────────────

// Set NEXT_PUBLIC_DISABLE_CLERK_IN_DEV=true in .env to browse the frontend without login (avoids JWKS errors)
// This only applies in development; in production Clerk is always enabled.
const skipClerkInDev =
  process.env.NODE_ENV === 'development' &&
  process.env.NEXT_PUBLIC_DISABLE_CLERK_IN_DEV === 'true'

/**
 * Content-Security-Policy — bewusst ohne script-src.
 *
 * Eine Einschränkung von script-src wäre der stärkste Schutz, bräuchte aber
 * Nonces für die Inline-Skripte von Next selbst plus eine vollständige Liste
 * aller Fremdquellen (Clerk, Analytics, eingebettete Inhalte). Ein Fehler darin
 * legt die Seite still lahm: Skripte werden blockiert, die Seite bleibt weiß.
 * Das gehört einmal im Report-Only-Modus beobachtet, bevor es scharf geschaltet
 * wird — Anleitung dazu in SECURITY.md.
 *
 * Die Direktiven hier schränken kein einziges Skript ein und können deshalb
 * nichts kaputtmachen, blockieren aber echte Angriffswege:
 *
 *   base-uri     Ohne das kann ein eingeschleustes <base href="//evil.tld">
 *                sämtliche relativen Skriptpfade der Seite umbiegen. Aus einer
 *                kleinen HTML-Injection wird so die Übernahme der ganzen Seite.
 *   form-action  Verhindert, dass ein eingeschleustes Formular Eingaben an
 *                einen fremden Server schickt.
 *   object-src   <object> und <embed> sind ein alter, immer noch funktionierender
 *                Weg, aktive Inhalte einzubetten. Hier braucht sie niemand.
 *   frame-ancestors  Der moderne Ersatz für X-Frame-Options gegen Clickjacking.
 *                X-Frame-Options bleibt zusätzlich stehen, für ältere Browser.
 */
const CONTENT_SECURITY_POLICY = [
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  'upgrade-insecure-requests',
].join('; ')

function applySecurityHeaders(response: NextResponse) {
  response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  response.headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY)

  // HSTS: Der Browser merkt sich für ein Jahr, diese Domain nur noch über
  // HTTPS aufzurufen. Das schliesst das Zeitfenster beim allerersten Aufruf
  // über http://, in dem ein Angreifer im selben Netz die Verbindung umbiegen
  // kann, bevor die Weiterleitung auf HTTPS greift.
  //
  // Bewusst ohne "preload": Ein Preload-Eintrag ist in Browsern fest verdrahtet
  // und nur über Monate wieder loszuwerden. Diese Entscheidung soll bewusst
  // fallen, nicht als Nebenwirkung eines Sicherheitsupdates.
  //
  // Nur in Produktion — sonst zwingt der Browser auch localhost auf HTTPS und
  // die lokale Entwicklung wird unbenutzbar.
  if (process.env.NODE_ENV === 'production') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    )
  }

  return response
}

/**
 * Jede Antwort geht durch applySecurityHeaders, auch die vorzeitigen.
 *
 * Vorher trugen nur die durchgereichten Antworten die Header. Locale-Redirects
 * und der Sign-in-Redirect gingen ohne CSP und ohne HSTS hinaus — also
 * ausgerechnet die allererste Antwort, die ein Besucher bekommt. Genau dort
 * ist HSTS am wichtigsten, weil es das Zeitfenster vor dem Wechsel auf HTTPS
 * schliesst.
 */
/** Der öffentliche Weg: Sprache, Markdown für Agenten, Sicherheitskopfzeilen. Kein Clerk. */
function oeffentlich(req: NextRequest) {
  const redirect = maybeRedirectToLocale(req)
  if (redirect) return applySecurityHeaders(redirect)
  const markdown = maybeRewriteToMarkdown(req)
  if (markdown) return applySecurityHeaders(markdown)
  return applySecurityHeaders(withAgentLinks(req, NextResponse.next()))
}

/** Der geschützte Weg: alles von oben, davor der Login-Check. */
const geschuetzt = clerkMiddleware(async (auth, req) => {
  // Locale-Redirect zuerst — vor Auth-Check, damit auch nicht-eingeloggte
  // User direkt auf die richtige Sprache landen
  const redirect = maybeRedirectToLocale(req)
  if (redirect) return applySecurityHeaders(redirect)

  if (requiresAuth(req)) {
    const { userId } = await auth()
    if (!userId) {
      // API routes: return 401 instead of redirect
      if (req.nextUrl.pathname.startsWith('/api/')) {
        return applySecurityHeaders(
          NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        )
      }
      const signInUrl = new URL('/admin/sign-in', req.url)
      signInUrl.searchParams.set('redirect_url', req.url)
      return applySecurityHeaders(NextResponse.redirect(signInUrl))
    }
  }

  return applySecurityHeaders(NextResponse.next())
})

/**
 * Clerk läuft nur dort, wo es gebraucht wird.
 *
 * Vorher lief clerkMiddleware über den Matcher unten auf praktisch jeder
 * Seite, auch auf der Startseite und jeder Eventseite. Gebraucht wird es aber
 * nur unter /admin und /api/admin.
 *
 * Sichtbar wurde das an einem Fehler: Neun Browser tragen noch ein
 * Sitzungscookie einer früheren Clerk-Instanz mit sich. Deren Token ist mit
 * ins_36NOB… signiert, geprüft wird gegen ins_3BUcX…, der Handshake scheitert.
 * Weil die Middleware überall lief, passierte das auf jeder einzelnen
 * Unterseite: 41 Fehlerzeilen in 18 Tagen, ausgelöst von Besuchern, die mit
 * Login nichts zu tun haben. Die Seiten kamen trotzdem an, es war Lärm — aber
 * eben auch bei jedem Aufruf ein Umweg über einen Drittanbieter.
 *
 * Am Schutz ändert das nichts. Die Entscheidung trifft weiterhin
 * isProtectedRoute in src/lib/admin-routes.ts, dieselbe Deny-by-default-Regel
 * wie vorher. Der Schnitt liegt bewusst auf isProtectedRoute und nicht auf
 * requiresAuth: Die Anmeldeseiten sind zwar ohne Login erreichbar, brauchen
 * Clerk aber sehr wohl, sonst kommt niemand mehr durch den Login.
 */
export default function middleware(req: NextRequest, event: NextFetchEvent) {
  if (skipClerkInDev || !isProtectedRoute(req)) return oeffentlich(req)
  // Das Event muss weitergereicht werden, nicht erfunden: Clerk hängt daran
  // seine Hintergrundarbeit (waitUntil), etwa das Nachladen der Schlüssel.
  return geschuetzt(req, event)
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
