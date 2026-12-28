/**
 * Die Winterpause 2026/27: Der Dome wird umgebaut, Shows gibt es wieder ab
 * April 2027.
 *
 * Das stand bisher nur in den häufigen Fragen der Gutscheinseite. Wer auf die
 * Startseite kam, sah Showfotos und als nächste Show einen Termin in über drei
 * Monaten, ohne Erklärung.
 *
 * Die Texte dazu stehen in den Wörterbüchern unter "spielpause". Nach dem
 * Stichtag verschwinden Hinweis und Sondertexte von selbst. Für eine neue
 * Pause: Datum hier und Texte dort ändern.
 */
const ENDE_DER_PAUSE = new Date('2027-04-01T00:00:00+02:00')

export function spielpauseAktiv(now: Date = new Date()): boolean {
  return now < ENDE_DER_PAUSE
}
