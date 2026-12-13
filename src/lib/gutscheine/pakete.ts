/**
 * Was es zu kaufen gibt und wie lange ein Gutschein gilt.
 *
 * Frei von Server-Abhängigkeiten: Die Bestellseite im Browser und die Routen
 * auf dem Server rechnen mit denselben Zahlen.
 */

export const PAKETE = [
  { tickets: 2, preisCent: 3000 },
  { tickets: 4, preisCent: 5500 },
] as const

export type Paket = (typeof PAKETE)[number]
export type Ticketzahl = Paket['tickets']

export function paketFuer(tickets: number): Paket | undefined {
  return PAKETE.find((paket) => paket.tickets === tickets)
}

/**
 * Was ein reguläres Ticket für eine Show kostet. Daran misst sich der Vorteil
 * der Pakete: 2 Tickets für 30 € sind 6 € weniger als zweimal 18 €.
 *
 * Ändert sich der reguläre Preis, muss diese Zahl mit. Sonst wirbt die Seite
 * mit einer Ersparnis, die es nicht gibt.
 */
export const REGULAER_CENT = 1800

/** Preis und Ersparnis eines Pakets gegenüber regulären Einzeltickets. */
export function vorteil(paket: Paket) {
  const regulaerCent = paket.tickets * REGULAER_CENT
  return {
    regulaerCent,
    ersparnisCent: regulaerCent - paket.preisCent,
    proTicketCent: paket.preisCent / paket.tickets,
  }
}

/** Obergrenzen für die Widmung, damit sie sicher auf den Gutschein passt. */
export const MAX_NAME = 40
export const MAX_GRUSS = 180

/** „30,00 €“ bzw. „€30.00“. */
export function euro(cent: number, locale: 'de' | 'en' = 'de'): string {
  return new Intl.NumberFormat(locale === 'en' ? 'en-IE' : 'de-DE', {
    style: 'currency',
    currency: 'EUR',
  }).format(cent / 100)
}

/**
 * Letzter Tag der Gültigkeit: Ende des dritten Jahres nach dem Jahr der
 * Zahlung. Dieselbe Regel wie für Mehrfachkarten in AGB Abschnitt 6.
 *
 * Das Jahr zählt nach deutscher Zeit, sonst läge eine Zahlung in der
 * Silvesternacht je nach Server im falschen Jahr. Zurück kommt ein reines
 * Datum (Mitternacht UTC), passend zur Spalte `valid_until`.
 */
export function gueltigBis(bezahltAm: Date): Date {
  const jahr = Number(
    new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Europe/Berlin' }).format(
      bezahltAm
    )
  )
  return new Date(Date.UTC(jahr + 3, 11, 31))
}

/** „31.12.2029“. Liest ein reines Datum, deshalb ohne Umrechnung der Zeitzone. */
export function datumKurz(tag: Date | string): string {
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(tag))
}
