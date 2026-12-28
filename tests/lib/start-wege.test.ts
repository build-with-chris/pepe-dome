import { describe, expect, it } from 'vitest'
import { euro, eventTag, kursZeit, naechsteShow, naechsterKurs } from '@/lib/start-wege'

const e = (category: string, date: string, soldOut = false) => ({ category, date, soldOut })
const k = (id: string, beginn: string, lage: string, fuerKinder = false) => ({
  id,
  beginn: new Date(beginn),
  lage,
  fuerKinder,
})

describe('naechsteShow', () => {
  it('überspringt Workshops und Ausverkauftes', () => {
    const show = e('SHOW', '2027-04-06T00:00:00.000Z')
    expect(
      naechsteShow([
        e('FESTIVAL', '2027-06-04T00:00:00.000Z'),
        show,
        e('SHOW', '2027-02-01T00:00:00.000Z', true),
        e('WORKSHOP', '2026-12-29T00:00:00.000Z'),
      ])
    ).toBe(show)
  })

  it('gibt null zurück, wenn nur Workshops anstehen', () => {
    expect(naechsteShow([e('WORKSHOP', '2026-12-29T00:00:00.000Z')])).toBeNull()
  })
})

describe('naechsterKurs', () => {
  const plan = [
    k('voll', '2027-01-05T16:30:00Z', 'AUSGEBUCHT'),
    k('frei', '2027-01-08T14:30:00Z', 'WENIGE'),
    k('kind-abgesagt', '2027-01-06T15:30:00Z', 'ABGESAGT', true),
    k('kind', '2027-01-13T15:30:00Z', 'FREI', true),
  ]

  it('nimmt nur Termine mit freien Plätzen', () => {
    expect(naechsterKurs(plan, false)?.id).toBe('frei')
    expect(naechsterKurs(plan, true)?.id).toBe('kind')
  })

  it('gibt null zurück, wenn nichts frei ist', () => {
    expect(naechsterKurs([], true)).toBeNull()
  })
})

describe('Anzeige', () => {
  it('nennt Kurszeiten in Berliner Zeit', () => {
    expect(kursZeit(new Date('2027-01-05T16:30:00Z'), 'de')).toBe('Di., 5. Januar, 17:30 Uhr')
  })

  it('nennt das Jahr nur, wenn es nicht das laufende ist', () => {
    const jetzt = new Date('2026-12-28T12:00:00Z')
    expect(eventTag('2027-04-06T00:00:00.000Z', 'de', jetzt)).toBe('Di., 6. April 2027')
    expect(eventTag('2026-12-29T00:00:00.000Z', 'de', jetzt)).toBe('Di., 29. Dezember')
  })

  it('lässt Nachkommastellen bei glatten Preisen weg', () => {
    expect(euro(1500, 'de').replace(/\s/g, ' ')).toBe('15 €')
    expect(euro(1250, 'de').replace(/\s/g, ' ')).toBe('12,50 €')
  })
})
