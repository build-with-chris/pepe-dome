/**
 * Bilder im Artikeltext
 *
 * Die Bildzeile schreibt der Dialog im Admin, gelesen wird sie auf der Website,
 * und dazwischen geht sie durch die Übersetzung. An allen drei Stellen darf
 * nichts verloren gehen.
 */

import { readFileSync } from 'fs'
import { describe, it, expect } from 'vitest'
import {
  BILD_HOSTS,
  bildAnPosition,
  ohneBildzeilen,
  parseBild,
  schreibeBild,
  setzeBildEin,
  zerlegeFuerUebersetzung,
  type ArtikelBildDaten,
} from '@/lib/artikel-bild'

const BILD: ArtikelBildDaten = {
  src: '/images/news/karte.webp',
  alt: 'Sternkarte mit vier Gruppen',
  unterschrift: 'Unsere Karte, "frei" nach Augenmaß (Stand 2026)',
  nachweis: 'Grafik: Pepe Dome',
  groesse: 'breit',
  breite: 1800,
  hoehe: 1200,
}

describe('parseBild und schreibeBild', () => {
  it('lesen genau das, was geschrieben wurde', () => {
    expect(parseBild(schreibeBild(BILD))).toEqual(BILD)
  })

  it('kommen ohne Unterschrift, Nachweis und Maße aus', () => {
    expect(parseBild('![Ein Rad](/a.webp)')).toEqual({ src: '/a.webp', alt: 'Ein Rad', groesse: 'text' })
    const nurNachweis = parseBild(schreibeBild({ src: '/a.webp', alt: 'Rad', nachweis: 'Foto: X', groesse: 'seite' }))
    expect(nurNachweis).toEqual({ src: '/a.webp', alt: 'Rad', nachweis: 'Foto: X', groesse: 'seite' })
  })

  it('halten Zeilenumbrüche und Klammern aus, die jemand in den Dialog tippt', () => {
    const zeile = schreibeBild({ ...BILD, alt: 'Rad [links]\nund Bühne', unterschrift: 'Eins | zwei' })
    expect(zeile).not.toContain('\n')
    expect(parseBild(zeile)).toMatchObject({ alt: 'Rad (links) und Bühne', unterschrift: 'Eins, zwei' })
  })

  it('lehnen fremde Server und unsichere Adressen ab', () => {
    for (const src of [
      'https://fremd.example/bild.jpg',
      '//fremd.example/bild.jpg',
      'http://wwawsyhykrbvfgvhqbev.supabase.co/bild.jpg',
      'javascript:alert(1)',
      'bild.jpg',
    ]) {
      expect(parseBild(`![x](${src}){breit}`), src).toBeNull()
    }
    expect(parseBild('![x](https://wwawsyhykrbvfgvhqbev.supabase.co/storage/v1/object/public/uploads/a.jpg)')).not.toBeNull()
  })

  it('kennt dieselben Bildserver wie die next.config.ts', () => {
    const config = readFileSync('next.config.ts', 'utf8')
    const hosts = [...config.matchAll(/hostname: '([^']+)'/g)].map((m) => m[1])
    expect(hosts.sort()).toEqual([...BILD_HOSTS].sort())
  })
})

describe('setzeBildEin', () => {
  const zeile = schreibeBild(BILD)

  it('setzt das Bild hinter den Absatz, nicht mitten in den Satz', () => {
    const text = 'Erster Absatz,\nzweite Zeile.\n\nZweiter Absatz.'
    expect(setzeBildEin(text, 5, BILD).value).toBe(
      `Erster Absatz,\nzweite Zeile.\n\n${zeile}\n\nZweiter Absatz.`
    )
  })

  it('funktioniert im leeren Feld und am Textende', () => {
    expect(setzeBildEin('', 0, BILD).value).toBe(zeile)
    expect(setzeBildEin('Ende.', 5, BILD).value).toBe(`Ende.\n\n${zeile}`)
  })

  it('ersetzt das Bild, in dessen Zeile der Cursor steht', () => {
    const text = `A\n\n${zeile}\n\nB`
    const position = text.indexOf('news')
    expect(bildAnPosition(text, position)).toEqual(BILD)
    expect(setzeBildEin(text, position, { ...BILD, groesse: 'voll' }).value).toBe(
      `A\n\n${schreibeBild({ ...BILD, groesse: 'voll' })}\n\nB`
    )
    expect(bildAnPosition(text, 0)).toBeNull()
  })
})

describe('zerlegeFuerUebersetzung', () => {
  const inhalt = `Vorher.\n\n${schreibeBild(BILD)}\n\n## Danach\n\nText.`

  it('gibt ohne Änderung exakt denselben Text zurück', () => {
    const { texte, zusammensetzen } = zerlegeFuerUebersetzung(inhalt)
    expect(zusammensetzen(texte)).toBe(inhalt)
  })

  it('übersetzt Beschreibung und Unterschrift, nie Adresse, Größe oder Nachweis', () => {
    const { texte, zusammensetzen } = zerlegeFuerUebersetzung(inhalt)
    expect(texte.join(' ')).not.toMatch(/breit|webp|Grafik/)
    const bild = parseBild(zusammensetzen(texte.map((t) => `EN ${t}`)).split('\n')[2])
    expect(bild).toEqual({ ...BILD, alt: `EN ${BILD.alt}`, unterschrift: `EN ${BILD.unterschrift}` })
  })

  it('lässt Artikel ohne Bilder in einem Stück', () => {
    expect(zerlegeFuerUebersetzung('A\n\nB').texte).toEqual(['A\n\nB'])
  })
})

it('ohneBildzeilen lässt nur den Text übrig', () => {
  expect(ohneBildzeilen(`A\n${schreibeBild(BILD)}\nB`)).toBe('A\nB')
})
