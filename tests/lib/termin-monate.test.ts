/**
 * Monats-Schnellwahl und Spielpause.
 *
 * Anlass: Im Dezember 2026 führte "Jan" in den Januar 2026.
 */

import { describe, it, expect } from 'vitest'
import { monateMitTerminen, nachbarMonate, naechsterMonatNach, zwoelfMonateAb } from '@/lib/termin-monate'
import { spielpauseAktiv } from '@/lib/spielpause'

const jetzt = new Date('2026-12-28T12:00:00')
const am = (date: string, endDate: string | null = null) => ({ date, endDate })

describe('zwoelfMonateAb', () => {
  it('geht über den Jahreswechsel ins nächste Jahr', () => {
    const monate = zwoelfMonateAb({ year: 2026, month: 12 })
    expect(monate).toHaveLength(12)
    expect(monate[0]).toEqual({ year: 2026, month: 12 })
    expect(monate[1]).toEqual({ year: 2027, month: 1 })
    expect(monate[11]).toEqual({ year: 2027, month: 11 })
  })
})

describe('monateMitTerminen', () => {
  it('nennt jeden Monat einmal, aufsteigend und mit Jahr', () => {
    expect(
      monateMitTerminen(
        [
          am('2027-04-06T00:00:00.000Z'),
          am('2026-12-29T00:00:00.000Z'),
          am('2026-12-30T00:00:00.000Z'),
        ],
        jetzt
      )
    ).toEqual([
      { year: 2026, month: 12 },
      { year: 2027, month: 4 },
    ])
  })

  it('zählt bei mehrtägigen Terminen jeden berührten Monat', () => {
    expect(
      monateMitTerminen([am('2026-12-30T00:00:00.000Z', '2027-02-02T00:00:00.000Z')], jetzt)
    ).toEqual([
      { year: 2026, month: 12 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ])
  })

  it('führt bei laufenden Terminen nicht in einen vergangenen Monat', () => {
    expect(
      monateMitTerminen([am('2026-11-20T00:00:00.000Z', '2026-12-31T00:00:00.000Z')], jetzt)
    ).toEqual([{ year: 2026, month: 12 }])
  })
})

describe('nachbarMonate', () => {
  const monate = [
    { year: 2026, month: 12 },
    { year: 2027, month: 4 },
    { year: 2027, month: 5 },
  ]

  it('überspringt leere Monate in beide Richtungen', () => {
    expect(nachbarMonate(monate, { year: 2026, month: 12 })).toEqual({
      davor: null,
      danach: { year: 2027, month: 4 },
    })
    expect(nachbarMonate(monate, { year: 2027, month: 4 })).toEqual({
      davor: { year: 2026, month: 12 },
      danach: { year: 2027, month: 5 },
    })
  })

  it('kennt am Rand kein Ziel', () => {
    expect(nachbarMonate(monate, { year: 2027, month: 5 }).danach).toBeNull()
    expect(nachbarMonate([], { year: 2027, month: 5 })).toEqual({ davor: null, danach: null })
  })
})

describe('naechsterMonatNach', () => {
  const monate = [
    { year: 2026, month: 12 },
    { year: 2027, month: 4 },
  ]

  it('springt aus einem leeren Monat zum nächsten mit Terminen', () => {
    expect(naechsterMonatNach(monate, { year: 2027, month: 1 })).toEqual({ year: 2027, month: 4 })
  })

  it('kehrt hinter dem letzten Termin zum ersten zurück', () => {
    expect(naechsterMonatNach(monate, { year: 2027, month: 9 })).toEqual({ year: 2026, month: 12 })
  })

  it('kennt ohne Termine kein Ziel', () => {
    expect(naechsterMonatNach([], { year: 2027, month: 1 })).toBeNull()
  })
})

describe('spielpauseAktiv', () => {
  it('endet am 1. April 2027 um Mitternacht in München', () => {
    expect(spielpauseAktiv(new Date('2027-03-31T23:59:00+02:00'))).toBe(true)
    expect(spielpauseAktiv(new Date('2027-04-01T00:00:00+02:00'))).toBe(false)
  })
})
