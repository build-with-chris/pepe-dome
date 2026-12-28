/** Die Einladung mit 5 € Gutschein drängt sich nicht auf und kommt nicht wieder. */

import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NewsletterEinladung from '@/components/newsletter/NewsletterEinladung'
import { writeConsent } from '@/lib/consent'

let pfad = '/de'
vi.mock('next/navigation', () => ({ usePathname: () => pfad }))

const TITEL = '5 € für deine erste Show'
const warte = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  pfad = '/de'
})
afterEach(() => vi.useRealTimers())

describe('NewsletterEinladung', () => {
  it('wartet auf die Cookie-Entscheidung und dann noch 15 Sekunden', () => {
    render(<NewsletterEinladung lang="de" />)
    warte(60_000)
    expect(screen.queryByText(TITEL)).not.toBeInTheDocument()

    act(() => void writeConsent({ analytics: false, marketing: false }))
    warte(14_000)
    expect(screen.queryByText(TITEL)).not.toBeInTheDocument()
    warte(2_000)
    expect(screen.getByText(TITEL)).toBeInTheDocument()
  })

  it('kommt nach dem Schließen nicht wieder', () => {
    writeConsent({ analytics: false, marketing: false })
    const { unmount } = render(<NewsletterEinladung lang="de" />)
    warte(16_000)
    fireEvent.click(screen.getByRole('button', { name: 'Einladung schließen' }))
    expect(screen.queryByText(TITEL)).not.toBeInTheDocument()
    unmount()

    render(<NewsletterEinladung lang="de" />)
    warte(60_000)
    expect(screen.queryByText(TITEL)).not.toBeInTheDocument()
  })

  it.each(['/de/kursplan', '/de/training', '/de/konto', '/de/gutscheine', '/de/newsletter/confirm'])(
    'stört nicht auf %s',
    (seite) => {
      pfad = seite
      writeConsent({ analytics: false, marketing: false })
      render(<NewsletterEinladung lang="de" />)
      warte(60_000)
      expect(screen.queryByText(TITEL)).not.toBeInTheDocument()
    }
  )

  it('fragt niemanden, der den Newsletter schon hat', () => {
    localStorage.setItem('newsletter_subscribed', 'true')
    writeConsent({ analytics: false, marketing: false })
    render(<NewsletterEinladung lang="de" />)
    warte(60_000)
    expect(screen.queryByText(TITEL)).not.toBeInTheDocument()
  })
})
