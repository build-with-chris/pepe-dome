// @vitest-environment node
/**
 * Wochenbild für den WhatsApp-Kanal.
 *
 * Entwürfe und geschlossene Firmenveranstaltungen dürfen nie in einem
 * öffentlichen Kanal landen, auch nicht über eine direkt übergebene id.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import nextConfig from '../../next.config'
import {
  datumsblock,
  detailzeile,
  heuteInMuenchen,
  istTag,
  wochenbildFilter,
  wochenbildText,
  zeitraum,
} from '@/lib/wochenbild/termine'

vi.mock('@/lib/prisma', () => {
  const prisma = { event: { findMany: vi.fn() } }
  return { default: prisma, prisma }
})
vi.mock('@/lib/roles.server', () => ({ requireApiRole: vi.fn() }))

const { GET: holeTermine } = await import('@/app/api/admin/wochenbild/route')
const { GET: holeBild } = await import('@/app/api/admin/wochenbild/bild/route')
const { default: prisma } = await import('@/lib/prisma')
const { requireApiRole } = await import('@/lib/roles.server')
const findMany = prisma.event.findMany as unknown as ReturnType<typeof vi.fn>
const rolle = requireApiRole as unknown as ReturnType<typeof vi.fn>

const START = '2027-01-07'
const termin = (id: string, date: string, rest = {}) => ({
  id,
  title: `Show ${id}`,
  date: new Date(`${date}T00:00:00Z`),
  time: '20:00',
  ...rest,
})
const anfrage = (suche: string) => new NextRequest(`http://localhost/x${suche}`)

beforeEach(() => {
  vi.clearAllMocks()
  rolle.mockResolvedValue({})
  findMany.mockResolvedValue([])
})

describe('Zeitraum', () => {
  it('umfasst 14 Tage samt Starttag', () => {
    const { von, bis } = zeitraum(START)
    expect(von.toISOString()).toBe('2027-01-07T00:00:00.000Z')
    expect(bis.toISOString()).toBe('2027-01-20T00:00:00.000Z')
  })

  it('nimmt den Münchner Tag, nicht den des Servers', () => {
    expect(heuteInMuenchen(new Date('2027-01-06T23:30:00Z'))).toBe('2027-01-07')
  })

  it('lehnt ungültige Tage ab', () => {
    expect(istTag('2027-02-31')).toBe(false)
    expect(istTag('morgen')).toBe(false)
    expect(istTag(START)).toBe(true)
  })

  it('fragt nur veröffentlichte, öffentliche Termine ab', () => {
    expect(wochenbildFilter(START)).toMatchObject({
      status: 'PUBLISHED',
      category: { not: 'BUSINESS' },
    })
  })
})

describe('Text', () => {
  it('sortiert nach Beginn, setzt Titel fett und hängt den WhatsApp-Link an', () => {
    const text = wochenbildText([termin('B', '2027-01-15'), termin('A', '2027-01-08')], START)
    expect(text.indexOf('*Show A*')).toBeGreaterThan(-1)
    expect(text.indexOf('*Show A*')).toBeLessThan(text.indexOf('*Show B*'))
    expect(text).toContain('20:00 Uhr')
    expect(text).toContain('utm_source=whatsapp')
  })

  it('enthält keine Gedankenstriche und keine störenden Sternchen', () => {
    const text = wochenbildText([termin('A', '2027-01-08', { title: 'Nacht* – Varieté' })], START)
    expect(text).not.toMatch(/[–—]/)
    expect(text).toContain('*Nacht, Varieté*')
  })

  it('nennt ausverkauft und bleibt ohne Termine leer', () => {
    expect(detailzeile(termin('A', '2027-01-08', { soldOut: true }))).toContain('ausverkauft')
    expect(wochenbildText([], START)).toBe('')
  })

  it('zeigt bei laufenden Terminen das Ende statt eines vergangenen Beginns', () => {
    const laufend = termin('A', '2027-01-03', { endDate: new Date('2027-01-10T00:00:00Z') })
    expect(datumsblock(laufend, START).oben).toBe('läuft')
    expect(wochenbildText([laufend], START)).toContain('bis So., 10. Jan.')
    expect(wochenbildText([laufend], START)).not.toContain('3. Jan')
  })
})

describe('Routen', () => {
  it('weisen ohne Rolle ab, bevor die Datenbank gefragt wird', async () => {
    rolle.mockResolvedValue({ response: new Response(null, { status: 403 }) })
    expect((await holeTermine(anfrage(''))).status).toBe(403)
    expect((await holeBild(anfrage(`?start=${START}&ids=a`))).status).toBe(403)
    expect(findMany).not.toHaveBeenCalled()
  })

  it('lehnen fehlende oder falsche Angaben ab', async () => {
    expect((await holeTermine(anfrage('?start=quatsch'))).status).toBe(400)
    expect((await holeBild(anfrage(`?start=${START}`))).status).toBe(400)
    expect((await holeBild(anfrage(`?start=${START}&ids=a`))).status).toBe(404)
  })

  it('prüfen beim Bild auch gewählte ids gegen den Filter', async () => {
    await holeBild(anfrage(`?start=${START}&ids=a,b`))
    expect(findMany.mock.calls[0][0].where.AND).toEqual([
      { id: { in: ['a', 'b'] } },
      wochenbildFilter(START),
    ])
  })

  it('zeichnen ohne Eventfoto ein PNG in 1080 x 1920', async () => {
    findMany.mockResolvedValue([termin('A', '2027-01-08')])
    const antwort = await holeBild(anfrage(`?start=${START}&ids=A`))
    const png = Buffer.from(await antwort.arrayBuffer())
    expect(antwort.headers.get('content-type')).toBe('image/png')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1920])
  }, 20000)

  it('bekommen auf Vercel Schriften, Logo und Ersatzfoto mit', () => {
    expect(nextConfig.outputFileTracingIncludes?.['/api/admin/wochenbild/**']).toEqual([
      './public/gutscheine/dome-winterabend.jpg',
      './public/gutscheine/logo-pepe-dome-hell.png',
      './src/lib/vertraege/fonts/*.ttf',
    ])
  })
})
