/** Rückkehr von der Bezahlseite: Was steht oben im Konto? */

import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import KontoSeite from '@/components/buchung/KontoSeite'

vi.mock('@/components/buchung/KontoInhalt', () => ({ default: () => <p>Inhalt</p> }))

const buchung = { id: 'b1', kurs: 'Testkurs', beginn: '2027-01-05T16:30:00.000Z' }
const zahlung = { id: 'z1', name: 'Einzelstunde', status: 'BEZAHLT', buchungId: 'b1' as string | null }

function konto(o: { zahlungen: unknown[]; kommend: unknown[] }) {
  const data = { email: 'kim@example.org', konto: { abos: [], ...o } }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data }), { status: 200 })))
}

const oeffne = () => render(<KontoSeite lang="de" kauf="z1" abo={null} />)

beforeEach(() => vi.unstubAllGlobals())

describe('Rückkehr nach dem Bezahlen', () => {
  it('bestätigt den gebuchten Platz mit Kurs und Kalenderdatei', async () => {
    konto({ zahlungen: [zahlung], kommend: [buchung] })
    oeffne()
    expect(await screen.findByText('Bezahlt. Dein Platz ist gebucht')).toBeTruthy()
    expect(screen.getByText(/^Testkurs, .*5\. Januar/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Kalenderdatei laden' }).getAttribute('href')).toBe(
      '/api/buchung/buchungen/b1/kalender'
    )
    expect(screen.queryByText('Deine Zahlung ist da')).toBeNull()
  })

  it('verspricht bei einer Karte keinen Platz', async () => {
    konto({ zahlungen: [{ ...zahlung, buchungId: null }], kommend: [buchung] })
    oeffne()
    expect(await screen.findByText('Deine Zahlung ist da')).toBeTruthy()
    expect(screen.queryByText('Bezahlt. Dein Platz ist gebucht')).toBeNull()
  })

  it('verspricht nach einer Erstattung keinen Platz', async () => {
    konto({ zahlungen: [{ ...zahlung, status: 'ERSTATTET' }], kommend: [] })
    oeffne()
    expect(await screen.findByText('Deine Zahlung wurde erstattet')).toBeTruthy()
    expect(screen.queryByText('Bezahlt. Dein Platz ist gebucht')).toBeNull()
  })
})
