/** Formularwerte lesen. Was nicht lesbar ist, wird zur Fehlermeldung am Formular. */

export const text = (f: FormData, name: string): string | null => String(f.get(name) ?? '').trim() || null

export const haken = (f: FormData, name: string): boolean => f.get(name) === 'on'

export function zahl(f: FormData, name: string): number | null {
  const wert = text(f, name)
  if (wert === null) return null
  if (!/^-?\d{1,6}$/.test(wert)) throw new Error('Bitte gib eine ganze Zahl ein.')
  return Number(wert)
}

/** „12,50“ wird 1250. Bewusst ohne Kommazahlen gerechnet, damit kein Cent verrutscht. */
export function cent(f: FormData, name: string): number {
  const teile = /^(\d{1,4})(?:[.,](\d{1,2}))?$/.exec(text(f, name) ?? '')
  if (!teile) throw new Error('Bitte gib den Betrag in Euro ein, zum Beispiel 12,50.')
  return Number(teile[1]) * 100 + Number((teile[2] ?? '').padEnd(2, '0'))
}

/** 1250 wird „12,50“, passend für das Eingabefeld. */
export const alsEuro = (c: number): string => `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`
