/** Buchungsdialog: Fehler, Doppelklick, Kinderkurs, Warteliste. Die Routen sind nachgestellt. */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import BuchungsDialog from '@/components/buchung/BuchungsDialog'
import type { TerminAntwort } from '@/components/buchung/typen'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: any) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

// jsdom kennt <dialog>, aber nicht seine Methoden.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

const TAG = 86_400_000
const inTagen = (n: number) => new Date(Date.now() + n * TAG).toISOString()

function antwort(termin: Partial<TerminAntwort['termin']> = {}, rest: Partial<TerminAntwort> = {}): TerminAntwort {
  return {
    angemeldet: true,
    name: 'Kim Beispiel',
    kinder: [],
    ...rest,
    termin: {
      id: 't1',
      courseId: 'k1',
      slug: 'testkurs',
      kurs: 'Testkurs',
      area: 'AKROBATIK',
      target: 'erwachsene',
      alter: null,
      trainer: 'Robin Beispiel',
      beginn: inTagen(5),
      ende: inTagen(5.05),
      hinweis: null,
      lage: 'FREI',
      freiePlaetze: null,
      fuerKinder: false,
      auchKinder: false,
      urbanSports: false,
      wellpass: false,
      beschreibung: 'Beschreibung',
      fuerWen: 'alle',
      kostenlosBis: inTagen(4),
      kaufbar: [],
      tarife: [{ art: 'VOR_ORT', id: 'p1', name: 'Einzelstunde', priceCent: 1000 }],
      gebucht: false,
      warteliste: null,
      ...termin,
    },
  }
}

const json = (status: number, inhalt: unknown) => new Response(JSON.stringify(inhalt), { status })
const holen = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
const gesendet = (pfad: string) => holen.mock.calls.filter(([url, init]) => url === pfad && init.method === 'POST')

/** Antworten je Aufruf von GET termine, die letzte gilt weiter. */
function server(termine: TerminAntwort[], buchen: () => Promise<Response>) {
  let i = 0
  holen.mockImplementation(async (url) => {
    if (url.startsWith('/api/buchung/termine/')) {
      return json(200, { data: termine[Math.min(i++, termine.length - 1)] })
    }
    return buchen()
  })
}

const oeffne = () => render(<BuchungsDialog lang="de" terminId="t1" onClose={() => {}} />)

beforeEach(() => {
  holen.mockReset()
  vi.stubGlobal('fetch', holen)
})

