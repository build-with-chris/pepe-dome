// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

/**
 * IndexNow meldet geänderte Seiten an Bing und Co. Drei Dinge hängen an
 * diesen Tests:
 *
 *   1. Die Meldung darf das Speichern im Admin nie scheitern lassen, auch
 *      wenn IndexNow nicht antwortet oder ablehnt.
 *   2. Nur die Produktion meldet. Sonst kämen aus lokalen Läufen und
 *      Vorschau-Deployments Meldungen für Stände, die gar nicht live sind.
 *   3. Schlüssel im Code und Datei in public/ müssen zusammenpassen, sonst
 *      lehnt IndexNow jede Meldung mit 403 ab, ohne dass es jemand merkt.
 */

const afterMock = vi.fn()
vi.mock('next/server', () => ({ after: (fn: () => unknown) => afterMock(fn) }))

import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_KEY,
  INDEXNOW_KEY_LOCATION,
  artikelPfade,
  eventPfade,
  meldeImHintergrund,
  meldeUrls,
  oeffentlichBetroffen,
  sollMelden,
} from '@/lib/indexnow'

const PRODUKTION = { VERCEL_ENV: 'production' } as unknown as NodeJS.ProcessEnv

function antwort(status: number): Response {
  return new Response(null, { status })
}

describe('Schlüsseldatei', () => {
  it('liegt in public/ und enthält genau den Schlüssel aus dem Code', () => {
    const datei = path.join(process.cwd(), 'public', `${INDEXNOW_KEY}.txt`)
    expect(readFileSync(datei, 'utf-8').trim()).toBe(INDEXNOW_KEY)
  })

  it('wird unter der eigenen Domain angegeben', () => {
    expect(INDEXNOW_KEY_LOCATION).toBe(`https://www.pepe-dome.de/${INDEXNOW_KEY}.txt`)
  })

  it('erfüllt das Format, das IndexNow verlangt', () => {
    expect(INDEXNOW_KEY).toMatch(/^[a-zA-Z0-9-]{8,128}$/)
  })
})

describe('sollMelden', () => {
  it('meldet nur aus der Vercel-Produktion', () => {
    expect(sollMelden(PRODUKTION)).toBe(true)
    expect(sollMelden({ VERCEL_ENV: 'preview' } as unknown as NodeJS.ProcessEnv)).toBe(false)
    expect(sollMelden({ VERCEL_ENV: 'development' } as unknown as NodeJS.ProcessEnv)).toBe(false)
    expect(sollMelden({} as NodeJS.ProcessEnv)).toBe(false)
  })
})

describe('oeffentlichBetroffen', () => {
  it.each([
    ['DRAFT', 'PUBLISHED', true],
    ['PUBLISHED', 'PUBLISHED', true],
    ['PUBLISHED', 'ARCHIVED', true],
    ['PUBLISHED', 'DRAFT', true],
    ['DRAFT', 'DRAFT', false],
    ['ARCHIVED', 'ARCHIVED', false],
    [null, 'DRAFT', false],
    [undefined, 'PUBLISHED', true],
  ] as const)('%s → %s: %s', (vorher, nachher, erwartet) => {
    expect(oeffentlichBetroffen(vorher, nachher)).toBe(erwartet)
  })
})

describe('Pfade', () => {
  it('nennt für einen Termin Detailseite, Liste und Startseite in beiden Sprachen', () => {
    expect(eventPfade('circus-poetry')).toEqual([
      '/de/events/circus-poetry',
      '/de/events',
      '/de',
      '/en/events/circus-poetry',
      '/en/events',
      '/en',
    ])
  })

  it('nennt die englische Artikelseite nur, wenn es die Übersetzung gibt', () => {
    expect(artikelPfade('neu-im-dome', ['de'])).toEqual([
      '/de/news/neu-im-dome',
      '/de/news',
      '/en/news',
    ])
    expect(artikelPfade('neu-im-dome', ['de', 'en'])).toEqual([
      '/de/news/neu-im-dome',
      '/en/news/neu-im-dome',
      '/de/news',
      '/en/news',
    ])
  })
})

describe('meldeUrls', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(console, 'info').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('schickt Host, Schlüssel und absolute Adressen ohne Doppelte', async () => {
    const fetchFn = vi.fn().mockResolvedValue(antwort(202))

    const ok = await meldeUrls(['/de/events/x', '/de/events', '/de/events'], fetchFn)

    expect(ok).toBe(true)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe(INDEXNOW_ENDPOINT)
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/json; charset=utf-8')
    expect(JSON.parse(init.body)).toEqual({
      host: 'www.pepe-dome.de',
      key: INDEXNOW_KEY,
      keyLocation: INDEXNOW_KEY_LOCATION,
      urlList: ['https://www.pepe-dome.de/de/events/x', 'https://www.pepe-dome.de/de/events'],
    })
  })

  it('wirft nicht, wenn IndexNow ablehnt', async () => {
    const fetchFn = vi.fn().mockResolvedValue(antwort(403))
    await expect(meldeUrls(['/de'], fetchFn)).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })

  it('wirft nicht, wenn IndexNow nicht erreichbar ist', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('ECONNRESET'))
    await expect(meldeUrls(['/de'], fetchFn)).resolves.toBe(false)
  })

  it('schickt nichts ohne Adressen', async () => {
    const fetchFn = vi.fn()
    await expect(meldeUrls([], fetchFn)).resolves.toBe(false)
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('meldeImHintergrund', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    afterMock.mockReset()
    fetchMock.mockReset().mockResolvedValue(antwort(200))
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'info').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('meldet ausserhalb der Produktion gar nicht', () => {
    meldeImHintergrund(['/de'], {} as NodeJS.ProcessEnv)
    expect(afterMock).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('legt die Meldung in der Produktion hinter die Antwort', async () => {
    meldeImHintergrund(['/de'], PRODUKTION)

    expect(afterMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).not.toHaveBeenCalled()

    // after() führt die Aufgabe erst aus, wenn die Antwort raus ist.
    await afterMock.mock.calls[0][0]()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('meldet direkt, wenn es ausserhalb einer Anfrage kein after() gibt', async () => {
    afterMock.mockImplementation(() => {
      throw new Error('`after` was called outside a request scope')
    })

    meldeImHintergrund(['/de'], PRODUKTION)

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })
})
