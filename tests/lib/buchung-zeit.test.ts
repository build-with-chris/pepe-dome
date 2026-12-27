// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { berlinTag, berlinZuUtc, monatsgrenzen, plusMonate, plusTage, terminText, wochentag } from '@/lib/buchung/zeit'
import { planeTermine } from '@/lib/buchung/termine'
import { gueltigBis, wechselEintrag } from '@/lib/buchung/karten'
import { aboMail, bestaetigungsMail, codeMail, kaufMail, stornoMail } from '@/lib/buchung/mails'
import { kuendigungsTermin, mindestlaufzeitEnde } from '@/lib/buchung/abo'
import { buchungAktiv, stripeBereit } from '@/lib/buchung/schalter'

describe('Zeit in Berlin', () => {
  it('rechnet Winter- und Sommerzeit richtig um', () => {
    expect(berlinZuUtc('2027-01-12', '18:00').toISOString()).toBe('2027-01-12T17:00:00.000Z')
    expect(berlinZuUtc('2027-07-13', '18:00').toISOString()).toBe('2027-07-13T16:00:00.000Z')
    expect(berlinZuUtc('2027-03-28', '03:30').toISOString()).toBe('2027-03-28T01:30:00.000Z')
    expect(berlinZuUtc('2027-10-31', '18:00').toISOString()).toBe('2027-10-31T17:00:00.000Z')
  })

  it('kennt Tag, Wochentag und Monatsgrenzen', () => {
    expect(berlinTag(new Date('2027-01-11T23:30:00Z'))).toBe('2027-01-12')
    expect(wochentag('2027-01-11')).toBe(1)
    expect(wochentag('2027-01-17')).toBe(7)
    expect(plusTage('2027-02-28', 1)).toBe('2027-03-01')
    expect(plusMonate('2027-01-31', 1)).toBe('2027-02-28')
    const { von, bis } = monatsgrenzen(new Date('2027-03-15T12:00:00Z'))
    expect([von.toISOString(), bis.toISOString()]).toEqual(['2027-02-28T23:00:00.000Z', '2027-03-31T22:00:00.000Z'])
  })

  it('schreibt Termine auf Deutsch und Englisch', () => {
    const d = new Date('2027-01-12T17:00:00Z')
    expect(terminText(d)).toBe('Di., 12. Januar 2027, 18:00 Uhr')
    expect(terminText(d, 'en')).toMatch(/12 January 2027, 18:00$/)
  })
})

describe('Wochenplan zu Terminen', () => {
  it('hält die Uhrzeit über die Zeitumstellung', () => {
    const termine = planeTermine([{ weekday: 2, startTime: '18:00', endTime: '19:30' }], '2027-03-22', 14)
    expect(termine.map((t) => t.plannedStart.toISOString())).toEqual([
      '2027-03-23T17:00:00.000Z',
      '2027-03-30T16:00:00.000Z',
    ])
  })
})

describe('Karten', () => {
  it('gilt ohne Angabe bis Ende des dritten Jahres nach dem Kauf', () => {
    expect(berlinTag(gueltigBis(new Date('2027-01-11T12:00:00Z'), null))).toBe('2030-12-31')
    expect(berlinTag(gueltigBis(new Date('2027-01-11T12:00:00Z'), 6))).toBe('2027-07-11')
  })

  it('hebt sich bei jedem Hin und Her der Anwesenheit auf', () => {
    const wege = ['OFFEN', 'ANWESEND', 'NICHT_ERSCHIENEN', 'ANWESEND', 'OFFEN', 'NICHT_ERSCHIENEN', 'OFFEN'] as const
    let units = 0
    let reserved = 0
    for (let i = 1; i < wege.length; i += 1) {
      const e = wechselEintrag(wege[i - 1], wege[i])
      units += e.units
      reserved += e.reserved
    }
    expect([units, reserved]).toEqual([0, 0])
    expect(wechselEintrag('OFFEN', 'ANWESEND')).toEqual({ type: 'ENTWERTUNG', units: -1, reserved: -1 })
  })
})

describe('Kündigungstermin', () => {
  it('nimmt das spätere von bezahltem Monat und Mindestlaufzeit', () => {
    const paidUntil = new Date('2027-02-01T00:00:00Z')
    const jetzt = new Date('2027-01-10T12:00:00Z')
    expect(kuendigungsTermin({ paidUntil, minTermEnd: null }, jetzt)).toEqual(paidUntil)
    const minTermEnd = mindestlaufzeitEnde(new Date('2027-01-01T12:00:00Z'), 3)
    expect(kuendigungsTermin({ paidUntil, minTermEnd }, jetzt)).toEqual(minTermEnd)
  })

  it('liegt nie in der Vergangenheit, auch wenn die letzte Zahlung fehlt', () => {
    const jetzt = new Date('2027-05-10T12:00:00Z')
    const abo = { paidUntil: new Date('2027-04-01T00:00:00Z'), minTermEnd: new Date('2027-04-15T00:00:00Z') }
    expect(kuendigungsTermin(abo, jetzt)).toEqual(jetzt)
  })
})

