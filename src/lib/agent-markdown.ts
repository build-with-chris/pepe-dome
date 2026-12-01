/**
 * Fertige HTML-Seite → Markdown für KI-Agenten
 *
 * Umgewandelt wird nur der Inhalt von <main>. Navigation, Fusszeile,
 * Partikel und Einwilligungsbanner liegen ausserhalb (SiteDocument.tsx) und
 * fallen damit von selbst weg. Innerhalb von <main> fliegt raus, was ein
 * Agent nicht lesen kann oder nicht braucht: Skripte, Formulare, Knöpfe,
 * Videos, dekorative Bilder.
 *
 * Alle Links und Bildadressen werden absolut. Ein Agent, der die Antwort
 * weiterreicht oder zitiert, hat dann keinen Bezug mehr zur Ausgangsseite.
 *
 * Wie die Anfrage hierher kommt, steht in src/lib/agent-discovery.ts.
 */

import { NodeType, parse, type HTMLElement } from 'node-html-parser'
import { NodeHtmlMarkdown } from 'node-html-markdown'

const ENTFERNEN = [
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'iframe',
  'video',
  'audio',
  'canvas',
  'form',
  'button',
  'input',
  'select',
  'textarea',
  'nav',
  'dialog',
  '[aria-hidden="true"]',
  '[hidden]',
].join(', ')

const umwandler = new NodeHtmlMarkdown({
  bulletMarker: '-',
  codeBlockStyle: 'fenced',
  maxConsecutiveNewlines: 2,
  useLinkReferenceDefinitions: false,
  keepDataImages: false,
})

/** Relative Adresse → absolute, kaputte Adressen → null. */
function absolut(adresse: string, basis: string): string | null {
  try {
    return new URL(adresse, basis).toString()
  } catch {
    return null
  }
}

/**
 * next/image liefert `/_next/image?url=%2Fevents%2Fx.webp&w=3840&q=75`.
 * Für einen Agenten zählt das Original, nicht die skalierte Fassung.
 */
function originalBild(src: string, basis: string): string | null {
  const url = absolut(src, basis)
  if (!url) return null
  const parsed = new URL(url)
  if (parsed.pathname === '/_next/image') {
    const original = parsed.searchParams.get('url')
    return original ? absolut(original, basis) : null
  }
  return url
}

function linksAbsolutMachen(main: HTMLElement, basis: string) {
  for (const a of main.querySelectorAll('a')) {
    const href = a.getAttribute('href')
    const text = a.text.trim()
    const label = a.getAttribute('aria-label')?.trim()

    // Reine Symbol-Links (Instagram-Icon und Ähnliches): Ohne Text bliebe
    // nur `[](url)` übrig. Mit aria-label wird das der Linktext.
    if (!text && label) a.set_content(label)
    else if (!text && a.querySelectorAll('img').length === 0) {
      a.remove()
      continue
    }

    if (!href) continue
    const ziel = href.startsWith('#') ? null : absolut(href, basis)
    if (ziel) a.setAttribute('href', ziel)
    else a.removeAttribute('href')
  }
}

function bilderAufbereiten(main: HTMLElement, basis: string) {
  for (const img of main.querySelectorAll('img')) {
    const alt = img.getAttribute('alt')?.trim()
    const src = img.getAttribute('src')
    const ziel = src ? originalBild(src, basis) : null
    // Ohne Alt-Text ist ein Bild dekorativ oder nicht beschrieben. Beides
    // hilft einem Agenten nicht weiter.
    if (!alt || !ziel) {
      img.remove()
      continue
    }
    img.removeAttribute('srcset')
    img.removeAttribute('sizes')
    img.setAttribute('src', ziel)
  }
}

/**
 * Manche Texte stehen zweimal im HTML, eine kurze Fassung fürs Handy
 * (`sm:hidden`) und eine lange für grössere Bildschirme (`hidden sm:inline`).
 * Ein Agent soll nur die lange lesen.
 */
function nurMobilEntfernen(main: HTMLElement) {
  for (const element of main.querySelectorAll('[class]')) {
    if (element.classList.value.some((klasse) => /^(sm|md|lg|xl|2xl):hidden$/.test(klasse))) {
      element.remove()
    }
  }
}

const BLOCK = 'div, p, h1, h2, h3, h4, h5, h6, ul, ol, li, article, section, figure, blockquote, table, img'

