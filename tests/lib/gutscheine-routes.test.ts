// @vitest-environment node
/**
 * Routen des Gutscheinverkaufs: die öffentliche Bestellung und die
 * Statuswechsel im Admin.
 *
 * Läuft gegen einen Prisma-Mock. Die Rollenprüfung ist echt, gemockt wird nur
 * Clerk darunter. Mailversand und PDF sind gemockt: Hier zählt, wann sie
 * ausgelöst werden und wann nicht. Alle Namen und Adressen sind erfunden.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { Prisma } from '@prisma/client'

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
}))

vi.mock('@/lib/prisma', () => {
  const prisma = {
    voucherOrder: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  }
  return { default: prisma, prisma }
})

vi.mock('@/lib/resend', () => ({
  resend: { emails: { send: vi.fn() } },
  DEFAULT_FROM_EMAIL: 'PEPE Dome <info@pepe-dome.de>',
  EMAIL_CONFIG: { BASE_URL: 'https://example.org' },
}))

vi.mock('@/lib/gutscheine/pdf', async (original) => ({
  ...(await original<typeof import('@/lib/gutscheine/pdf')>()),
  renderGutscheinPdf: vi.fn(async () => Buffer.from('%PDF-test')),
}))

const { auth, currentUser } = await import('@clerk/nextjs/server')
const { prisma } = await import('@/lib/prisma')
const { resend } = await import('@/lib/resend')
const { renderGutscheinPdf } = await import('@/lib/gutscheine/pdf')
const bestellen = await import('@/app/api/gutscheine/bestellen/route')
const liste = await import('@/app/api/admin/gutscheine/route')
const einzeln = await import('@/app/api/admin/gutscheine/[id]/route')
const pdf = await import('@/app/api/admin/gutscheine/[id]/pdf/route')

const db = (prisma as unknown as {
  voucherOrder: Record<
    'findMany' | 'findUnique' | 'create' | 'update' | 'updateMany',
    ReturnType<typeof vi.fn>
  >
}).voucherOrder
const senden = vi.mocked(resend.emails.send)

function anmelden(role: string | null) {
  vi.mocked(auth).mockResolvedValue({ userId: role ? 'user-1' : null } as never)
  vi.mocked(currentUser).mockResolvedValue(
    role
      ? ({
          id: 'user-1',
          primaryEmailAddressId: 'e1',
          emailAddresses: [{ id: 'e1', emailAddress: 'team@example.org' }],
          publicMetadata: { role },
        } as never)
      : null
  )
}

const zeile = {
  id: 'g1',
  number: 'PD-7K3M-Q9XF',
  status: 'BESTELLT',
  tickets: 2,
  priceCent: 3000,
  buyerName: 'Jona Beispiel',
  buyerEmail: 'jona@example.org',
  locale: 'de',
  recipientName: 'Mara',
  greeting: null,
  giverName: null,
  validUntil: null as Date | null,
  voucherSentAt: null as Date | null,
}
const bezahlt = { ...zeile, status: 'BEZAHLT', validUntil: new Date(Date.UTC(2029, 11, 31)) }

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('GUTSCHEINE_AKTIV', 'true')
  senden.mockResolvedValue({ data: { id: 'mail-1' }, error: null } as never)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('POST /api/gutscheine/bestellen', () => {
  let ip = 0
  function anfrage(body: unknown) {
    // Jede Anfrage von einer eigenen Adresse, sonst greift das Rate-Limit.
    ip += 1
    return new NextRequest('http://localhost/api/gutscheine/bestellen', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `203.0.113.${ip}` },
    })
  }

  const gueltig = {
    tickets: 4,
    buyerName: 'Jona Beispiel',
    buyerEmail: 'Jona@Example.org',
    locale: 'de',
    fuer: 'Mara',
    gruss: '',
    einverstanden: true,
    website: '',
    fillMs: 8000,
  }

  beforeEach(() => {
    db.create.mockImplementation(async ({ data }) => ({ id: 'g1', ...data }))
  })

  it('antwortet mit 503, solange der Verkauf aus ist', async () => {
    vi.stubEnv('GUTSCHEINE_AKTIV', '')
    const res = await bestellen.POST(anfrage(gueltig))
    expect(res.status).toBe(503)
    expect(db.create).not.toHaveBeenCalled()
  })

  it('legt die Bestellung mit dem Preis des Pakets an und nennt die Bankdaten', async () => {
    const res = await bestellen.POST(anfrage(gueltig))
    expect(res.status).toBe(201)

    const { data } = db.create.mock.calls[0][0]
    expect(data).toMatchObject({
      tickets: 4,
      priceCent: 5500,
      buyerEmail: 'jona@example.org',
      recipientName: 'Mara',
      greeting: null,
    })
    expect(data.number).toMatch(/^PD-/)

    const body = await res.json()
    expect(body.data).toMatchObject({ number: data.number, priceCent: 5500 })
    expect(body.data.konto.iban).toMatch(/^DE/)
  })

  it('nimmt den Preis nie aus der Anfrage', async () => {
    await bestellen.POST(anfrage({ ...gueltig, priceCent: 1, tickets: 2 }))
    expect(db.create.mock.calls[0][0].data.priceCent).toBe(3000)
  })

  it('schickt eine Mail an die Käuferin und eine ans Team', async () => {
    await bestellen.POST(anfrage(gueltig))
    expect(senden).toHaveBeenCalledTimes(2)
    const empfaenger = senden.mock.calls.map(([mail]) => mail.to)
    expect(empfaenger).toEqual(['jona@example.org', 'info@pepe-dome.de'])
  })

  it('bleibt bei der Bestellung, auch wenn die Mail scheitert', async () => {
    senden.mockRejectedValue(new Error('Resend nicht erreichbar'))
    const res = await bestellen.POST(anfrage(gueltig))
    expect(res.status).toBe(201)
    expect((await res.json()).data.konto.iban).toBeTruthy()
  })

  it('würfelt neu, wenn die Nummer schon vergeben ist', async () => {
    db.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('doppelt', { code: 'P2002', clientVersion: 'test' })
    )
    const res = await bestellen.POST(anfrage(gueltig))
    expect(res.status).toBe(201)
    expect(db.create).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['ein gefülltes Honeypot-Feld', { website: 'http://spam.example' }],
    ['ein zu schnelles Absenden', { fillMs: 200 }],
    ['eine Anfrage ohne Formular', { fillMs: undefined }],
  ])('verwirft %s still: gleiche Antwort, keine Bestellung, keine Mail', async (_was, aenderung) => {
    const res = await bestellen.POST(anfrage({ ...gueltig, ...aenderung }))
    expect(res.status).toBe(201)
    expect(db.create).not.toHaveBeenCalled()
    expect(senden).not.toHaveBeenCalled()
  })

  it.each([
    ['ohne Zustimmung', { einverstanden: false }],
    ['mit unbekanntem Paket', { tickets: 10 }],
    ['ohne Mailadresse', { buyerEmail: '' }],
  ])('lehnt eine Bestellung %s mit 400 ab', async (_was, aenderung) => {
    const res = await bestellen.POST(anfrage({ ...gueltig, ...aenderung }))
    expect(res.status).toBe(400)
    expect(db.create).not.toHaveBeenCalled()
  })

  it('lehnt kaputtes JSON mit 400 ab', async () => {
    expect((await bestellen.POST(anfrage('{kaputt'))).status).toBe(400)
  })
})

describe('Admin-Routen', () => {
  const params = { params: Promise.resolve({ id: 'g1' }) }
  const aktion = (name: unknown) =>
    new NextRequest('http://localhost/api/admin/gutscheine/g1', {
      method: 'PATCH',
      body: JSON.stringify({ aktion: name }),
      headers: { 'Content-Type': 'application/json' },
    })
  const get = () => new NextRequest('http://localhost/api/admin/gutscheine/g1/pdf')

  describe('wer hinein darf', () => {
    it('weist ohne Login alles mit 401 ab', async () => {
      anmelden(null)
      expect((await liste.GET()).status).toBe(401)
      expect((await einzeln.PATCH(aktion('eingeloest'), params)).status).toBe(401)
      expect((await pdf.GET(get(), params)).status).toBe(401)
      expect(db.findMany).not.toHaveBeenCalled()
    })

    it('zeigt einem Viewer weder Liste noch PDF', async () => {
      anmelden('viewer')
      expect((await liste.GET()).status).toBe(403)
      expect((await pdf.GET(get(), params)).status).toBe(403)
      expect((await einzeln.PATCH(aktion('eingeloest'), params)).status).toBe(403)
    })

    it.each(['bezahlt', 'erneut-senden', 'storniert', 'gibt-es-nicht'])(
      'lässt einen Editor nicht „%s“ auslösen',
      async (name) => {
        anmelden('editor')
        expect((await einzeln.PATCH(aktion(name), params)).status).toBe(403)
        expect(db.updateMany).not.toHaveBeenCalled()
        expect(senden).not.toHaveBeenCalled()
      }
    )

    it('lässt einen Editor die Liste sehen', async () => {
      anmelden('editor')
      db.findMany.mockResolvedValue([zeile])
      const res = await liste.GET()
      expect(res.status).toBe(200)
      expect((await res.json()).bestellungen).toHaveLength(1)
    })
  })

  describe('Zahlung eingegangen', () => {
    beforeEach(() => anmelden('super_admin'))

    it('setzt Status und Ablaufdatum, verschickt das PDF und vermerkt den Versand', async () => {
      db.findUnique.mockResolvedValueOnce(zeile).mockResolvedValueOnce(bezahlt)
      db.updateMany.mockResolvedValue({ count: 1 })
      db.update.mockResolvedValue({ ...bezahlt, voucherSentAt: new Date() })

      const res = await einzeln.PATCH(aktion('bezahlt'), params)
      expect(res.status).toBe(200)

      const wechsel = db.updateMany.mock.calls[0][0]
      expect(wechsel.where).toEqual({ id: 'g1', status: 'BESTELLT' })
      expect(wechsel.data).toMatchObject({ status: 'BEZAHLT', paidBy: 'user-1' })
      expect(wechsel.data.validUntil).toBeInstanceOf(Date)

      expect(renderGutscheinPdf).toHaveBeenCalledTimes(1)
      const mail = senden.mock.calls[0][0]
      expect(mail.to).toBe('jona@example.org')
      expect(mail.attachments?.[0].filename).toBe('Pepe-Dome-Gutschein-PD-7K3M-Q9XF.pdf')
      expect(db.update.mock.calls[0][0].data.voucherSentAt).toBeInstanceOf(Date)
    })

    it('verschickt nichts, wenn die Bestellung nicht mehr auf Zahlung wartet', async () => {
      db.findUnique.mockResolvedValue(bezahlt)
      db.updateMany.mockResolvedValue({ count: 0 })

      const res = await einzeln.PATCH(aktion('bezahlt'), params)
      expect(res.status).toBe(409)
      expect(senden).not.toHaveBeenCalled()
    })

    it('bleibt bezahlt und meldet den Fehler, wenn die Mail scheitert', async () => {
      db.findUnique.mockResolvedValueOnce(zeile).mockResolvedValueOnce(bezahlt)
      db.updateMany.mockResolvedValue({ count: 1 })
      senden.mockResolvedValue({ data: null, error: { message: 'Postfach voll' } } as never)

      const res = await einzeln.PATCH(aktion('bezahlt'), params)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.mailFehler).toBe('Postfach voll')
      expect(body.bestellung.status).toBe('BEZAHLT')
      expect(db.update).not.toHaveBeenCalled()
    })

    it('schickt einen bezahlten Gutschein erneut, ohne den Status anzufassen', async () => {
      db.findUnique.mockResolvedValue(bezahlt)
      db.update.mockResolvedValue({ ...bezahlt, voucherSentAt: new Date() })

      const res = await einzeln.PATCH(aktion('erneut-senden'), params)
      expect(res.status).toBe(200)
      expect(db.updateMany).not.toHaveBeenCalled()
      expect(senden).toHaveBeenCalledTimes(1)
    })

    it('schickt nichts erneut, solange nicht bezahlt ist', async () => {
      db.findUnique.mockResolvedValue(zeile)
      const res = await einzeln.PATCH(aktion('erneut-senden'), params)
      expect(res.status).toBe(409)
      expect(senden).not.toHaveBeenCalled()
    })
  })

  describe('Einlösen und Stornieren', () => {
    it('löst als Editor einen bezahlten Gutschein ein', async () => {
      anmelden('editor')
      db.findUnique.mockResolvedValue(bezahlt)
      db.updateMany.mockResolvedValue({ count: 1 })

      const res = await einzeln.PATCH(aktion('eingeloest'), params)
      expect(res.status).toBe(200)
      const wechsel = db.updateMany.mock.calls[0][0]
      expect(wechsel.where).toEqual({ id: 'g1', status: 'BEZAHLT' })
      expect(wechsel.data).toMatchObject({ status: 'EINGELOEST', redeemedBy: 'user-1' })
      expect(senden).not.toHaveBeenCalled()
    })

    it('löst denselben Gutschein kein zweites Mal ein', async () => {
      anmelden('editor')
      db.findUnique.mockResolvedValue({ ...bezahlt, status: 'EINGELOEST' })
      db.updateMany.mockResolvedValue({ count: 0 })

      const res = await einzeln.PATCH(aktion('eingeloest'), params)
      expect(res.status).toBe(409)
      expect((await res.json()).error).toMatch(/schon eingelöst/)
    })

    it('löst einen unbezahlten Gutschein nicht ein', async () => {
      anmelden('editor')
      db.findUnique.mockResolvedValue(zeile)
      db.updateMany.mockResolvedValue({ count: 0 })

      const res = await einzeln.PATCH(aktion('eingeloest'), params)
      expect(res.status).toBe(409)
      expect((await res.json()).error).toMatch(/nicht bezahlt/)
    })

    it('storniert nur, was noch nicht eingelöst ist', async () => {
      anmelden('super_admin')
      db.findUnique.mockResolvedValue(bezahlt)
      db.updateMany.mockResolvedValue({ count: 1 })

      await einzeln.PATCH(aktion('storniert'), params)
      expect(db.updateMany.mock.calls[0][0].where).toEqual({
        id: 'g1',
        status: { in: ['BESTELLT', 'BEZAHLT'] },
      })
    })

    it('meldet 404 für eine unbekannte Bestellung', async () => {
      anmelden('super_admin')
      db.findUnique.mockResolvedValue(null)
      expect((await einzeln.PATCH(aktion('bezahlt'), params)).status).toBe(404)
    })
  })

  describe('PDF', () => {
    beforeEach(() => anmelden('editor'))

    it('gibt das PDF eines bezahlten Gutscheins aus', async () => {
      db.findUnique.mockResolvedValue(bezahlt)
      const res = await pdf.GET(get(), params)
      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Type')).toBe('application/pdf')
    })

    it('gibt vor der Zahlung kein PDF heraus', async () => {
      db.findUnique.mockResolvedValue(zeile)
      const res = await pdf.GET(get(), params)
      expect(res.status).toBe(409)
      expect(renderGutscheinPdf).not.toHaveBeenCalled()
    })
  })
})
