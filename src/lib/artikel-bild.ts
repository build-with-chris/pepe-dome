/**
 * Bilder im Artikeltext.
 *
 * Ein Bild steht als eigene Zeile im Text, in normaler Markdown-Schreibweise
 * plus einer Angabe in geschweiften Klammern:
 *
 *   ![Was zu sehen ist](/images/news/bild.webp "Bildunterschrift | Foto: Name"){breit 1800x1200}
 *
 * - Die Redaktion tippt das nicht selbst, dafür gibt es den Bild-Dialog im Admin.
 * - Breite und Höhe stehen mit im Text. Ohne sie weiß der Browser beim Laden
 *   nicht, wie viel Platz das Bild braucht, und der Text springt.
 * - Zwei oder drei Bildzeilen direkt untereinander (ohne Leerzeile) stehen auf
 *   der Website nebeneinander.
 */

export const BILD_GROESSEN = ['text', 'breit', 'voll', 'seite'] as const
export type BildGroesse = (typeof BILD_GROESSEN)[number]

export type ArtikelBildDaten = {
  src: string
  /** Beschreibung für Menschen, die das Bild nicht sehen */
  alt: string
  unterschrift?: string
  /** Fotograf:in oder Quelle */
  nachweis?: string
  groesse: BildGroesse
  breite?: number
  hoehe?: number
}

/**
 * Adressen, von denen Artikelbilder kommen dürfen: Uploads aus dem Admin und
 * die Beispielbilder von Unsplash. Dieselbe Liste steht unter remotePatterns in
 * der next.config.ts, ein Test vergleicht beide.
 *
 * Alles andere bleibt draußen. Ein Bild von einem fremden Server bricht die
 * ganze Seite ab (next/image wirft dabei), verrät dem fremden Server jeden
 * Besuch und ist meistens auch nicht unser Bild.
 */
export const BILD_HOSTS = ['wwawsyhykrbvfgvhqbev.supabase.co', 'images.unsplash.com']

export function istErlaubteBildadresse(src: string): boolean {
  if (/^\/(?!\/)\S+$/.test(src)) return true
  try {
    const url = new URL(src)
    return url.protocol === 'https:' && BILD_HOSTS.includes(url.hostname)
  } catch {
    return false
  }
}

const BILD_RE = /^!\[([^\]]*)\]\((\S+?)(?:\s+"(.*)")?\)(?:\{([^}]*)\})?$/

/** Sieht die Zeile wie ein Bild aus? Auch dann, wenn sie fehlerhaft ist. */
export function istBildzeile(zeile: string): boolean {
  return zeile.trimStart().startsWith('![')
}

/** Liest eine Bildzeile. Null bei Tippfehlern und bei fremden Adressen. */
export function parseBild(zeile: string): ArtikelBildDaten | null {
  const treffer = BILD_RE.exec(zeile.trim())
  if (!treffer) return null
  const [, alt, src, titel = '', angaben = ''] = treffer
  if (!istErlaubteBildadresse(src)) return null

  const trenner = titel.lastIndexOf(' | ')
  const unterschrift = (trenner === -1 ? titel : titel.slice(0, trenner)).trim()
  const nachweis = trenner === -1 ? '' : titel.slice(trenner + 3).trim()

  const woerter = angaben.split(/\s+/)
  const groesse = BILD_GROESSEN.find((g) => woerter.includes(g)) ?? 'text'
  const masse = /(?:^|\s)(\d{1,5})x(\d{1,5})(?:\s|$)/.exec(angaben)
  const breite = masse ? Number(masse[1]) : 0
  const hoehe = masse ? Number(masse[2]) : 0

  return {
    src,
    alt: alt.trim(),
    ...(unterschrift ? { unterschrift } : {}),
    ...(nachweis ? { nachweis } : {}),
    groesse,
    ...(breite > 0 && hoehe > 0 ? { breite, hoehe } : {}),
  }
}

