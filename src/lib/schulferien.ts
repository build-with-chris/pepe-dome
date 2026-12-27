/**
 * Schulferien in Bayern, dazu der unterrichtsfreie Buß- und Bettag.
 *
 * Quelle: https://www.km.bayern.de/termine/ferien-und-feiertage
 * (BayMBl. 2022 Nr. 747). Die Ferienordnung reicht bis zum Schuljahr
 * 2029/2030, hier steht sie bis September 2029. Danach nachtragen.
 */

import type { Tag } from './buchung/zeit'

/** Erster und letzter freier Tag. */
const FREI: [Tag, Tag][] = [
  ['2026-12-24', '2027-01-08'],
  ['2027-02-08', '2027-02-12'],
  ['2027-03-22', '2027-04-02'],
  ['2027-05-18', '2027-05-28'],
  ['2027-08-02', '2027-09-13'],
  ['2027-11-02', '2027-11-05'],
  ['2027-11-17', '2027-11-17'],
  ['2027-12-24', '2028-01-07'],
  ['2028-02-28', '2028-03-03'],
  ['2028-04-10', '2028-04-21'],
  ['2028-06-06', '2028-06-16'],
  ['2028-07-31', '2028-09-11'],
  ['2028-10-30', '2028-11-03'],
  ['2028-11-22', '2028-11-22'],
  ['2028-12-23', '2029-01-05'],
  ['2029-02-12', '2029-02-16'],
  ['2029-03-26', '2029-04-06'],
  ['2029-05-22', '2029-06-01'],
  ['2029-07-30', '2029-09-10'],
]

export function istSchulfrei(tag: Tag): boolean {
  return FREI.some(([von, bis]) => von <= tag && tag <= bis)
}
