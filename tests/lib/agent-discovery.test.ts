/**
 * Welche Anfragen eine Markdown-Fassung bekommen
 *
 * Hält fest, dass Browser weiter HTML bekommen, Agenten mit
 * `Accept: text/markdown` oder `.md` an der Adresse Markdown, und dass
 * Servicepfade wie die Newsletter-Bestätigung nie umgewandelt werden.
 */

import { describe, it, expect } from 'vitest'
import {
  agentLinkHeader,
  bevorzugtMarkdown,
  istMarkdownSeite,
  markdownZiel,
} from '@/lib/agent-discovery'

describe('bevorzugtMarkdown', () => {
  it('lässt Browser beim HTML', () => {
    const chrome =
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8'
    expect(bevorzugtMarkdown(chrome)).toBe(false)
    expect(bevorzugtMarkdown('*/*')).toBe(false)
    expect(bevorzugtMarkdown(null)).toBe(false)
  })

  it('gibt Agenten Markdown, wenn sie es wollen', () => {
    expect(bevorzugtMarkdown('text/markdown')).toBe(true)
    expect(bevorzugtMarkdown('text/markdown, text/html;q=0.9')).toBe(true)
    expect(bevorzugtMarkdown('TEXT/MARKDOWN')).toBe(true)
  })

  it('folgt den Gewichten, wenn HTML vorgezogen wird', () => {
    expect(bevorzugtMarkdown('text/html, text/markdown;q=0.5')).toBe(false)
    expect(bevorzugtMarkdown('text/markdown;q=0')).toBe(false)
  })
})

describe('istMarkdownSeite', () => {
  it('kennt die öffentlichen Seiten in beiden Sprachen', () => {
    for (const pfad of ['/de', '/en', '/de/events', '/en/events/holi-poldini', '/de/cafe', '/de/news/x']) {
      expect(istMarkdownSeite(pfad), pfad).toBe(true)
    }
  })

  it('lässt Servicepfade, Admin und Unbekanntes aus', () => {
    for (const pfad of [
      '/de/newsletter/confirm',
      '/en/newsletter/unsubscribe',
      '/de/newsletter/unsubscribed',
      '/admin',
      '/api/events',
      '/fr/events',
      '/de/gibtsnicht',
      '/',
    ]) {
      expect(istMarkdownSeite(pfad), pfad).toBe(false)
    }
  })

  it('lässt Newsletter-Ausgaben zu, die zufällig ähnlich heissen', () => {
    expect(istMarkdownSeite('/de/newsletter/2026-12')).toBe(true)
    expect(istMarkdownSeite('/de/newsletter/confirmation-tipps')).toBe(true)
  })
})

describe('markdownZiel', () => {
  it('erkennt die .md-Adresse', () => {
    expect(markdownZiel('/de.md', null, 'GET')).toBe('/de')
    expect(markdownZiel('/de/events.md', null, 'GET')).toBe('/de/events')
    expect(markdownZiel('/en/events/holi-poldini.md', null, 'HEAD')).toBe('/en/events/holi-poldini')
  })

  it('erkennt die Anfrage per Accept-Header', () => {
    expect(markdownZiel('/de/events', 'text/markdown', 'GET')).toBe('/de/events')
    expect(markdownZiel('/de/events', 'text/html', 'GET')).toBeNull()
  })

  it('wandelt nichts um, was keine öffentliche Seite ist', () => {
    expect(markdownZiel('/de/newsletter/confirm.md', null, 'GET')).toBeNull()
    expect(markdownZiel('/admin.md', null, 'GET')).toBeNull()
    expect(markdownZiel('/events.md', null, 'GET')).toBeNull()
    expect(markdownZiel('/api/events', 'text/markdown', 'GET')).toBeNull()
  })

  it('lässt Formular-Absendungen in Ruhe', () => {
    expect(markdownZiel('/de/contact', 'text/markdown', 'POST')).toBeNull()
    expect(markdownZiel('/de.md', null, 'POST')).toBeNull()
  })
})

describe('agentLinkHeader', () => {
  it('nennt Markdown-Fassung und API-Katalog', () => {
    expect(agentLinkHeader('/de/events')).toBe(
      '</de/events.md>; rel="alternate"; type="text/markdown", </.well-known/api-catalog>; rel="api-catalog"'
    )
  })
})
