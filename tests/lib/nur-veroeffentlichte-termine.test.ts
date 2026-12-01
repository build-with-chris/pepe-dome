/**
 * Archivierte Termine und Entwürfe gehören nicht auf die Website.
 *
 * Aus der Terminliste fielen sie schon immer heraus. Die Detailseite fragte
 * aber nur nach dem Slug, und so blieb ein archivierter Termin über den
 * direkten Link samt Ticket-Knopf erreichbar. Im Dezember 2026 stand dadurch
 * auf der englischen Seite Magic Moments am 5. statt am 6. Dezember, und der
 * abgesagte Freitag von Circus & Poetry war weiter buchbar. Dasselbe galt für
 * Termine in Newsletter-Ausgaben.
 *
 * Läuft gegen einen Prisma-Mock und prüft, dass jede dieser Abfragen den
 * Status mitschickt.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/prisma', () => {
  const prisma = {
    event: { findFirst: vi.fn(), findMany: vi.fn() },
    article: { findMany: vi.fn() },
  }
  return { default: prisma, prisma }
})

const { getEventBySlug, ohneErsatzdaten } = await import('@/lib/db-data')
const { buildViewModelFromNewsletter } = await import('@/lib/newsletter-content')
const { prisma } = await import('@/lib/prisma')
const db = prisma as unknown as {
  event: { findFirst: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> }
  article: { findMany: ReturnType<typeof vi.fn> }
}

beforeEach(() => {
  vi.clearAllMocks()
  db.event.findFirst.mockResolvedValue(null)
  db.event.findMany.mockResolvedValue([])
  db.article.findMany.mockResolvedValue([])
})

describe('Detailseite eines Termins', () => {
  it('fragt nur veröffentlichte Termine ab', async () => {
    await ohneErsatzdaten(() => getEventBySlug('magic-moments-1791451906369', 'en'))

    expect(db.event.findFirst).toHaveBeenCalledTimes(1)
    expect(db.event.findFirst.mock.calls[0][0].where).toEqual({
      slug: 'magic-moments-1791451906369',
      status: 'PUBLISHED',
    })
  })

  it('liefert nichts, wenn der Termin nicht veröffentlicht ist', async () => {
    const event = await ohneErsatzdaten(() => getEventBySlug('circus-poetry-1793784238526'))
    expect(event).toBeNull()
  })
})

describe('Termine und Artikel im Newsletter', () => {
  it('lädt nur veröffentlichte Inhalte, für Mail, Vorschau und Webansicht', async () => {
    const block = (contentType: string, contentId: string, orderPosition: number) => ({
      contentType,
      contentId,
      sectionHeading: null,
      sectionDescription: null,
      orderPosition,
      showImage: true,
    })

    const vm = await buildViewModelFromNewsletter(
      {
        slug: '2026-12-test',
        status: 'SENT',
        subject: 'Test',
        preheader: null,
        introText: null,
        heroImageUrl: null,
        heroTitle: null,
        heroSubtitle: null,
        heroCTALabel: null,
        heroCTAUrl: null,
        content: [block('EVENT', 'archiviert', 0), block('ARTICLE', 'entwurf', 1)],
      } as never,
      { baseUrl: 'https://www.pepe-dome.de', target: 'web' }
    )

    expect(db.event.findMany.mock.calls[0][0].where.status).toBe('PUBLISHED')
    expect(db.article.findMany.mock.calls[0][0].where.status).toBe('PUBLISHED')
    // Die Datenbank liefert nichts zurück, also steht auch nichts in der Ausgabe
    const items = vm.sections.flatMap((section) => section.items)
    expect(items).toHaveLength(0)
  })
})
