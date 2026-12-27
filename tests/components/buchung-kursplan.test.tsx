import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Kursplan from '@/components/buchung/Kursplan'
import type { PartnerTermin } from '@/lib/partner-kurse'

const luft: PartnerTermin = {
  id: 'luft',
  kurs: 'Luftakrobatik',
  alter: null,
  anbieter: 'Aircrobatics',
  weekday: 1,
  von: '17:30',
  bis: '18:30',
  fuerKinder: true,
  nurSchultage: true,
  url: 'https://example.org/',
}
const zeige = (heute: string, partner = [luft]) =>
  render(<Kursplan lang="de" heute={heute} ersteWoche={[]} wochenVoraus={8} startTermin={null} partner={partner} />)

describe('Kursplan mit Partnerkursen', () => {
  it('zeigt sie an Schultagen', () => {
    zeige('2027-01-11')
    expect(screen.getByRole('link', { name: /Luftakrobatik/ })).toBeInTheDocument()
    expect(screen.queryByText(/Schulferien/)).toBeNull()
  })

  it('lässt sie in den Schulferien weg und sagt warum', () => {
    zeige('2026-12-28')
    expect(screen.queryByRole('link', { name: /Luftakrobatik/ })).toBeNull()
    expect(screen.getByText(/Schulferien findet nicht statt: Luftakrobatik \(Aircrobatics\)/)).toBeInTheDocument()
    expect(screen.getByText(/stehen keine Kurse im Plan/)).toBeInTheDocument()
  })

  it('lässt andere Partner auch in den Ferien stehen', () => {
    zeige('2026-12-28', [{ ...luft, nurSchultage: false }])
    expect(screen.getByRole('link', { name: /Luftakrobatik/ })).toBeInTheDocument()
  })
})
