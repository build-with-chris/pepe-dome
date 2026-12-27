import { describe, expect, it } from 'vitest'
import type { Kurs } from '@/lib/course-types'
import { AIRCROBATIC, partnerLink, partnerTermine } from '@/lib/partner-kurse'

describe('partnerLink', () => {
  it('führt von der Startseite des Partners zur Anmeldung des Wochentags', () => {
    expect(partnerLink('https://aircrobaticstudios.de/', 1)).toBe(AIRCROBATIC.tage[1])
    expect(partnerLink('https://www.aircrobaticstudios.de', 3)).toBe(AIRCROBATIC.tage[3])
  })

  it('zeigt ohne bekannten Tag die Übersicht', () => {
    expect(partnerLink('https://aircrobaticstudios.de/')).toBe(AIRCROBATIC.uebersicht)
    expect(partnerLink('https://aircrobaticstudios.de/', 5)).toBe(AIRCROBATIC.uebersicht)
  })

  it('lässt genauere und fremde Adressen in Ruhe', () => {
    for (const url of ['https://aircrobaticstudios.de/ostpark', 'https://example.org/', 'mailto:a@example.org', 'kaputt']) {
      expect(partnerLink(url, 1)).toBe(url)
    }
  })
})

describe('partnerTermine', () => {
  const kurs = (id: string, bookingUrl: string | null) =>
    ({ id, title: id, alter: null, trainer: 'Partner', target: 'kinder', bookingUrl }) as Kurs
  const slot = { weekday: 1, startTime: '16:30', endTime: '17:30' }

  it('nimmt nur Kurse mit eigener Buchungsseite', () => {
    const eintraege = [
      { kurs: kurs('luft', 'https://aircrobaticstudios.de/'), slot },
      { kurs: kurs('eigen', null), slot },
      { kurs: kurs('mail', 'mailto:a@example.org'), slot },
    ]
    const termine = partnerTermine({ kurse: [], woche: [{ weekday: 1, note: null, eintraege }] })
    expect(termine).toHaveLength(1)
    expect(termine[0]).toMatchObject({ kurs: 'luft', weekday: 1, von: '16:30', fuerKinder: true, url: AIRCROBATIC.tage[1] })
  })
})
