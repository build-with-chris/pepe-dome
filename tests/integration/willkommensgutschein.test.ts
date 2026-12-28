// @vitest-environment node
/**
 * 5 € Gutschein von der bestätigten Anmeldung bis zur Abendkasse, gegen eine
 * echte Datenbank. Läuft nur mit `npm run test:db`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(), currentUser: vi.fn() }))
vi.mock('@/lib/resend', () => ({
  resend: { emails: { send: vi.fn() } },
  DEFAULT_FROM_EMAIL: 'PEPE Dome <info@pepe-dome.de>',
  EMAIL_CONFIG: { BASE_URL: 'https://example.org' },
}))
vi.mock('@/lib/tracking-server', () => ({ reportConfirmedSignup: vi.fn() }))

const { auth, currentUser } = await import('@clerk/nextjs/server')
const { prisma } = await import('@/lib/prisma')
const { resend } = await import('@/lib/resend')
const bestaetigen = await import('@/app/api/subscribers/confirm/route')
const kasse = await import('@/app/api/admin/willkommensgutscheine/route')

const { kasseBrauchtCodes } = await import('@/lib/willkommensgutschein')

const senden = vi.mocked(resend.emails.send)

function anmelden(role: string) {
  vi.mocked(auth).mockResolvedValue({ userId: `user-${role}` } as never)
  vi.mocked(currentUser).mockResolvedValue({
    id: `user-${role}`,
    primaryEmailAddressId: 'e1',
    emailAddresses: [{ id: 'e1', emailAddress: 'team@example.org' }],
    publicMetadata: { role },
  } as never)
}

const wartend = (rest: object = {}) =>
  prisma.subscriber.create({
    data: {
      email: 'neu@example.org',
      status: 'PENDING',
      doubleOptInToken: 'token-1',
      doubleOptInSentAt: new Date(),
      ...rest,
    },
  })

async function bestaetige(token = 'token-1') {
  const res = await bestaetigen.GET(new NextRequest(`http://localhost/api/subscribers/confirm?token=${token}&lang=de`))
  return res.json()
}

async function anDerKasse(code: string, einloesen: boolean) {
  const res = await kasse.POST(
    new NextRequest('http://localhost/api/admin/willkommensgutscheine', {
      method: 'POST',
      body: JSON.stringify({ code, einloesen }),
    })
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(async () => {
  await prisma.welcomeVoucher.deleteMany()
  vi.stubEnv('WILLKOMMENSGUTSCHEIN_AKTIV', 'true')
  senden.mockReset().mockResolvedValue({ data: { id: 'm1' }, error: null } as never)
  anmelden('editor')
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await prisma.welcomeVoucher.deleteMany()
})

describe('Willkommensgutschein', () => {
  it('kommt nach der ersten Bestätigung auf der Seite und per Mail', async () => {
    await wartend()
    const { gutschein } = await bestaetige()
    expect(gutschein.code).toMatch(/^WK-[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(senden).toHaveBeenCalledTimes(1)
    expect(senden.mock.calls[0][0]).toMatchObject({ to: 'neu@example.org', text: expect.stringContaining(gutschein.code) })
    expect(await prisma.welcomeVoucher.findFirstOrThrow()).toMatchObject({ amountCent: 500, minCent: 1500 })
  })

  it('zeigt beim zweiten Klick denselben Code, ohne zweiten Gutschein und ohne zweite Mail', async () => {
    await wartend()
    const erster = await bestaetige()
    const zweiter = await bestaetige()
    expect(zweiter).toEqual(erster)
    expect(zweiter).toMatchObject({ success: true, gutschein: { code: expect.any(String) } })
    expect(await prisma.welcomeVoucher.count()).toBe(1)
    expect(senden).toHaveBeenCalledTimes(1)
  })

  it('zeigt bei zwei gleichzeitigen Aufrufen beide Male denselben Code', async () => {
    await wartend()
    const [a, b] = await Promise.all([bestaetige(), bestaetige()])
    expect(a.success && b.success).toBe(true)
    expect(await prisma.welcomeVoucher.count()).toBe(1)
    expect(senden).toHaveBeenCalledTimes(1)
    const { code } = await prisma.welcomeVoucher.findFirstOrThrow()
    // Kommt der zweite Aufruf vor dem Anlegen dran, fehlt der Code dort. Ein anderer darf es nie sein.
    const codes = [a, b].map((r) => r.gutschein?.code).filter(Boolean)
    expect(codes.length).toBeGreaterThan(0)
    expect(new Set(codes)).toEqual(new Set([code]))
  })

  it('zeigt beim zweiten Klick keinen Code mehr, der eingelöst oder abgelaufen ist', async () => {
    await wartend()
    const { gutschein } = await bestaetige()

    await prisma.welcomeVoucher.updateMany({ data: { validUntil: new Date('2026-01-01') } })
    expect(await bestaetige()).toMatchObject({ success: true, gutschein: null })

    await prisma.welcomeVoucher.updateMany({ data: { validUntil: new Date(gutschein.gueltigBis) } })
    expect((await anDerKasse(gutschein.code, true)).status).toBe(200)
    expect(await bestaetige()).toMatchObject({ success: true, gutschein: null })
  })

  it('gibt es nicht noch einmal, wenn sich jemand ab- und wieder anmeldet', async () => {
    await wartend({ confirmedAt: new Date('2026-01-01') })
    expect((await bestaetige()).gutschein).toBeNull()
    expect(senden).not.toHaveBeenCalled()
  })

  it('lässt die Anmeldung durchgehen, wenn die Mail scheitert, und zeigt den Code trotzdem', async () => {
    senden.mockResolvedValue({ data: null, error: { message: 'kaputt' } } as never)
    await wartend()
    const antwort = await bestaetige()
    expect(antwort).toMatchObject({ success: true, gutschein: { code: expect.any(String) } })
    expect((await prisma.welcomeVoucher.findFirstOrThrow()).mailSentAt).toBeNull()
  })

  it('bleibt aus, solange der Schalter aus ist', async () => {
    vi.stubEnv('WILLKOMMENSGUTSCHEIN_AKTIV', '')
    await wartend()
    expect(await bestaetige()).toMatchObject({ success: true, gutschein: null })
    expect(await prisma.welcomeVoucher.count()).toBe(0)
  })

  it('bleibt nach dem Ende der Aktion an der Kasse einlösbar, bis kein Code mehr offen ist', async () => {
    await wartend()
    const { gutschein } = await bestaetige()
    vi.stubEnv('WILLKOMMENSGUTSCHEIN_AKTIV', '')
    expect(await kasseBrauchtCodes()).toBe(true)
    expect((await anDerKasse(gutschein.code, true)).status).toBe(200)
    expect(await kasseBrauchtCodes()).toBe(false)
  })

  it('lässt sich an der Kasse genau einmal einlösen, auch bei zwei Klicks zugleich', async () => {
    await wartend()
    const { gutschein } = await bestaetige()
    const getippt = gutschein.code.toLowerCase().replaceAll('-', ' ')

    const geprueft = await anDerKasse(getippt, false)
    expect(geprueft.body.stand).toMatchObject({ lage: 'GUELTIG', betragCent: 500 })
    expect(JSON.stringify(geprueft.body)).not.toContain('neu@example.org')

    const beide = await Promise.all([anDerKasse(getippt, true), anDerKasse(getippt, true)])
    expect(beide.map((r) => r.status).sort()).toEqual([200, 409])
    expect((await anDerKasse(getippt, false)).body.stand.lage).toBe('EINGELOEST')
  })

  it('gilt am letzten Tag noch und danach nicht mehr', async () => {
    const tag = (d: string) => new Date(`${d}T00:00:00.000Z`)
    const heute = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())
    const rest = { amountCent: 500, minCent: 1500 }
    await prisma.welcomeVoucher.createMany({
      data: [
        { code: 'WK-AAAA-AAAA', validUntil: tag(heute), ...rest },
        { code: 'WK-BBBB-BBBB', validUntil: tag('2026-01-01'), ...rest },
      ],
    })
    expect((await anDerKasse('WK-AAAA-AAAA', true)).status).toBe(200)
    expect((await anDerKasse('WK-BBBB-BBBB', true)).status).toBe(409)
    expect((await anDerKasse('WK-CCCC-CCCC', false)).body.stand.lage).toBe('UNBEKANNT')
  })

  it('ist für reine Leser gesperrt', async () => {
    anmelden('viewer')
    expect((await anDerKasse('WK-AAAA-AAAA', false)).status).toBe(403)
  })
})
