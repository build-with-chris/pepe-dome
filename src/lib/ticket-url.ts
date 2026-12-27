/**
 * Ticketlink-Erkennung.
 *
 * Im `ticket_url`-Feld steht entweder eine echte URL (meist rausgegangen.de)
 * oder eine E-Mail-Adresse für Anmeldungen per Mail. Diese Unterscheidung war
 * vorher an drei Stellen dupliziert.
 *
 * Bewusst ohne 'use client' und ohne Imports: die Funktionen werden sowohl in
 * Server-Components (Eventdetailseite) als auch im Client (TicketLink)
 * gebraucht. Aus einem Client-Modul importiert wären sie serverseitig nur
 * Referenzen und der Aufruf würde den Render abbrechen.
 */

/** Anmeldung per Mail statt über einen Ticketshop? */
export function isMailTicket(ticketUrl: string): boolean {
  return ticketUrl.includes('@') && !ticketUrl.startsWith('http')
}

/** Führt der Link in unseren eigenen Kursplan, etwa bei Workshops? */
export function istEigeneBuchung(ticketUrl: string): boolean {
  return EIGENE_BUCHUNG.test(ticketUrl)
}

const EIGENE_BUCHUNG = /^https:\/\/(www\.)?pepe-dome\.de(?:\/(?:de|en))?(\/kursplan(?:\?.*)?)$/

/**
 * Baut das href-Attribut, ergänzt bei Mailadressen das mailto:-Schema. In der
 * Datenbank steht die eigene Buchung mit voller Adresse, weil auch Newsletter
 * und Suchmaschinen sie brauchen. Auf der Website bleibt man in seiner Sprache.
 */
export function ticketHref(ticketUrl: string, lang: 'de' | 'en' = 'de'): string {
  const eigene = EIGENE_BUCHUNG.exec(ticketUrl)
  if (eigene) return `/${lang}${eigene[2]}`
  if (isMailTicket(ticketUrl) && !ticketUrl.startsWith('mailto:')) {
    return `mailto:${ticketUrl}`
  }
  return ticketUrl
}