describe('Mails', () => {
  const termin = { id: 's1', startsAt: new Date('2027-01-12T17:00:00Z'), kurs: 'Capoeira <b>', trainer: null }
  const person = { name: 'Kim & Co', locale: 'de' }

  it('maskiert fremden Text und kommt ohne Gedankenstriche aus', () => {
    const m = bestaetigungsMail(person, termin, { bezahlung: 'Vor Ort, 15,00 €', stornoBis: null })
    expect(m.html).toContain('Capoeira &lt;b&gt;')
    expect(m.html).toContain('Kim &amp; Co')
    expect(m.text).toContain('Vor Ort, 15,00 €')
    expect(`${m.subject}${m.text}`).not.toMatch(/[–—]/)
  })

  it('nennt bei einer Absage den Grund', () => {
    const m = stornoMail(person, termin, { grund: 'ABSAGE', folge: null, hinweis: 'Trainer krank' })
    expect(m.subject).toContain('Kurs fällt aus')
    expect(m.text).toContain('Trainer krank')
  })

  it('nennt zum Start des Abos Laufzeit und Weg zur Kündigung', () => {
    const abo = {
      name: 'Capoeira',
      priceCent: 4000,
      bookingsPerMonth: 4,
      startedAt: new Date('2027-01-12T12:00:00Z'),
      minTermEnd: mindestlaufzeitEnde(new Date('2027-01-12T12:00:00Z'), 3),
    }
    const mit = aboMail({ ...person, kind: 'Mia' }, { art: 'START', abo, stornoStunden: 24 }).text
    for (const teil of ['Für: Mia', '40,00 € im Monat', '4 im Monat', 'Mindestlaufzeit: bis 12. April 2027', 'frühestens zum 12. April 2027', '/de/vertrag']) {
      expect(mit.replace(/\u00a0/g, ' ')).toContain(teil)
    }
    const ohne = aboMail({ ...person, locale: 'en' }, { art: 'START', abo: { ...abo, bookingsPerMonth: null, minTermEnd: null }, stornoStunden: 24 }).text
    expect(ohne).toContain('Minimum term: none')
    expect(ohne).toContain('Bookings: unlimited')
    expect(ohne).not.toContain('at the earliest')
    expect(ohne).toContain('/en/vertrag')
    expect(`${mit}${ohne}`).not.toMatch(/[–—]/)
    expect(aboMail(person, { art: 'ENDE', abo, stornoStunden: 24 }).text).not.toContain('Mindestlaufzeit')
  })

  it('schickt Kursregeln und Widerrufsbelehrung als Text mit', () => {
    const m = kaufMail(person, { name: '5er Karte', betragCent: 9000, einheiten: 5, stornoStunden: 12 })
    for (const teil of ['bis 12 Stunden vor Kursbeginn', 'binnen vierzehn Tagen', 'Muster-Widerrufsformular', '/de/vertrag?art=widerruf', '/de/agb']) {
      expect(m.text.toLowerCase()).toContain(teil.toLowerCase())
    }
    expect(m.html).toContain('<ol')
    expect(m.text).not.toMatch(/[–—]/)
    const en = kaufMail({ ...person, locale: 'en' }, { name: 'x', betragCent: 100, stornoStunden: 24 })
    expect(en.text).toContain('binding version of our terms is in German')
  })

  it('belehrt beim einzelnen Kurs nur, wenn er etwas kostet', () => {
    const o = { bezahlung: 'x', stornoBis: null }
    expect(bestaetigungsMail(person, termin, o).text).not.toContain('kein Widerrufsrecht')
    expect(bestaetigungsMail(person, termin, { ...o, stornoStunden: 24 }).text).toContain('kein Widerrufsrecht')
  })
})

describe('Mail mit dem Anmeldecode', () => {
  it('zeigt Code, Absender und Impressum in beiden Sprachen', () => {
    for (const [locale, impressum] of [['de', 'Impressum'], ['en', 'Legal notice']]) {
      const m = codeMail('123456', locale)
      expect(m.subject).toMatch(/^123456 /)
      expect(m.text).toContain('123456')
      // Am Stück, sonst lässt er sich nicht mit einem Tipp kopieren.
      expect(m.html).toContain('>123456</p>')
      expect(m.html).toContain('Circus Akademie München e.V.')
      expect(m.html).toContain(impressum)
    }
  })
})

describe('Schalter', () => {
  it('ist ohne Angabe aus und braucht beide Stripe-Schlüssel', () => {
    expect(buchungAktiv({})).toBe(false)
    expect(buchungAktiv({ BUCHUNG_AKTIV: 'true' })).toBe(true)
    expect(stripeBereit({ STRIPE_SECRET_KEY: 'sk_test_x' })).toBe(false)
    expect(stripeBereit({ STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x' })).toBe(true)
  })

  it('bietet mit dem falschen Stripe-Schlüssel keine Onlinezahlung an', () => {
    const rest = { STRIPE_WEBHOOK_SECRET: 'whsec_x' }
    expect(stripeBereit({ ...rest, STRIPE_SECRET_KEY: 'pk_live_x' })).toBe(false)
    expect(stripeBereit({ STRIPE_SECRET_KEY: 'sk_live_x', STRIPE_WEBHOOK_SECRET: 'we_x' })).toBe(false)
    expect(stripeBereit({ ...rest, STRIPE_SECRET_KEY: 'sk_test_x', VERCEL_ENV: 'production' })).toBe(false)
    expect(stripeBereit({ ...rest, STRIPE_SECRET_KEY: 'sk_live_x', VERCEL_ENV: 'production' })).toBe(true)
  })
})
