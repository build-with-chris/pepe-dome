/**
 * Login-Seite /admin/sign-in ohne Clerk
 *
 * Ist Clerk im Entwicklungsserver abgeschaltet, zeigt die Seite entweder die
 * Rollenwahl des lokalen Testzugangs oder den Grund, warum es ihn nicht gibt.
 * Das Clerk-Formular darf in beiden Faellen nicht erscheinen: Ohne
 * ClerkProvider stuerzt es ab.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const cookieWert = vi.fn<() => string | undefined>()

vi.mock('@clerk/nextjs/server', () => ({
  auth: () => {
    throw new Error('Clerk darf ohne Middleware nicht gefragt werden')
  },
}))

vi.mock('@clerk/nextjs', () => ({
  SignIn: () => <div data-testid="clerk-sign-in" />,
  SignOutButton: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useAuth: () => ({ isLoaded: true, userId: null }),
  useUser: () => ({ user: null }),
}))

vi.mock('@clerk/themes', () => ({ dark: {} }))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => {
      const value = cookieWert()
      return value === undefined ? undefined : { value }
    },
  }),
}))

vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} />,
}))

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

const redirectMock = vi.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`)
})
vi.mock('next/navigation', () => ({
  redirect: (url: string) => redirectMock(url),
}))

async function seite(databaseUrl: string) {
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('NEXT_PUBLIC_DISABLE_CLERK_IN_DEV', 'true')
  vi.stubEnv('VERCEL', undefined)
  vi.stubEnv('DATABASE_URL', databaseUrl)
  vi.resetModules()
  const { default: SignInPage } = await import('@/app/admin/(auth)/sign-in/[[...sign-in]]/page')
  return SignInPage({ params: Promise.resolve({}) })
}

beforeEach(() => {
  redirectMock.mockClear()
  cookieWert.mockReset().mockReturnValue(undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('Login-Seite ohne Clerk', () => {
  it('bietet mit lokaler Datenbank alle Rollen an', async () => {
    render(await seite('postgresql://postgres:postgres@localhost:54329/pepe_test'))

    const knoepfe = screen.getAllByRole('button')
    expect(knoepfe.map((knopf) => knopf.getAttribute('value'))).toEqual([
      'super_admin',
      'editor',
      'viewer',
      'trainer',
    ])
    expect(knoepfe[0].closest('form')).toHaveAttribute('action', '/admin/testzugang')
    expect(knoepfe[0].closest('form')).toHaveAttribute('method', 'post')
    expect(screen.queryByTestId('clerk-sign-in')).not.toBeInTheDocument()
  })

  it('fuehrt mit gewaehlter Rolle direkt ins Panel', async () => {
    cookieWert.mockReturnValue('editor')

    await expect(
      seite('postgresql://postgres:postgres@localhost:54329/pepe_test')
    ).rejects.toThrow('NEXT_REDIRECT:/admin')
  })

  it('bietet mit gehosteter Datenbank keine Rolle an und nennt den Grund', async () => {
    cookieWert.mockReturnValue('super_admin')

    render(await seite('postgresql://nutzer:geheim@db.abcdefgh.supabase.co:5432/postgres'))

    expect(redirectMock).not.toHaveBeenCalled()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText(/nur mit einer lokalen Datenbank/)).toBeInTheDocument()
    expect(screen.queryByTestId('clerk-sign-in')).not.toBeInTheDocument()
  })
})
