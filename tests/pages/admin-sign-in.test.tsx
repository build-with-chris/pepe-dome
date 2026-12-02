/**
 * Login-Seite /admin/sign-in
 *
 * Hintergrund: Wer schon angemeldet war, sah auf der Login-Seite nur Logo und
 * Ueberschrift. Clerk blendet im Single-Session-Modus das Formular aus und
 * leitet im Browser weiter. Blieb die Weiterleitung haengen, stand eine leere
 * Seite da, ohne Hinweis und ohne Ausweg.
 *
 * Geprueft wird zweierlei:
 * - Ist der Server sicher, dass jemand angemeldet ist, leitet die Seite selbst
 *   nach /admin weiter, bevor ueberhaupt etwas Leeres erscheint.
 * - Haelt nur der Browser eine Sitzung, zeigt die Seite einen Hinweis mit
 *   "Zum Dashboard" und "Abmelden" statt einer leeren Flaeche.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const authMock = vi.fn()
const useAuthMock = vi.fn()
const useUserMock = vi.fn()

vi.mock('@clerk/nextjs/server', () => ({
  auth: () => authMock(),
}))

vi.mock('@clerk/nextjs', () => ({
  SignIn: () => <div data-testid="clerk-sign-in" />,
  SignOutButton: ({ children, redirectUrl }: { children: React.ReactNode; redirectUrl?: string }) => (
    <div data-testid="sign-out" data-redirect={redirectUrl}>
      {children}
    </div>
  ),
  useAuth: () => useAuthMock(),
  useUser: () => useUserMock(),
}))

vi.mock('@clerk/ui/themes', () => ({ dark: {} }))

vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

// Wie in Next: redirect() bricht das Rendern mit einem Fehler ab.
const redirectMock = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`)
})
vi.mock('next/navigation', () => ({
  redirect: (url: string) => redirectMock(url),
}))

import SignInPage from '@/app/admin/(auth)/sign-in/[[...sign-in]]/page'
import { SignedInNotice } from '@/components/admin/SignedInNotice'

function seite(unterpfad?: string[]) {
  return SignInPage({ params: Promise.resolve(unterpfad ? { 'sign-in': unterpfad } : {}) })
}

beforeEach(() => {
  authMock.mockReset()
  redirectMock.mockClear()
  useAuthMock.mockReturnValue({ isLoaded: true, userId: null })
  useUserMock.mockReturnValue({ user: null })
})

describe('Login-Seite, Serverseite', () => {
  it('leitet angemeldete Nutzer direkt ins Dashboard', async () => {
    authMock.mockResolvedValue({ userId: 'user_123' })

    await expect(seite()).rejects.toThrow('NEXT_REDIRECT:/admin')
    expect(redirectMock).toHaveBeenCalledWith('/admin')
  })

  it('zeigt das Formular, wenn niemand angemeldet ist', async () => {
    authMock.mockResolvedValue({ userId: null })

    render(await seite())

    expect(redirectMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('clerk-sign-in')).toBeInTheDocument()
  })

  it('greift nicht in einen laufenden Login auf Unterpfaden ein', async () => {
    authMock.mockResolvedValue({ userId: 'user_123' })

    render(await seite(['sso-callback']))

    expect(authMock).not.toHaveBeenCalled()
    expect(redirectMock).not.toHaveBeenCalled()
    expect(screen.getByTestId('clerk-sign-in')).toBeInTheDocument()
  })
})

describe('Hinweis fuer Angemeldete', () => {
  it('bleibt unsichtbar, solange Clerk laedt', () => {
    useAuthMock.mockReturnValue({ isLoaded: false, userId: undefined })
    const { container } = render(<SignedInNotice />)
    expect(container).toBeEmptyDOMElement()
  })

  it('bleibt unsichtbar fuer Abgemeldete', () => {
    const { container } = render(<SignedInNotice />)
    expect(container).toBeEmptyDOMElement()
  })

  it('bietet Angemeldeten Dashboard und Abmelden an', () => {
    useAuthMock.mockReturnValue({ isLoaded: true, userId: 'user_123' })
    useUserMock.mockReturnValue({
      user: { primaryEmailAddress: { emailAddress: 'redaktion@example.org' } },
    })

    render(<SignedInNotice />)

    expect(screen.getByText('redaktion@example.org')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Zum Dashboard' })).toHaveAttribute('href', '/admin')
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeInTheDocument()
    expect(screen.getByTestId('sign-out')).toHaveAttribute('data-redirect', '/admin/sign-in')
  })
})
