// @vitest-environment node
/**
 * Bausteine des Gutscheinverkaufs: Pakete, Gültigkeit, Nummern, Validierung,
 * Mailtexte, das PDF und die Dateien, die es auf Vercel braucht.
 * Alle Namen und Adressen sind erfunden.
 */

import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import nextConfig from '../../next.config'
import { KONTO, bestellungAn, gutscheineAktiv } from '@/lib/gutscheine/konto'
import { bestellMail, gutscheinMail, teamMail } from '@/lib/gutscheine/mail'
import { NUMMER_MUSTER, neueNummer } from '@/lib/gutscheine/nummer'
import { PAKETE, datumKurz, euro, gueltigBis, paketFuer, vorteil } from '@/lib/gutscheine/pakete'
import { gutscheinDaten, renderGutscheinPdf } from '@/lib/gutscheine/pdf'
import { bestellungSchema } from '@/lib/gutscheine/validation'

describe('Pakete und Gültigkeit', () => {
  it('kennt genau die zwei Pakete mit ihren Preisen', () => {
    expect(paketFuer(2)?.preisCent).toBe(3000)
    expect(paketFuer(4)?.preisCent).toBe(5500)
    expect(paketFuer(3)).toBeUndefined()
  })

  it('schreibt Beträge so, wie man sie überweist', () => {
    expect(euro(3000)).toBe('30,00 €')
    expect(euro(5500, 'en')).toBe('€55.00')
  })

  it('gilt bis zum Ende des dritten Jahres nach der Zahlung', () => {
    expect(datumKurz(gueltigBis(new Date('2026-12-15T10:00:00Z')))).toBe('31.12.2029')
    expect(datumKurz(gueltigBis(new Date('2027-01-02T10:00:00Z')))).toBe('31.12.2030')
  })

  it('zählt das Jahr nach deutscher Zeit', () => {
    // 23:30 UTC an Silvester ist in München schon der 1. Januar.
    expect(datumKurz(gueltigBis(new Date('2026-12-31T23:30:00Z')))).toBe('31.12.2030')
  })
})

describe('Preisvorteil der Pakete', () => {
  it('rechnet 2 Tickets gegen zwei reguläre Tickets zu 18 €', () => {
    expect(vorteil(paketFuer(2)!)).toEqual({
      regulaerCent: 3600,
      ersparnisCent: 600,
      proTicketCent: 1500,
    })
  })

  it('rechnet 4 Tickets gegen vier reguläre Tickets zu 18 €', () => {
    expect(vorteil(paketFuer(4)!)).toEqual({
      regulaerCent: 7200,
      ersparnisCent: 1700,
      proTicketCent: 1375,
    })
    // Intl setzt ein geschütztes Leerzeichen vor das Euro-Zeichen.
    expect(euro(1375)).toMatch(/^13,75\s€$/)
  })

  it('wirbt bei keinem Paket mit einer Ersparnis, die es nicht gibt', () => {
    for (const paket of PAKETE) expect(vorteil(paket).ersparnisCent).toBeGreaterThan(0)
  })
})

describe('Gutscheinnummer', () => {
  it('hat die Form PD-XXXX-XXXX ohne verwechselbare Zeichen', () => {
    for (let i = 0; i < 200; i++) {
      const nummer = neueNummer()
      expect(nummer).toMatch(NUMMER_MUSTER)
      expect(nummer.slice(3)).not.toMatch(/[01OIL]/)
    }
  })

  it('wiederholt sich nicht', () => {
    const nummern = new Set(Array.from({ length: 500 }, neueNummer))
    expect(nummern.size).toBe(500)
  })
})

describe('Validierung der Bestellung', () => {
  const gueltig = {
    tickets: 2,
    buyerName: 'Jona Beispiel',
    buyerEmail: ' Jona@Example.org ',
    einverstanden: true,
  }

  it('nimmt eine Bestellung ohne Widmung an und räumt die Mailadresse auf', () => {
    const ergebnis = bestellungSchema.parse(gueltig)
    expect(ergebnis.buyerEmail).toBe('jona@example.org')
    expect(ergebnis.locale).toBe('de')
    expect(ergebnis.fuer).toBeUndefined()
  })

  it('macht aus leeren Widmungsfeldern nichts', () => {
    const ergebnis = bestellungSchema.parse({ ...gueltig, fuer: '  ', gruss: '', von: ' Kim ' })
    expect(ergebnis.fuer).toBeUndefined()
    expect(ergebnis.gruss).toBeUndefined()
    expect(ergebnis.von).toBe('Kim')
  })

  it.each([
    ['ein Paket, das es nicht gibt', { tickets: 3 }],
    ['fehlende Zustimmung', { einverstanden: false }],
    ['eine kaputte Mailadresse', { buyerEmail: 'jona-at-example' }],
    ['einen zu langen Gruß', { gruss: 'x'.repeat(181) }],
    ['einen zu langen Namen auf dem Gutschein', { fuer: 'x'.repeat(41) }],
  ])('lehnt %s ab', (_was, aenderung) => {
    expect(bestellungSchema.safeParse({ ...gueltig, ...aenderung }).success).toBe(false)
  })
})

