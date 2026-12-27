/** Links zur Kursbuchung erscheinen nur, wenn der Schalter an ist. */

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import '@/lib/i18n'
import Footer from '@/components/layout/Footer'
import Navbar from '@/components/layout/Navbar'

let pfad = '/de'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))
vi.mock('next/navigation', () => ({ usePathname: () => pfad }))
vi.mock('@/components/newsletter/NewsletterInline', () => ({ default: () => null }))
vi.mock('@/components/newsletter/SignupForm', () => ({ default: () => null }))
vi.mock('@/components/layout/LanguageSwitcher', () => ({ default: () => null }))
vi.mock('@/components/custom/SupporterLogos', () => ({ default: () => null }))

const ziele = () => screen.getAllByRole('link').map((link) => link.getAttribute('href') ?? '')

describe('Links zur Kursbuchung', () => {
  it('fehlen bei ausgeschaltetem Schalter', () => {
    pfad = '/de'
    render(
      <>
        <Navbar />
        <Footer />
      </>
    )
    expect(ziele().filter((h) => /kursplan|konto|vertrag/.test(h))).toEqual([])
  })

  it('stehen in Menü und Fußzeile auf Deutsch', () => {
    pfad = '/de'
    render(
      <>
        <Navbar mitBuchung />
        <Footer mitBuchung />
      </>
    )
    expect(screen.getByRole('link', { name: 'Kursplan' })).toHaveAttribute('href', '/de/kursplan')
    expect(screen.getByRole('link', { name: 'Mein Konto' })).toHaveAttribute('href', '/de/konto')
    expect(screen.getByRole('link', { name: 'Verträge hier kündigen' })).toHaveAttribute('href', '/de/vertrag')
    expect(screen.getByRole('link', { name: 'Vertrag widerrufen' })).toHaveAttribute('href', '/de/vertrag?art=widerruf')
  })

  it('stehen auf englischen Seiten auf Englisch', () => {
    pfad = '/en/training'
    render(
      <>
        <Navbar mitBuchung />
        <Footer mitBuchung />
      </>
    )
    expect(screen.getByRole('link', { name: 'Schedule' })).toHaveAttribute('href', '/en/kursplan')
    expect(screen.getByRole('link', { name: 'Cancel contracts here' })).toHaveAttribute('href', '/en/vertrag')
  })
})
