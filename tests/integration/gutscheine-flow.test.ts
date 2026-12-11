// @vitest-environment node
/**
 * Gutschein von der Bestellung bis zur Einlösung, gegen eine echte Datenbank.
 *
 * Hier zählt, was der Prisma-Mock nicht zeigt: Tabelle und Enum aus der
 * Migration, die eindeutige Nummer und die bedingten Statuswechsel, die
 * doppeltes Bezahlen und doppeltes Einlösen verhindern. Clerk und Resend sind
 * gemockt, das PDF wird wirklich gezeichnet.
 *
 * Läuft nur mit `npm run test:db` gegen eine Wegwerf-Datenbank.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
}))

vi.mock('@/lib/resend', () => ({
  resend: { emails: { send: vi.fn() } },
  DEFAULT_FROM_EMAIL: 'PEPE Dome <info@pepe-dome.de>',
  EMAIL_CONFIG: { BASE_URL: 'https://example.org' },
}))

const { auth, currentUser } = await import('@clerk/nextjs/server')
const { prisma } = await import('@/lib/prisma')
const { resend } = await import('@/lib/resend')
const bestellen = await import('@/app/api/gutscheine/bestellen/route')
const einzeln = await import('@/app/api/admin/gutscheine/[id]/route')
const pdf = await import('@/app/api/admin/gutscheine/[id]/pdf/route')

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

let ip = 0
async function bestelle(tickets: 2 | 4) {
  ip += 1
  const res = await bestellen.POST(
    new NextRequest('http://localhost/api/gutscheine/bestellen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `198.51.100.${ip}` },
      body: JSON.stringify({
        tickets,
        buyerName: 'Jona Beispiel',
        buyerEmail: 'jona@example.org',
        locale: 'de',
        fuer: 'Mara',
        gruss: 'Viel Spaß!',
        einverstanden: true,
        website: '',
        fillMs: 9000,
      }),
    })
  )
  expect(res.status).toBe(201)
  const { data } = await res.json()
  return prisma.voucherOrder.findUniqueOrThrow({ where: { number: data.number } })
}

function aktion(id: string, name: string) {
  return einzeln.PATCH(
    new NextRequest(`http://localhost/api/admin/gutscheine/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ aktion: name }),
    }),
    { params: Promise.resolve({ id }) }
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('GUTSCHEINE_AKTIV', 'true')
  senden.mockResolvedValue({ data: { id: 'mail-1' }, error: null } as never)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('Gutschein: bestellen, bezahlen, einlösen', () => {
  it('führt eine Bestellung einmal durch alle Schritte', async () => {
    const bestellt = await bestelle(4)
    expect(bestellt).toMatchObject({
      status: 'BESTELLT',
      tickets: 4,
      priceCent: 5500,
      recipientName: 'Mara',
      validUntil: null,
    })

    // Vor der Zahlung gibt es weder PDF noch Einlösung.
    anmelden('editor')
    expect((await aktion(bestellt.id, 'eingeloest')).status).toBe(409)
    const zuFrueh = await pdf.GET(new NextRequest('http://localhost/x'), {
      params: Promise.resolve({ id: bestellt.id }),
    })
    expect(zuFrueh.status).toBe(409)

    anmelden('super_admin')
    senden.mockClear()
    expect((await aktion(bestellt.id, 'bezahlt')).status).toBe(200)

    const bezahlt = await prisma.voucherOrder.findUniqueOrThrow({ where: { id: bestellt.id } })
    expect(bezahlt.status).toBe('BEZAHLT')
    expect(bezahlt.paidBy).toBe('user-super_admin')
    expect(bezahlt.voucherSentAt).toBeInstanceOf(Date)
    expect(bezahlt.validUntil?.toISOString().slice(4)).toBe('-12-31T00:00:00.000Z')
    expect(bezahlt.validUntil!.getUTCFullYear()).toBe(bezahlt.paidAt!.getUTCFullYear() + 3)

    // Genau eine Mail, mit echtem PDF im Anhang.
    expect(senden).toHaveBeenCalledTimes(1)
    const anhang = senden.mock.calls[0][0].attachments?.[0]
    expect(Buffer.from(anhang!.content as Buffer).subarray(0, 5).toString()).toBe('%PDF-')

    // Ein zweiter Klick auf „Zahlung eingegangen“ verschickt nichts noch einmal.
    senden.mockClear()
    expect((await aktion(bestellt.id, 'bezahlt')).status).toBe(409)
    expect(senden).not.toHaveBeenCalled()

    anmelden('editor')
    const datei = await pdf.GET(new NextRequest('http://localhost/x'), {
      params: Promise.resolve({ id: bestellt.id }),
    })
    expect(datei.status).toBe(200)
    expect(Buffer.from(await datei.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-')

    expect((await aktion(bestellt.id, 'eingeloest')).status).toBe(200)
    const eingeloest = await prisma.voucherOrder.findUniqueOrThrow({ where: { id: bestellt.id } })
    expect(eingeloest.status).toBe('EINGELOEST')
    expect(eingeloest.redeemedBy).toBe('user-editor')

    // Dieselbe Nummer gilt kein zweites Mal und lässt sich nicht mehr stornieren.
    expect((await aktion(bestellt.id, 'eingeloest')).status).toBe(409)
    anmelden('super_admin')
    expect((await aktion(bestellt.id, 'storniert')).status).toBe(409)
  }, 60_000)

  it('macht einen stornierten Gutschein ungültig', async () => {
    const bestellt = await bestelle(2)
    anmelden('super_admin')
    expect((await aktion(bestellt.id, 'bezahlt')).status).toBe(200)
    expect((await aktion(bestellt.id, 'storniert')).status).toBe(200)

    anmelden('editor')
    expect((await aktion(bestellt.id, 'eingeloest')).status).toBe(409)
    const pdfDanach = await pdf.GET(new NextRequest('http://localhost/x'), {
      params: Promise.resolve({ id: bestellt.id }),
    })
    expect(pdfDanach.status).toBe(409)
  }, 60_000)

  it('vergibt jede Nummer nur einmal', async () => {
    const eins = await bestelle(2)
    await expect(
      prisma.voucherOrder.create({
        data: {
          number: eins.number,
          tickets: 2,
          priceCent: 3000,
          buyerName: 'Kim Beispiel',
          buyerEmail: 'kim@example.org',
        },
      })
    ).rejects.toMatchObject({ code: 'P2002' })
  })
})
