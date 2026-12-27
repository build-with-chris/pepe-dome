/**
 * Schalter der Kursbuchung.
 *
 * Ohne `BUCHUNG_AKTIV` antworten alle Seiten mit 404 und alle Routen mit 503.
 * So darf der Code auf Produktion liegen, bevor die Tabellen angelegt, die
 * Preise eingetragen und die Rechtstexte gegengelesen sind.
 */

type Umgebung = Record<string, string | undefined>

export function buchungAktiv(env: Umgebung = process.env): boolean {
  return ['1', 'true'].includes(env.BUCHUNG_AKTIV?.trim().toLowerCase() ?? '')
}

/**
 * Onlinezahlung gibt es erst, wenn beide Schlüssel von Stripe da sind und die
 * richtige Sorte haben. Steht versehentlich der veröffentlichbare Schlüssel
 * (`pk_`) dort, bleibt es bei „vor Ort bezahlen“, statt dass jede Buchung an
 * Stripe scheitert. Auf der echten Website zählen nur Live-Schlüssel.
 */
export function stripeBereit(env: Umgebung = process.env): boolean {
  const schluessel = env.STRIPE_SECRET_KEY?.trim() ?? ''
  const muster = env.VERCEL_ENV === 'production' ? /^(sk|rk)_live_/ : /^(sk|rk)_/
  return muster.test(schluessel) && /^whsec_/.test(env.STRIPE_WEBHOOK_SECRET?.trim() ?? '')
}

/** Wohin Meldungen ans Team gehen. */
export function teamAdresse(env: Umgebung = process.env): string {
  return env.BUCHUNG_TEAM_AN?.trim() || 'info@pepe-dome.de'
}