/** Zeilenumbrüche und Trennzeichen raus, sonst zerfällt die Bildzeile. */
function einzeilig(text: string | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

/** Schreibt eine Bildzeile, Gegenstück zu parseBild. */
export function schreibeBild(bild: ArtikelBildDaten): string {
  const alt = einzeilig(bild.alt).replace(/\[/g, '(').replace(/\]/g, ')')
  const unterschrift = einzeilig(bild.unterschrift).replace(/ \| /g, ', ')
  const nachweis = einzeilig(bild.nachweis).replace(/ \| /g, ', ')
  const titel = nachweis ? `${unterschrift} | ${nachweis}` : unterschrift
  const masse = bild.breite && bild.hoehe ? ` ${bild.breite}x${bild.hoehe}` : ''
  return `![${alt}](${bild.src}${titel ? ` "${titel}"` : ''}){${bild.groesse}${masse}}`
}

/** Text ohne Bildzeilen, etwa für die Lesezeit. */
export function ohneBildzeilen(text: string): string {
  return text
    .split('\n')
    .filter((zeile) => !istBildzeile(zeile))
    .join('\n')
}

type Zeile = { start: number; ende: number; text: string }

function zeileBei(text: string, position: number): Zeile {
  const start = text.lastIndexOf('\n', position - 1) + 1
  const naechste = text.indexOf('\n', position)
  const ende = naechste === -1 ? text.length : naechste
  return { start, ende, text: text.slice(start, ende) }
}

/** Das Bild in der Zeile, in der gerade der Cursor steht. */
export function bildAnPosition(text: string, position: number): ArtikelBildDaten | null {
  return parseBild(zeileBei(text, position).text)
}

/**
 * Setzt ein Bild in den Text ein.
 *
 * Steht der Cursor in einer Bildzeile, wird sie ersetzt. Sonst kommt das Bild
 * hinter den Absatz, in dem der Cursor steht. Ein Bild mitten im Satz würde
 * den Absatz zerreißen, und das merkt man erst auf der Website.
 */
export function setzeBildEin(
  text: string,
  position: number,
  bild: ArtikelBildDaten
): { value: string; selectionStart: number; selectionEnd: number } {
  const neu = schreibeBild(bild)
  const zeile = zeileBei(text, position)

  if (istBildzeile(zeile.text)) {
    const cursor = zeile.start + neu.length
    return {
      value: text.slice(0, zeile.start) + neu + text.slice(zeile.ende),
      selectionStart: cursor,
      selectionEnd: cursor,
    }
  }

  let ende = zeile.ende
  if (zeile.text.trim() !== '') {
    while (ende < text.length) {
      const folgende = zeileBei(text, ende + 1)
      if (folgende.text.trim() === '') break
      ende = folgende.ende
    }
  }

  const davor = text.slice(0, ende).trimEnd()
  const danach = text.slice(ende).trimStart()
  const anfang = davor ? `${davor}\n\n${neu}` : neu
  return {
    value: danach ? `${anfang}\n\n${danach}` : anfang,
    selectionStart: anfang.length,
    selectionEnd: anfang.length,
  }
}

/**
 * Zerlegt einen Artikel für die Übersetzung.
 *
 * Eine Bildzeile darf nicht am Stück zu DeepL: Aus `{breit}` würde `{wide}`,
 * und das Bild verlöre seine Größe. Übersetzt werden nur Beschreibung und
 * Bildunterschrift. Adresse, Größe, Maße und Fotonachweis bleiben, wie sie sind.
 */
export function zerlegeFuerUebersetzung(inhalt: string): {
  texte: string[]
  zusammensetzen: (uebersetzt: string[]) => string
} {
  const texte: string[] = []
  const teile: Array<(uebersetzt: string[]) => string> = []

  const merke = (text: string) => {
    const index = texte.push(text) - 1
    return (uebersetzt: string[]) => uebersetzt[index] ?? text
  }

  let abschnitt: string[] = []
  const abschnittAblegen = () => {
    if (abschnitt.length === 0) return
    const roh = abschnitt.join('\n')
    abschnitt = []
    const kern = roh.trim()
    if (!kern) {
      teile.push(() => roh)
      return
    }
    // Leerzeilen am Rand selbst behalten, DeepL schneidet sie ab
    const vorn = roh.slice(0, roh.indexOf(kern))
    const hinten = roh.slice(vorn.length + kern.length)
    const lese = merke(kern)
    teile.push((u) => vorn + lese(u) + hinten)
  }

  for (const zeile of inhalt.split('\n')) {
    if (!istBildzeile(zeile)) {
      abschnitt.push(zeile)
      continue
    }
    abschnittAblegen()
    const bild = parseBild(zeile)
    if (!bild) {
      teile.push(() => zeile)
      continue
    }
    const alt = bild.alt ? merke(bild.alt) : null
    const unterschrift = bild.unterschrift ? merke(bild.unterschrift) : null
    teile.push((u) =>
      schreibeBild({
        ...bild,
        alt: alt ? alt(u) : '',
        unterschrift: unterschrift ? unterschrift(u) : undefined,
      })
    )
  }
  abschnittAblegen()

  return { texte, zusammensetzen: (u) => teile.map((teil) => teil(u)).join('\n') }
}
