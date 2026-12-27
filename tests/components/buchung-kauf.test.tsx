/** Kauf von Karten und Partnerkurse im Kursplan. Die Routen sind nachgestellt. */

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Angebote from '@/components/buchung/Angebote'
import Kursplan from '@/components/buchung/Kursplan'
import type { Konto } from '@/components/buchung/typen'

const { anfrage } = vi.hoisted(() => ({ anfrage: vi.fn() }))
vi.mock('@/lib/buchung/anfrage', async (original) => ({ ...(await original<object>()), anfrage }))

// jsdom kennt <dialog>, aber nicht seine Methoden.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}

beforeEach(() => {
  anfrage.mockReset()
})

describe('Kauf einer Karte', () => {
  const konto = {
    onlineZahlung: true,
    kinder: [],
    produkte: [
      { id: 'p1', type: 'KARTE', name: 'Fünferkarte', description: null, priceCent: 9000, area: null, units: 5, validityMonths: null, bookingsPerMonth: null, minMonths: 0 },
    ],
  } as unknown as Konto

  it('verlangt AGB und sofortigen Beginn als zwei eigene, leere Häkchen', async () => {
    anfrage.mockReturnValue(new Promise(() => {}))
    render(<Angebote lang="de" konto={konto} onNeu={async () => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auswählen: Fünferkarte' }))

    const haken = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(haken).toHaveLength(2)
    for (const h of haken) {
      expect(h.required).toBe(true)
      expect(h.checked).toBe(false)
    }

    const knopf = screen.getByRole('button', { name: 'Zahlungspflichtig bestellen' })
    fireEvent.click(haken[0])
    fireEvent.click(knopf)
    expect(anfrage).not.toHaveBeenCalled()

    fireEvent.click(haken[1])
    fireEvent.click(knopf)
    await waitFor(() => expect(anfrage).toHaveBeenCalledTimes(1))
    expect(anfrage.mock.calls[0][0]).toBe('/api/konto/karte')
    expect(anfrage.mock.calls[0][1].body).toEqual({ productId: 'p1', agb: true, sofort: true })
  })
})

describe('Kursplan mit Partnerkursen', () => {
  const partner = [
    { id: 'l1', kurs: 'Luftakrobatik', alter: null, anbieter: 'Partner', weekday: 1, von: '17:30', bis: '18:30', fuerKinder: false, nurSchultage: false, url: 'https://partner.example/montag' },
  ]
  const plan = () =>
    render(<Kursplan lang="de" heute="2027-01-10" ersteWoche={[]} wochenVoraus={8} startTermin={null} partner={partner} />)

  it('führt direkt zum Partner und zeigt den Kurs am richtigen Tag', () => {
    plan()
    const link = screen.getByRole('link', { name: /Luftakrobatik/ })
    expect(link.getAttribute('href')).toBe('https://partner.example/montag')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.closest('ol > li')?.textContent).toContain('11. Januar')
  })

  it('blendet ihn aus, wenn nach Capoeira gefiltert wird', () => {
    plan()
    fireEvent.click(screen.getByRole('button', { name: 'Capoeira' }))
    expect(screen.queryByRole('link', { name: /Luftakrobatik/ })).toBeNull()
  })
})
