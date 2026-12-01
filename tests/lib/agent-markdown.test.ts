/**
 * HTML → Markdown für Agenten
 *
 * Die Fälle stammen aus echten Seiten: Event-Karten als ein einziger Link,
 * Texte in Handy- und Desktop-Fassung, Trenner mit aria-hidden, next/image.
 */

import { describe, it, expect } from 'vitest'
import { htmlZuMarkdown } from '@/lib/agent-markdown'

const URL_SEITE = 'https://www.pepe-dome.de/de/events'

function seite(main: string, kopf = '') {
  return `<!DOCTYPE html><html lang="de"><head><title>Events | Pepe Dome</title>
<meta name="description" content="Alle Events im Pepe Dome">
<link rel="canonical" href="https://www.pepe-dome.de/de/events">${kopf}</head>
<body><nav><a href="/de">Start</a></nav><main>${main}</main><footer>Fusszeile</footer>
<div id="consent">Cookies?</div></body></html>`
}

describe('htmlZuMarkdown', () => {
  it('schreibt Titel, Beschreibung, canonical und Sprache in den Kopf', () => {
    const { markdown, canonical } = htmlZuMarkdown(seite('<h1>Events</h1>'), URL_SEITE)
    expect(canonical).toBe('https://www.pepe-dome.de/de/events')
    expect(markdown).toMatch(/^---\ntitle: "Events \| Pepe Dome"\n/)
    expect(markdown).toContain('description: "Alle Events im Pepe Dome"')
    expect(markdown).toContain('url: "https://www.pepe-dome.de/de/events"')
    expect(markdown).toContain('language: "de"')
    expect(markdown).toContain('# Events')
  })

  it('nimmt nur <main>, ohne Navigation, Fusszeile und Banner', () => {
    const { markdown } = htmlZuMarkdown(seite('<p>Inhalt</p>'), URL_SEITE)
    expect(markdown).toContain('Inhalt')
    expect(markdown).not.toContain('Start')
    expect(markdown).not.toContain('Fusszeile')
    expect(markdown).not.toContain('Cookies')
  })

  it('lässt Formulare, Knöpfe und Skripte weg', () => {
    const { markdown } = htmlZuMarkdown(
      seite('<p>Text</p><form><input name="email"><button>Anmelden</button></form><script>alert(1)</script>'),
      URL_SEITE
    )
    expect(markdown).not.toContain('Anmelden')
    expect(markdown).not.toContain('alert')
  })

  it('löst Karten-Links auf, statt alles in einen Linktext zu packen', () => {
    const karte = `<a href="/de/events/circus-poetry"><img src="/_next/image?url=%2Fevents%2Fcp.webp&amp;w=640&amp;q=75" alt="Circus &amp; Poetry">
      <div><span>Sa., 12. Dez. 2026 · 19:00</span><span>ab 12 €</span></div><h3>Circus &amp; Poetry</h3><p>Ein poetischer Abend.</p></a>`
    const { markdown } = htmlZuMarkdown(seite(karte), URL_SEITE)

    expect(markdown).toContain('![Circus & Poetry](https://www.pepe-dome.de/events/cp.webp)')
    expect(markdown).toContain('### Circus & Poetry')
    expect(markdown).toContain('Ein poetischer Abend.')
    expect(markdown).toContain('[Circus & Poetry](https://www.pepe-dome.de/de/events/circus-poetry)')
    expect(markdown).toContain('19:00 ab 12 €')
  })

  it('nimmt von doppelten Texten nur die Desktop-Fassung', () => {
    const { markdown } = htmlZuMarkdown(
      seite('<p><span class="sm:hidden">Kurz.</span><span class="hidden sm:inline">Die lange Fassung.</span></p>'),
      URL_SEITE
    )
    expect(markdown).toContain('Die lange Fassung.')
    expect(markdown).not.toContain('Kurz.')
  })

  it('setzt ein Leerzeichen, wo ein versteckter Trenner war', () => {
    const { markdown } = htmlZuMarkdown(
      seite('<p><span>Fr., 4. Dez. 2026<span aria-hidden="true">·</span>18:00 Uhr</span></p>'),
      URL_SEITE
    )
    expect(markdown).toMatch(/2026 +18:00 Uhr/)
  })

  it('lässt Daten wie „4. Dez.“ unmaskiert, ausser am Zeilenanfang', () => {
    const { markdown } = htmlZuMarkdown(seite('<p>Am Fr., 4. Dez. geht es los.</p>'), URL_SEITE)
    expect(markdown).toContain('Am Fr., 4. Dez. geht es los.')
  })

  it('macht Links absolut und nutzt aria-label bei Symbol-Links', () => {
    const { markdown } = htmlZuMarkdown(
      seite('<p><a href="/de/contact">Kontakt</a> <a href="https://instagram.com/x" aria-label="Instagram"><svg></svg></a></p>'),
      URL_SEITE
    )
    expect(markdown).toContain('[Kontakt](https://www.pepe-dome.de/de/contact)')
    expect(markdown).toContain('[Instagram](https://instagram.com/x)')
  })

  it('behält den Ticket-Link, auch wenn er einen Knopf umschliesst', () => {
    const { markdown } = htmlZuMarkdown(
      seite('<div id="tickets"><a href="https://rausgegangen.de/events/x" target="_blank"><button>Tickets kaufen</button></a></div>'),
      URL_SEITE
    )
    expect(markdown).toContain('[Tickets kaufen](https://rausgegangen.de/events/x)')
  })

  it('behält den Stand auf deaktivierten Knöpfen, andere Knöpfe nicht', () => {
    const { markdown } = htmlZuMarkdown(
      seite('<button disabled>Ausverkauft</button><button aria-label="Weiter">›</button>'),
      URL_SEITE
    )
    expect(markdown).toContain('Ausverkauft')
    expect(markdown).not.toContain('Weiter')
    expect(markdown).not.toContain('›')
  })

  it('lässt Bilder ohne Alt-Text weg', () => {
    const { markdown } = htmlZuMarkdown(seite('<img src="/deko.png" alt=""><p>Text</p>'), URL_SEITE)
    expect(markdown).not.toContain('deko.png')
  })
})
