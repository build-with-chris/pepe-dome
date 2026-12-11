/**
 * Lokaler Testzugang zum Admin (src/lib/lokaler-testzugang.ts)
 *
 * Der Zugang ist eine Hintertuer: Wer ihn hat, ist ohne Login im Panel.
 * Geprueft wird deshalb vor allem, wo er zu bleibt:
 * - in jedem Build (NODE_ENV=production), egal was sonst gesetzt ist
 * - auf Vercel
 * - mit einer Datenbank, die nicht auf diesem Rechner laeuft
 * - ohne gewaehlte Rolle
 *
 * Und dass im aktiven Fall Clerk gar nicht gefragt wird. Ohne Clerk-Middleware
 * wuerde jeder Aufruf werfen.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { istLokaleDatenbank, testzugangHindernis } from '@/lib/lokaler-testzugang'

const authMock = vi.fn()
const currentUserMock = vi.fn()
const cookieWert = vi.fn<() => string | undefined>()

vi.mock('@clerk/nextjs/server', () => ({
  auth: () => authMock(),
  currentUser: () => currentUserMock(),
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => {
      const value = cookieWert()
      return value === undefined ? undefined : { value }
    },
  }),
}))

const LOKAL = 'postgresql://postgres:postgres@localhost:54329/pepe_test'
const GEHOSTET = 'postgresql://nutzer:geheim@aws-0-eu-central-1.pooler.supabase.com:6543/postgres'

const OFFEN = {
  NODE_ENV: 'development',
  NEXT_PUBLIC_DISABLE_CLERK_IN_DEV: 'true',
  VERCEL: undefined,
  DATABASE_URL: LOKAL,
}

/** Umgebung setzen und die Module frisch laden: skipClerkInDev wird beim Import berechnet. */
async function mitUmgebung(env: Record<string, string | undefined>) {
  for (const [name, wert] of Object.entries(env)) vi.stubEnv(name, wert)
  vi.resetModules()
  return {
    rollen: await import('@/lib/roles.server'),
    route: await import('@/app/admin/testzugang/route'),
  }
}

function formular(rolle?: string) {
  const body = new FormData()
  if (rolle !== undefined) body.set('rolle', rolle)
  return new NextRequest('http://localhost:3004/admin/testzugang', { method: 'POST', body })
}

