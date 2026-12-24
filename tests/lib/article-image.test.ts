/**
 * Bildangabe eines Artikels im Admin
 *
 * Anlass: Ein Artikel mit einem Bild aus public/ ließ sich nicht speichern,
 * weil die Route nur volle Adressen annahm.
 */

import { describe, it, expect } from 'vitest'
import { artikelBildSchema } from '@/lib/validation'

describe('artikelBildSchema', () => {
  it('nimmt Uploads, Pfade aus public/ und kein Bild an', () => {
    for (const wert of [
      'https://beispiel.supabase.co/storage/v1/object/public/uploads/bild.jpg',
      '/images/news/zirkusfamilien-collage.webp',
      '',
      null,
      undefined,
    ]) {
      expect(artikelBildSchema.safeParse(wert).success, String(wert)).toBe(true)
    }
  })

  it('lehnt fremde Adressen ohne Protokoll und lose Dateinamen ab', () => {
    for (const wert of ['//fremd.example/bild.jpg', 'bild.jpg', '/', '/images/mit leerzeichen.webp']) {
      expect(artikelBildSchema.safeParse(wert).success, wert).toBe(false)
    }
  })
})