describe('Schalter und Konto', () => {
  it('ist aus, solange niemand ihn einschaltet', () => {
    expect(gutscheineAktiv({})).toBe(false)
    expect(gutscheineAktiv({ GUTSCHEINE_AKTIV: '' })).toBe(false)
    expect(gutscheineAktiv({ GUTSCHEINE_AKTIV: 'false' })).toBe(false)
    expect(gutscheineAktiv({ GUTSCHEINE_AKTIV: 'true' })).toBe(true)
    expect(gutscheineAktiv({ GUTSCHEINE_AKTIV: '1' })).toBe(true)
  })

  it('meldet Bestellungen an info@, wenn nichts anderes gesetzt ist', () => {
    expect(bestellungAn({})).toBe('info@pepe-dome.de')
    expect(bestellungAn({ GUTSCHEIN_BESTELLUNG_AN: 'kasse@example.org' })).toBe('kasse@example.org')
  })
})

describe('Mails', () => {
  const bestellung = {
    number: 'PD-7K3M-Q9XF',
    tickets: 4,
    priceCent: 5500,
    buyerName: 'Jona <b>Beispiel</b>',
    buyerEmail: 'jona@example.org',
    locale: 'de',
    recipientName: 'Mara',
    greeting: 'Viel Spaß!',
    giverName: null,
    validUntil: new Date(Date.UTC(2029, 11, 31)),
  }

  it('nennt in der Bestellbestätigung Konto, Betrag und Verwendungszweck', () => {
    const mail = bestellMail(bestellung, KONTO)
    expect(mail.subject).toContain('PD-7K3M-Q9XF')
    for (const teil of [KONTO.inhaber, KONTO.iban, '55,00', 'PD-7K3M-Q9XF']) {
      expect(mail.text).toContain(teil)
      expect(mail.html).toContain(teil)
    }
  })

  it('lässt kein HTML aus dem Formular in die Mail', () => {
    const mail = bestellMail(bestellung, KONTO)
    expect(mail.html).not.toContain('<b>Beispiel</b>')
    expect(mail.html).toContain('&lt;b&gt;Beispiel&lt;/b&gt;')
  })

  it('schreibt englisch, wenn auf der englischen Seite bestellt wurde', () => {
    const mail = bestellMail({ ...bestellung, locale: 'en' }, KONTO)
    expect(mail.subject).toBe('Your voucher order PD-7K3M-Q9XF')
    expect(mail.text).toContain('Reference: PD-7K3M-Q9XF')
  })

  it('gibt dem Team die Widmung mit und lässt leere Felder weg', () => {
    const mail = teamMail(bestellung, 'https://example.org/admin/gutscheine')
    expect(mail.text).toContain('Für: Mara')
    expect(mail.text).toContain('Gruß: Viel Spaß!')
    expect(mail.text).not.toContain('Von:')
    expect(mail.text).toContain('https://example.org/admin/gutscheine')
  })

  it('nennt in der Gutschein-Mail Nummer und Ablaufdatum', () => {
    const mail = gutscheinMail(bestellung)
    expect(mail.text).toContain('Gutschein-Nr.: PD-7K3M-Q9XF')
    expect(mail.text).toContain('Gültig bis: 31.12.2029')
  })
})

describe('Gutschein-PDF', () => {
  const zeile = {
    number: 'PD-7K3M-Q9XF',
    tickets: 2,
    recipientName: 'Mara',
    greeting: 'Viel Spaß!',
    giverName: null,
    validUntil: new Date(Date.UTC(2029, 11, 31)),
  }

  it('zeichnet eine PDF-Datei', async () => {
    const pdf = await renderGutscheinPdf(gutscheinDaten(zeile))
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    // Das Foto ist höher als die Seite. Bricht es um, entstehen mehrere Seiten.
    expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  }, 30_000)

  it('zeichnet nichts ohne Ablaufdatum, also ohne Zahlung', () => {
    expect(() => gutscheinDaten({ ...zeile, validUntil: null })).toThrow(/nicht bezahlt/)
  })
})

describe('Dateien für das Gutschein-PDF auf Vercel', () => {
  const wurzel = path.resolve(__dirname, '../..')
  const mitgegeben = nextConfig.outputFileTracingIncludes?.['/api/admin/gutscheine/**'] ?? []

  it.each([
    'public/gutscheine/dome-winterabend.jpg',
    'public/gutscheine/logo-pepe-dome-hell.png',
    'src/lib/gutscheine/fonts/MrsSaintDelafield-Regular.ttf',
    'src/lib/vertraege/fonts/Inter-Regular.ttf',
    'src/lib/vertraege/fonts/Inter-Bold.ttf',
    'src/lib/vertraege/fonts/Outfit-Bold.ttf',
  ])('%s liegt an seinem Platz und wird mitgegeben', (datei) => {
    expect(existsSync(path.join(wurzel, datei))).toBe(true)
    const ordner = path.dirname(datei)
    const endung = path.extname(datei)
    const treffer = mitgegeben.some(
      (muster) => muster === `./${datei}` || muster === `./${ordner}/*${endung}`
    )
    expect(treffer).toBe(true)
  })

  it('gibt die Standardschriften von pdfkit mit', () => {
    expect(mitgegeben).toContain('./node_modules/pdfkit/js/standard-fonts/**')
  })
})