beforeEach(() => {
  authMock.mockReset().mockResolvedValue({ userId: null })
  currentUserMock.mockReset().mockResolvedValue(null)
  cookieWert.mockReset().mockReturnValue(undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('istLokaleDatenbank', () => {
  it.each([
    [undefined, true],
    ['', true],
    [LOKAL, true],
    ['postgresql://postgres:postgres@127.0.0.1:5432/pepe', true],
    ['postgresql://postgres:postgres@[::1]:5432/pepe', true],
    [GEHOSTET, false],
    // Ein Name mit "test" reicht hier nicht, anders als bei den Loesch-Tests.
    ['postgresql://nutzer:geheim@db.abcdefgh.supabase.co:5432/pepe_test', false],
    ['postgresql://nutzer:geheim@192.168.1.20:5432/pepe_test', false],
    ['postgresql://nutzer:geheim@localhost.example.com:5432/pepe', false],
    ['das ist keine url', false],
  ])('%s -> %s', (url, erwartet) => {
    expect(istLokaleDatenbank(url)).toBe(erwartet)
  })
})

describe('testzugangHindernis', () => {
  it('laesst den Zugang zu, wenn alle vier Bedingungen gelten', () => {
    expect(testzugangHindernis(OFFEN)).toBeNull()
    expect(testzugangHindernis({ ...OFFEN, DATABASE_URL: '' })).toBeNull()
  })

  it.each([
    ['Produktions-Build', { NODE_ENV: 'production' }, /Entwicklungsserver/],
    ['Testlauf', { NODE_ENV: 'test' }, /Entwicklungsserver/],
    ['Clerk an', { NEXT_PUBLIC_DISABLE_CLERK_IN_DEV: 'false' }, /Clerk ist an/],
    ['Schalter fehlt', { NEXT_PUBLIC_DISABLE_CLERK_IN_DEV: undefined }, /Clerk ist an/],
    ['Vercel', { VERCEL: '1' }, /Vercel/],
    ['gehostete Datenbank', { DATABASE_URL: GEHOSTET }, /lokalen Datenbank/],
  ])('sperrt: %s', (_name, abweichung, grund) => {
    expect(testzugangHindernis({ ...OFFEN, ...abweichung })).toMatch(grund)
  })
})

describe('Rollenpruefung mit aktivem Testzugang', () => {
  it('kennt ohne gewaehlte Rolle niemanden', async () => {
    const { rollen } = await mitUmgebung(OFFEN)

    expect(await rollen.getCurrentAdmin()).toBeNull()
    expect(await rollen.getUserRole()).toBe('none')
    const guard = await rollen.requireApiRole('viewer')
    expect(guard.response?.status).toBe(401)
  })

  it('liefert die Testperson mit der Rolle aus dem Cookie', async () => {
    cookieWert.mockReturnValue('editor')
    const { rollen } = await mitUmgebung(OFFEN)

    expect(await rollen.getCurrentAdmin()).toEqual({
      userId: 'lokaler-testzugang',
      email: 'testzugang@pepe-dome.test',
      fullName: 'Lokaler Testzugang',
      role: 'editor',
    })
    expect(await rollen.getUserRole()).toBe('editor')
  })

  it('prueft die Rolle der Testperson wie jede andere', async () => {
    cookieWert.mockReturnValue('editor')
    const { rollen } = await mitUmgebung(OFFEN)

    const erlaubt = await rollen.requireApiRole('editor')
    expect(erlaubt.response).toBeNull()
    expect(erlaubt.userId).toBe('lokaler-testzugang')

    const verboten = await rollen.requireApiRole('super_admin')
    expect(verboten.response?.status).toBe(403)
  })

  it('nimmt keine erfundene Rolle aus dem Cookie an', async () => {
    cookieWert.mockReturnValue('chef')
    const { rollen } = await mitUmgebung(OFFEN)

    expect(await rollen.getCurrentAdmin()).toBeNull()
    cookieWert.mockReturnValue('none')
    expect(await rollen.getCurrentAdmin()).toBeNull()
  })

  it('fragt Clerk nicht', async () => {
    cookieWert.mockReturnValue('super_admin')
    const { rollen } = await mitUmgebung(OFFEN)

    await rollen.getCurrentAdmin()
    await rollen.getUserRole()
    await rollen.requireApiRole('viewer')

    expect(authMock).not.toHaveBeenCalled()
    expect(currentUserMock).not.toHaveBeenCalled()
  })
})

describe('Rollenpruefung, wenn der Testzugang zu bleiben muss', () => {
  it('laesst mit gehosteter Datenbank niemanden hinein, auch nicht mit Cookie', async () => {
    cookieWert.mockReturnValue('super_admin')
    const { rollen } = await mitUmgebung({ ...OFFEN, DATABASE_URL: GEHOSTET })

    expect(await rollen.getCurrentAdmin()).toBeNull()
    expect(await rollen.getUserRole()).toBe('none')
    expect((await rollen.requireApiRole('viewer')).response?.status).toBe(401)
  })

  it('laesst auf Vercel niemanden hinein', async () => {
    cookieWert.mockReturnValue('super_admin')
    const { rollen } = await mitUmgebung({ ...OFFEN, VERCEL: '1' })

    expect(await rollen.getCurrentAdmin()).toBeNull()
    expect((await rollen.requireApiRole('viewer')).response?.status).toBe(401)
  })

  it('ueberlaesst in Produktion alles Clerk und beachtet das Cookie nicht', async () => {
    cookieWert.mockReturnValue('super_admin')
    const { rollen } = await mitUmgebung({ ...OFFEN, NODE_ENV: 'production' })

    expect(await rollen.getCurrentAdmin()).toBeNull()
    expect(await rollen.getUserRole()).toBe('none')
    expect((await rollen.requireApiRole('viewer')).response?.status).toBe(401)

    expect(currentUserMock).toHaveBeenCalled()
    expect(authMock).toHaveBeenCalled()
    expect(cookieWert).not.toHaveBeenCalled()
  })

  it('nimmt in Produktion die Rolle aus Clerk, nicht aus dem Cookie', async () => {
    cookieWert.mockReturnValue('super_admin')
    currentUserMock.mockResolvedValue({
      id: 'user_echt',
      primaryEmailAddressId: 'mail_1',
      emailAddresses: [
        { id: 'mail_1', emailAddress: 'redaktion@example.org', verification: { status: 'verified' } },
      ],
      publicMetadata: { role: 'viewer' },
    })
    const { rollen } = await mitUmgebung({ ...OFFEN, NODE_ENV: 'production' })

    expect(await rollen.getUserRole()).toBe('viewer')
  })
})

describe('Route /admin/testzugang', () => {
  it('setzt die gewaehlte Rolle und fuehrt ins Panel', async () => {
    const { route } = await mitUmgebung(OFFEN)

    const response = await route.POST(formular('editor'))

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://localhost:3004/admin')
    expect(response.cookies.get('pepe-testzugang-rolle')?.value).toBe('editor')
    expect(response.cookies.get('pepe-testzugang-rolle')?.httpOnly).toBe(true)
  })

  it('loescht die Rolle ohne Angabe und fuehrt zur Anmeldeseite', async () => {
    const { route } = await mitUmgebung(OFFEN)

    const response = await route.POST(formular())

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('http://localhost:3004/admin/sign-in')
    expect(response.cookies.get('pepe-testzugang-rolle')?.value).toBe('')
  })

  it('setzt keine erfundene Rolle', async () => {
    const { route } = await mitUmgebung(OFFEN)

    const response = await route.POST(formular('chef'))

    expect(response.headers.get('location')).toBe('http://localhost:3004/admin/sign-in')
    expect(response.cookies.get('pepe-testzugang-rolle')?.value).toBe('')
  })

  it.each([
    ['in Produktion', { NODE_ENV: 'production' }],
    ['auf Vercel', { VERCEL: '1' }],
    ['mit gehosteter Datenbank', { DATABASE_URL: GEHOSTET }],
    ['mit eingeschaltetem Clerk', { NEXT_PUBLIC_DISABLE_CLERK_IN_DEV: 'false' }],
  ])('antwortet %s mit 404 und setzt nichts', async (_name, abweichung) => {
    const { route } = await mitUmgebung({ ...OFFEN, ...abweichung })

    const response = await route.POST(formular('super_admin'))

    expect(response.status).toBe(404)
    expect(response.cookies.get('pepe-testzugang-rolle')).toBeUndefined()
  })
})
