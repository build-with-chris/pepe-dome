/** Fachliche Fehler der Buchung. Der Code entscheidet über Text und Status. */

export const FEHLER = {
  NICHT_AKTIV: [503, 'Die Buchung ist noch nicht freigeschaltet.', 'Booking is not available yet.'],
  NICHT_ANGEMELDET: [401, 'Bitte melde dich an.', 'Please sign in.'],
  KEINE_BERECHTIGUNG: [403, 'Dafür fehlt dir die Berechtigung.', 'You are not allowed to do this.'],
  NICHT_GEFUNDEN: [404, 'Das haben wir nicht gefunden.', 'We could not find this.'],
  EINGABE: [400, 'Bitte prüfe deine Eingaben.', 'Please check your input.'],
  ABGESAGT: [409, 'Dieser Termin ist abgesagt.', 'This class has been cancelled.'],
  FRIST_VORBEI: [409, 'Für diesen Termin kann nicht mehr gebucht werden.', 'Booking for this class is closed.'],
  AUSGEBUCHT: [409, 'Der Kurs ist inzwischen ausgebucht.', 'This class is now full.'],
  SCHON_GEBUCHT: [409, 'Für diesen Termin gibt es schon eine Buchung.', 'There already is a booking for this class.'],
  KIND_FEHLT: [400, 'Bitte wähle aus, für welches Kind du buchst.', 'Please choose which child you are booking for.'],
  TARIF_UNGUELTIG: [409, 'Diese Zahlungsart ist nicht mehr möglich. Bitte wähle neu.', 'This payment option is no longer available. Please choose again.'],
  KARTE_LEER: [409, 'Auf der Karte ist keine freie Einheit mehr.', 'There are no credits left on this pass.'],
  SCHON_BEGONNEN: [409, 'Der Kurs hat schon begonnen.', 'The class has already started.'],
  NICHT_MOEGLICH: [409, 'Das geht in diesem Zustand nicht.', 'This is not possible right now.'],
  ZU_FRUEH: [409, 'Die Anwesenheit lässt sich erst am Kurstag eintragen.', 'Attendance can only be recorded on the day.'],
  ABO_VORHANDEN: [409, 'Dieses Abo läuft schon.', 'This membership is already running.'],
  ZAHLUNG_NICHT_BEREIT: [503, 'Die Onlinezahlung ist gerade nicht verfügbar.', 'Online payment is currently not available.'],
  ZU_VIELE_VERSUCHE: [429, 'Zu viele Versuche. Bitte warte 15 Minuten.', 'Too many attempts. Please wait 15 minutes.'],
  CODE_FALSCH: [400, 'Der Code stimmt nicht oder ist abgelaufen.', 'The code is wrong or has expired.'],
} as const satisfies Record<string, readonly [number, string, string]>

export type FehlerCode = keyof typeof FEHLER

export class BuchungsFehler extends Error {
  readonly status: number
  constructor(
    readonly code: FehlerCode,
    hinweis?: string
  ) {
    super(hinweis ?? FEHLER[code][1])
    this.name = 'BuchungsFehler'
    this.status = FEHLER[code][0]
  }

  text(locale = 'de'): string {
    return locale === 'en' ? FEHLER[this.code][2] : this.message
  }
}
