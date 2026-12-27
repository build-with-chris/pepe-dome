import { describe, expect, it } from 'vitest'
import { istEigeneBuchung, isMailTicket, ticketHref } from '@/lib/ticket-url'

describe('Ticketlinks', () => {
  it('bleibt bei der eigenen Buchung auf der Website und in der Sprache', () => {
    const url = 'https://www.pepe-dome.de/kursplan?termin=abc'
    expect(istEigeneBuchung(url)).toBe(true)
    expect(ticketHref(url)).toBe('/de/kursplan?termin=abc')
    expect(ticketHref(url, 'en')).toBe('/en/kursplan?termin=abc')
    expect(ticketHref('https://www.pepe-dome.de/de/kursplan?termin=abc', 'en')).toBe('/en/kursplan?termin=abc')
  })

  it('lässt fremde Shops und Mailadressen, wie sie sind', () => {
    for (const url of [
      'https://rausgegangen.de/events/kursplan',
      'https://boese.example/?u=https://www.pepe-dome.de/kursplan',
      'https://www.pepe-dome.de/kursplanung',
    ]) {
      expect(istEigeneBuchung(url)).toBe(false)
      expect(ticketHref(url, 'en')).toBe(url)
    }
    expect(isMailTicket('info@pepe-dome.de')).toBe(true)
    expect(ticketHref('info@pepe-dome.de')).toBe('mailto:info@pepe-dome.de')
  })
})
