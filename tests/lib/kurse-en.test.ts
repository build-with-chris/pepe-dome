import { describe, expect, it } from 'vitest'
import type { Kurs, Kursprogramm } from '@/lib/course-types'
import { kursText, programmInSprache } from '@/lib/kurse-en'

const kurs: Kurs = {
  id: '1',
  slug: 'luftakrobatik-aircrobatics',
  title: 'Luftakrobatik',
  sub: null,
  description: 'Neuer Text aus dem Admin',
  inhalte: ['Trapez-Grundlagen', 'Etwas Neues'],
  alter: 'Für Jugendliche',
  fuerWen: 'Jugendliche, alle Levels',
  target: 'teens',
  trainer: 'Aircrobatics',
  bookingUrl: 'https://aircrobaticstudios.de/',
  bookingLabel: 'Bei Aircrobatic Studios buchen',
  bookingNote: null,
  bilder: [{ url: '/a.jpg', alt: 'Cyr Wheel im Dome' }],
  slots: [{ weekday: 1, startTime: '16:00', endTime: '17:00' }],
}
const programm: Kursprogramm = {
  kurse: [kurs],
  woche: [{ weekday: 1, note: 'In Planung, Workshops folgen', eintraege: [{ kurs, slot: kurs.slots[0] }] }],
}

describe('Englische Kurstexte', () => {
  it('lässt die deutsche Seite unverändert', () => {
    expect(programmInSprache(programm, 'de')).toBe(programm)
    expect(kursText('Luftakrobatik', 'de')).toBe('Luftakrobatik')
  })

  it('übersetzt Kurse, Bilder und Notizen und behält Links und Zeiten', () => {
    const en = programmInSprache(programm, 'en')
    expect(en.kurse[0]).toMatchObject({
      title: 'Aerial Acrobatics',
      alter: 'For teens',
      bookingLabel: 'Book with Aircrobatic Studios',
      sub: null,
      slug: kurs.slug,
      bookingUrl: kurs.bookingUrl,
      slots: kurs.slots,
    })
    expect(en.kurse[0].bilder[0]).toEqual({ url: '/a.jpg', alt: 'Cyr wheel in the dome' })
    expect(en.woche[0].note).toBe('In planning, workshops to follow')
    expect(en.woche[0].eintraege[0].kurs.title).toBe('Aerial Acrobatics')
  })

  it('zeigt geänderte Texte auf Deutsch statt einer veralteten Übersetzung', () => {
    const en = programmInSprache(programm, 'en')
    expect(en.kurse[0].description).toBe('Neuer Text aus dem Admin')
    expect(en.kurse[0].inhalte).toEqual(['Trapeze basics', 'Etwas Neues'])
  })
})
