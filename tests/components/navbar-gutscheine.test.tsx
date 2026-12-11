/**
 * Gutschein-Link im Menü „Mehr“
 *
 * Der Link darf nur erscheinen, wenn der Verkauf eingeschaltet ist. Ohne den
 * Schalter GUTSCHEINE_AKTIV antwortet /gutscheine mit 404.
 */

import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
// Initialisiert i18next mit den echten Texten, wie I18nProvider im Betrieb.
import '@/lib/i18n'
import Navbar from '@/components/layout/Navbar'

let pfad = '/de'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => pfad,
}))

vi.mock('@/components/newsletter/NewsletterInline', () => ({ default: () => null }))
vi.mock('@/components/layout/LanguageSwitcher', () => ({ default: () => null }))

function ziele(): string[] {
  return screen.getAllByRole('link').map((link) => link.getAttribute('href') ?? '')
}

describe('Navbar, Gutscheine unter „Mehr“', () => {
  it('zeigt ohne eingeschalteten Verkauf keinen Link', () => {
    pfad = '/de'
    render(<Navbar />)
    expect(ziele().some((href) => href.includes('gutscheine'))).toBe(false)
  })

  it('verlinkt bei eingeschaltetem Verkauf die deutsche Seite', () => {
    pfad = '/de'
    render(<Navbar mitGutscheinen />)
    expect(screen.getByRole('link', { name: 'Gutscheine' })).toHaveAttribute(
      'href',
      '/de/gutscheine'
    )
  })

  it('verlinkt auf englischen Seiten die englische Fassung', () => {
    pfad = '/en/events'
    render(<Navbar mitGutscheinen />)
    expect(screen.getByRole('link', { name: 'Vouchers' })).toHaveAttribute(
      'href',
      '/en/gutscheine'
    )
  })

  it('stellt den Link im Menü vor Galerie, News und Unterstützen', () => {
    pfad = '/de'
    render(<Navbar mitGutscheinen />)
    const mehr = ziele().filter((href) =>
      ['/de/gutscheine', '/de/galerie', '/de/news', '/de/spenden'].includes(href)
    )
    expect(mehr).toEqual(['/de/gutscheine', '/de/galerie', '/de/news', '/de/spenden'])
  })
})