function htmlText(wert: string): string {
  return wert.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Event- und News-Karten sind ein einziger Link um Bild, Datum, Titel und
 * Text. In Markdown wird daraus ein Link mit seitenlangem Linktext, in dem
 * alles ohne Abstand aneinanderklebt. Solche Links werden aufgelöst: Der
 * Inhalt bleibt als normaler Text stehen, darunter ein kurzer Link mit der
 * Überschrift der Karte.
 */
function kartenAufloesen(main: HTMLElement) {
  for (const a of main.querySelectorAll('a')) {
    if (!a.querySelector(BLOCK)) continue
    const href = a.getAttribute('href')
    const titel =
      a.querySelector('h1, h2, h3, h4, h5, h6')?.text.trim() ||
      a.getAttribute('aria-label')?.trim() ||
      href
    const link = href && titel ? `<p><a href="${htmlText(href)}">${htmlText(titel)}</a></p>` : ''
    a.replaceWith(`<div>${a.innerHTML}${link}</div>`)
  }
}

/**
 * Flexbox-Zeilen wie `<span>Nächster Termin:</span><span>Fr., 4. Dez.</span>`
 * stehen im HTML ohne Leerzeichen dazwischen, den Abstand macht das CSS.
 * Ohne CSS wird daraus „Nächster Termin:Fr., 4. Dez.“.
 */
function inlineAbstaende(main: HTMLElement) {
  for (const element of main.querySelectorAll('span, time, a')) {
    const naechster = element.nextSibling
    if (naechster && naechster.nodeType === NodeType.ELEMENT_NODE) {
      element.insertAdjacentHTML('afterend', ' ')
    }
  }
}

/**
 * Der Umwandler maskiert „4. Dez.“ als „4\. Dez.“, damit daraus keine
 * nummerierte Liste wird. Nötig ist das nur am Zeilenanfang.
 */
function zahlenEntmaskieren(zeile: string): string {
  return zeile.replace(/(\d)\\\./g, (treffer, ziffer: string, stelle: number) =>
    /^\s*\d*$/.test(zeile.slice(0, stelle)) ? treffer : `${ziffer}.`
  )
}

/** YAML-Wert in doppelten Anführungszeichen. JSON ist gültiges YAML. */
function yaml(wert: string): string {
  return JSON.stringify(wert)
}

export type AgentMarkdown = {
  markdown: string
  /** canonical der HTML-Seite, für den Link-Header der Antwort */
  canonical: string
}

/**
 * @param html      die fertig gerenderte Seite
 * @param seitenUrl unter dieser Adresse wurde sie abgerufen; Basis für
 *                  relative Links und Ersatz, falls kein canonical im Kopf steht
 */
export function htmlZuMarkdown(html: string, seitenUrl: string): AgentMarkdown {
  const root = parse(html, { comment: false })

  const titel = root.querySelector('title')?.text.trim() ?? ''
  const beschreibung =
    root.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? ''
  const canonical =
    root.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() || seitenUrl
  const sprache = root.querySelector('html')?.getAttribute('lang')?.trim() ?? ''

  const main = root.querySelector('main') ?? root.querySelector('body') ?? root

  // Knöpfe fliegen unten raus, bis auf zwei Fälle, in denen sie etwas sagen:
  // „Tickets kaufen“ ist ein Knopf innerhalb des Ticket-Links, ohne ihn
  // bliebe der Link leer und verschwände. Ein deaktivierter Knopf zeigt
  // einen Stand an, etwa „Ausverkauft“ oder „Eintritt frei“.
  for (const knopf of main.querySelectorAll('a button')) {
    knopf.replaceWith(`<span>${knopf.innerHTML}</span>`)
  }
  for (const knopf of main.querySelectorAll('button[disabled]')) {
    knopf.replaceWith(`<p>${knopf.innerHTML}</p>`)
  }

  // Ein Leerzeichen statt nichts: Ein entfernter Trenner wie
  // `2026<span aria-hidden>·</span>18:00` liesse sonst „202618:00“ zurück.
  for (const element of main.querySelectorAll(ENTFERNEN)) element.replaceWith(' ')
  nurMobilEntfernen(main)
  // Bilder zuerst: Ein Link, dessen einziges Bild hier wegfällt, ist danach
  // leer und wird in linksAbsolutMachen mit entfernt.
  bilderAufbereiten(main, seitenUrl)
  linksAbsolutMachen(main, seitenUrl)
  kartenAufloesen(main)

  // kartenAufloesen hat Teile neu aus HTML gebaut, daher frisch einlesen,
  // bevor die Abstände gesetzt werden.
  const aufbereitet = parse(main.innerHTML, { comment: false })
  inlineAbstaende(aufbereitet)

  const inhalt = umwandler
    .translate(aufbereitet.innerHTML)
    .split('\n')
    .map((zeile) => zahlenEntmaskieren(zeile.trimEnd()))
    // Ein entferntes Pfeil-Icon am Ende eines Buttons hinterlässt sonst
    // „[Training entdecken ](…)“.
    .map((zeile) => zeile.replace(/\[([^\]\n]*?)\s+\]\(/g, '[$1]('))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  const kopf = [
    '---',
    `title: ${yaml(titel)}`,
    ...(beschreibung ? [`description: ${yaml(beschreibung)}`] : []),
    `url: ${yaml(canonical)}`,
    ...(sprache ? [`language: ${yaml(sprache)}`] : []),
    '---',
  ].join('\n')

  return { markdown: `${kopf}\n\n${inhalt}\n`, canonical }
}

/**
 * Grobe Schätzung der Token-Zahl für den Header `x-markdown-tokens`.
 * Rund vier Zeichen pro Token, wie bei den üblichen Tokenizern für
 * europäische Sprachen. Ein Anhaltspunkt für den Agenten, keine Zählung.
 */
export function geschaetzteTokens(text: string): number {
  return Math.ceil(text.length / 4)
}
