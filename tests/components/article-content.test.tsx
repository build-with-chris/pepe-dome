/**
 * ArticleContent
 *
 * Anlass: Die Leiste im Admin bot Link, Kursiv und Zitat an, auf der Website
 * standen danach die rohen Klammern und Sternchen. Der Test hält fest, dass
 * jeder Knopf aus der Leiste auch etwas anzeigt.
 */

import { render, screen, within } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import ArticleContent from '@/components/custom/ArticleContent'

describe('ArticleContent', () => {
  it('zeigt Links, intern in der Sprache der Seite', () => {
    render(<ArticleContent lang="en" content="Siehe [Training](/training) und [Poster](https://example.org/poster)." />)
    expect(screen.getByRole('link', { name: 'Training' })).toHaveAttribute('href', '/en/training')
    const extern = screen.getByRole('link', { name: 'Poster' })
    expect(extern).toHaveAttribute('target', '_blank')
    expect(extern).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('macht aus unsicheren Zielen keinen Link', () => {
    render(<ArticleContent content="Klick [hier](javascript:alert) bitte." />)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/Klick/)).toHaveTextContent('Klick hier bitte.')
  })

  it('lässt Gendersterne stehen und setzt echtes Kursiv kursiv', () => {
    const { container } = render(
      <ArticleContent content="Künstler*innen und Artist*innen zeigen *Le Cri* im Dome." />
    )
    expect(container).toHaveTextContent('Künstler*innen und Artist*innen zeigen Le Cri im Dome.')
    expect(container.querySelectorAll('em')).toHaveLength(1)
  })

  it('lässt Unterstriche in Webadressen stehen', () => {
    const adresse = 'https://a.de/227546783_The_Physical_Context_of_Creativity/Stadtviertel__Neuperlach_ist_schoen____Abend.pdf'
    const { container } = render(<ArticleContent content={`Siehe ${adresse} und _wirklich_ __fett__.`} />)
    expect(container).toHaveTextContent(`Siehe ${adresse} und wirklich fett.`)
    expect(container.querySelectorAll('em')).toHaveLength(1)
    expect(container.querySelectorAll('strong')).toHaveLength(1)
  })

  it('setzt Bilder mit Unterschrift, Nachweis und festen Maßen', () => {
    render(<ArticleContent content={'Text.\n\n![Rad auf der Bühne](/a.webp "Das Rad | Foto: X"){breit 1800x1200}'} />)
    const figur = screen.getByRole('figure')
    const bild = within(figur).getByAltText('Rad auf der Bühne')
    expect(bild).toHaveAttribute('width', '1800')
    expect(bild).toHaveAttribute('height', '1200')
    expect(figur).toHaveTextContent('Das Rad Foto: X')
  })

  it('stellt Bilder ohne Leerzeile dazwischen nebeneinander', () => {
    const { container } = render(<ArticleContent content={'![A](/a.webp)\n![B](/b.webp)\n\n![C](/c.webp)'} />)
    const reihe = screen.getByAltText('A').closest('figure')?.parentElement
    expect(reihe?.querySelectorAll('img')).toHaveLength(2)
    expect(container.querySelectorAll('figure')).toHaveLength(3)
  })

  it('zeigt fehlerhafte Bildzeilen nur in der Vorschau an', () => {
    const inhalt = 'Davor.\n\n![x](https://fremd.example/a.jpg)\n\nDanach.'
    const { container, unmount } = render(<ArticleContent content={inhalt} />)
    expect(container).toHaveTextContent(/^Davor\.Danach\.$/)
    unmount()
    render(<ArticleContent content={inhalt} vorschau />)
    expect(screen.getByText(/Hier fehlt ein Bild/)).toBeInTheDocument()
  })

  it('setzt "> " als großes Zitat mit Namen darunter', () => {
    const { container } = render(<ArticleContent content={'> Zeile eins\n> Zeile zwei\n> Von: Kim, Training'} />)
    expect(container.querySelector('blockquote')).toHaveTextContent('Zeile eins Zeile zwei')
    expect(container.querySelector('figcaption')).toHaveTextContent('Kim, Training')
  })
})
