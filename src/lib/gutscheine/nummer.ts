/**
 * Erzeugt Gutscheinnummern wie „PD-7K3M-Q9XF“.
 *
 * Die Nummer ist Verwendungszweck der Überweisung und steht auf dem Gutschein.
 * Sie ist zufällig statt fortlaufend: Aus einer bekannten Nummer lässt sich
 * so keine zweite gültige ableiten. Zeichen, die man am Telefon oder auf
 * einem Kontoauszug verwechselt (0 und O, 1, I und L), kommen nicht vor.
 */

import { randomInt } from 'node:crypto'

const ZEICHEN = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

const block = () =>
  Array.from({ length: 4 }, () => ZEICHEN[randomInt(ZEICHEN.length)]).join('')

/** „PD“ für gekaufte Gutscheine, „WK“ für den Willkommensgutschein. */
export function neueNummer(vorsatz: 'PD' | 'WK' = 'PD'): string {
  return `${vorsatz}-${block()}-${block()}`
}

export const NUMMER_MUSTER = /^PD-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/