describe('BuchungsDialog', () => {
  it('zeigt den Fehler vom Server und lädt den Termin neu', async () => {
    server([antwort(), antwort({ lage: 'AUSGEBUCHT', tarife: [] })], async () =>
      json(409, { error: { code: 'AUSGEBUCHT', message: 'Der Kurs ist inzwischen ausgebucht.' } })
    )
    oeffne()
    fireEvent.click(await screen.findByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Zahlungspflichtig buchen' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Der Kurs ist inzwischen ausgebucht.')
    expect(await screen.findByRole('button', { name: 'Auf die Warteliste' })).toBeInTheDocument()
    expect(screen.queryByText('Dein Platz ist gebucht')).not.toBeInTheDocument()
  })

  it('sendet bei einem Doppelklick nur einmal und bestätigt erst nach der Antwort', async () => {
    let fertig = (_: Response) => {}
    server([antwort()], () => new Promise((r) => (fertig = r)))
    oeffne()
    fireEvent.click(await screen.findByRole('checkbox'))
    const formular = screen.getByRole('button', { name: 'Zahlungspflichtig buchen' }).closest('form')!
    act(() => {
      // Beide Ereignisse vor dem nächsten Rendern, wie bei einem schnellen Doppelklick.
      formular.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      formular.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    await waitFor(() => expect(gesendet('/api/buchung/buchen')).toHaveLength(1))
    expect(screen.queryByText('Dein Platz ist gebucht')).not.toBeInTheDocument()
    await act(async () => fertig(json(200, { data: { buchung: 'b1', weiter: null } })))

    expect(await screen.findByText('Dein Platz ist gebucht')).toBeInTheDocument()
    expect(gesendet('/api/buchung/buchen')).toHaveLength(1)
    expect(JSON.parse(String(gesendet('/api/buchung/buchen')[0][1].body))).toEqual({
      sessionId: 't1',
      participantId: null,
      tarif: { art: 'VOR_ORT', id: 'p1' },
      agb: true,
    })
    expect(screen.getByRole('link', { name: 'Kalenderdatei laden' })).toHaveAttribute(
      'href',
      '/api/buchung/buchungen/b1/kalender'
    )
  })

  it('verlangt bei Kinderkursen ein Kind, bevor man buchen kann', async () => {
    const kinder = [
      { id: 'a', firstName: 'Ada', birthYear: 2018 },
      { id: 'b', firstName: 'Bo', birthYear: 2020 },
    ]
    server([antwort({ fuerKinder: true }, { kinder })], async () =>
      json(200, { data: { buchung: 'b1', weiter: null } })
    )
    oeffne()
    const bo = await screen.findByRole('radio', { name: 'Bo (2020)' })
    expect(screen.queryByRole('button', { name: 'Zahlungspflichtig buchen' })).not.toBeInTheDocument()

    fireEvent.click(bo)
    fireEvent.click(await screen.findByRole('checkbox'))
    expect(holen.mock.calls.map(([url]) => url)).toContain('/api/buchung/termine/t1?kind=b')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zahlungspflichtig buchen' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Zahlungspflichtig buchen' }))
    await screen.findByText('Dein Platz ist gebucht')
    expect(JSON.parse(String(gesendet('/api/buchung/buchen')[0][1].body)).participantId).toBe('b')
  })

  it('fragt ohne angelegtes Kind nach Vorname, Geburtsjahr und Notfallnummer', async () => {
    server([antwort({ fuerKinder: true })], async () => json(500, {}))
    oeffne()
    expect(await screen.findByLabelText('Vorname des Kindes')).toBeRequired()
    expect(screen.getByLabelText('Geburtsjahr')).toBeRequired()
    expect(screen.getByLabelText('Telefonnummer für den Notfall')).toBeRequired()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('fragt beim Workshop erst, für wen der Platz ist, und nennt das Kind zuerst', async () => {
    server([antwort({ auchKinder: true })], async () => json(200, { data: { buchung: 'b1', weiter: null } }))
    oeffne()
    const [erste, zweite, ...rest] = await screen.findAllByRole('radio')
    expect(rest).toHaveLength(0)
    expect(erste).toBe(screen.getByRole('radio', { name: 'Für mein Kind' }))
    expect(zweite).toBe(screen.getByRole('radio', { name: 'Für mich' }))
    expect(erste).not.toBeChecked()
    expect(zweite).not.toBeChecked()
    expect(screen.queryByRole('button', { name: 'Zahlungspflichtig buchen' })).not.toBeInTheDocument()

    fireEvent.click(zweite)
    expect(await screen.findByRole('button', { name: 'Zahlungspflichtig buchen' })).toBeInTheDocument()
    // Beim Umschalten auf das Kind darf die alte Wahl nicht buchbar bleiben.
    fireEvent.click(erste)
    expect(screen.getByLabelText('Vorname des Kindes')).toBeRequired()
    expect(screen.queryByRole('button', { name: 'Zahlungspflichtig buchen' })).not.toBeInTheDocument()
  })

  it('wählt beim Workshop das einzige Kind vor und lässt trotzdem für sich buchen', async () => {
    server([antwort({ auchKinder: true }, { kinder: [{ id: 'a', firstName: 'Ada', birthYear: 2015 }] })], async () =>
      json(200, { data: { buchung: 'b1', weiter: null } })
    )
    oeffne()
    expect(await screen.findByRole('radio', { name: 'Ada (2015)' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Für ein weiteres Kind' })).not.toBeChecked()
    expect(holen.mock.calls.map(([url]) => url)).toContain('/api/buchung/termine/t1?kind=a')

    fireEvent.click(screen.getByRole('radio', { name: 'Für mich' }))
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Für mich' })).toBeChecked())
    fireEvent.click(await screen.findByRole('checkbox'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zahlungspflichtig buchen' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Zahlungspflichtig buchen' }))
    await screen.findByText('Dein Platz ist gebucht')
    expect(JSON.parse(String(gesendet('/api/buchung/buchen')[0][1].body)).participantId).toBeNull()
  })

  it('bucht beim Workshop für das vorgewählte Kind', async () => {
    server([antwort({ auchKinder: true }, { kinder: [{ id: 'a', firstName: 'Ada', birthYear: 2015 }] })], async () =>
      json(200, { data: { buchung: 'b1', weiter: null } })
    )
    oeffne()
    fireEvent.click(await screen.findByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Zahlungspflichtig buchen' }))
    await screen.findByText('Dein Platz ist gebucht')
    expect(JSON.parse(String(gesendet('/api/buchung/buchen')[0][1].body)).participantId).toBe('a')
  })

  it('sagt Eltern vor der Anmeldung, wie sie für ihr Kind buchen', async () => {
    server([antwort({ auchKinder: true }, { angemeldet: false, name: null })], async () => json(500, {}))
    oeffne()
    expect(await screen.findByText(/Du buchst für dein Kind\?/)).toBeInTheDocument()
  })

  it('fragt erst nach dem Angebot und dann nach der Bezahlart', async () => {
    const je = (id: string, name: string, priceCent: number) =>
      (['ONLINE', 'VOR_ORT'] as const).map((art) => ({ art, id, name, priceCent }))
    server(
      [
        antwort({
          tarife: [
            { art: 'KARTE', id: 'c1', name: 'Fünferkarte', priceCent: 0, frei: 3 },
            ...je('s1', 'Schnupperstunde', 1500),
            ...je('e1', 'Einzelstunde', 2600),
          ],
        }),
      ],
      async () => json(200, { data: { buchung: 'b1', weiter: null } })
    )
    oeffne()
    // Jedes Angebot steht nur einmal da. Mit der Karte gibt es nichts zu bezahlen.
    expect(await screen.findAllByRole('radio')).toHaveLength(3)
    expect(screen.queryByText('Wie möchtest du bezahlen?')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /Schnupperstunde/ }))
    expect(screen.getByRole('radio', { name: /Jetzt online bezahlen.*PayPal/ })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Vor Ort bezahlen' }))

    // Die Bezahlart bleibt, wenn man das Angebot wechselt.
    fireEvent.click(screen.getByRole('radio', { name: /Einzelstunde/ }))
    expect(screen.getByRole('radio', { name: 'Vor Ort bezahlen' })).toBeChecked()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Zahlungspflichtig buchen' }))
    await screen.findByText('Dein Platz ist gebucht')
    expect(JSON.parse(String(gesendet('/api/buchung/buchen')[0][1].body)).tarif).toEqual({ art: 'VOR_ORT', id: 'e1' })
  })

  it('zeigt bei nur einem Angebot gleich die Bezahlarten', async () => {
    server([antwort()], async () => json(500, {}))
    oeffne()
    expect(await screen.findByText('Wie möchtest du bezahlen?')).toBeInTheDocument()
    expect(screen.queryByText('Wie möchtest du buchen?')).not.toBeInTheDocument()
    expect(screen.getByText('Einzelstunde')).toBeInTheDocument()
  })

  it('fragt bei einem kostenlosen Angebot nicht nach der Bezahlart', async () => {
    server([antwort({ tarife: [{ art: 'VOR_ORT', id: 'g1', name: 'Probestunde', priceCent: 0 }] })], async () => json(500, {}))
    oeffne()
    expect(await screen.findByText('Kostenlos')).toBeInTheDocument()
    expect(screen.queryByText('Wie möchtest du bezahlen?')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Platz buchen' })).toBeInTheDocument()
  })

  it('zeigt ohne Einzelpreis die passenden Abos und Karten, ohne erst eine Anmeldung zu verlangen', async () => {
    const kaufbar = [{ name: 'Monatsabo Kinderzirkus', priceCent: 7000, imMonat: true }]
    server([antwort({ tarife: [], kaufbar }, { angemeldet: false, name: null })], async () => json(500, {}))
    oeffne()
    expect(await screen.findByRole('link', { name: 'Im Konto kaufen' })).toHaveAttribute('href', '/de/konto')
    expect(screen.getByText('Monatsabo Kinderzirkus')).toBeInTheDocument()
    expect(screen.getByText(/70,00.*im Monat/)).toBeInTheDocument()
    expect(screen.queryByText('Zum Buchen anmelden')).not.toBeInTheDocument()
  })

  it('bietet ganz ohne Preis eine Anfrage per Mail an', async () => {
    server([antwort({ tarife: [] }, { angemeldet: false, name: null })], async () => json(500, {}))
    oeffne()
    expect(await screen.findByRole('link', { name: 'Platz anfragen' })).toHaveAttribute(
      'href',
      expect.stringContaining('mailto:info@pepe-dome.de')
    )
  })

  it('lässt mit einem Angebot von der Warteliste buchen, obwohl der Kurs voll ist', async () => {
    server(
      [
        antwort({
          lage: 'AUSGEBUCHT',
          warteliste: { id: 'w1', angebotBis: inTagen(0.1) },
          tarife: [{ art: 'KARTE', id: 'c1', name: 'Karte', priceCent: 0, frei: 2 }],
        }),
      ],
      async () => json(500, {})
    )
    oeffne()
    expect(await screen.findByText(/Ein Platz ist für dich frei/)).toBeInTheDocument()
    // Mit Karte fließt jetzt kein Geld, deshalb der andere Knopf.
    expect(screen.getByRole('button', { name: 'Platz buchen' })).toBeInTheDocument()
  })
})
