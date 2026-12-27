/**
 * Rechtstexte zur Kursbuchung als reiner Text. Die AGB-Seite und die Mails
 * lesen beide von hier, damit im Postfach dasselbe steht wie auf der Website.
 *
 * ENTWURF, ohne anwaltliche Prüfung geschrieben. Vor dem Einschalten von
 * BUCHUNG_AKTIV prüfen lassen.
 *
 * Belehrung und Formular folgen den gesetzlichen Mustern (Anlage 1 und 2 zu
 * Art. 246a EGBGB) in der Fassung für Dienstleistungen, in Du-Form wie der
 * Rest der Website.
 */

import { getSiteContent } from '@/lib/data'
import { TRAEGERVEREIN } from '@/lib/traegerverein'

export function vereinsKontakt(): string {
  const { email, phone } = getSiteContent()
  return [
    TRAEGERVEREIN.name,
    ...TRAEGERVEREIN.anschrift.slice(0, 2),
    ...(phone ? [`Telefon: ${phone}`] : []),
    `E-Mail: ${email || 'info@pepe-dome.de'}`,
  ].join(', ')
}

/** AGB Abschnitt 8a, ein Eintrag je Nummer. */
export function kursRegeln(stornoStunden: number): string[] {
  return [
    'Der Vertrag kommt zustande, wenn wir deine Buchung oder deinen Kauf per E-Mail bestätigen. Bei Online-Zahlung halten wir den Platz für die Dauer des Bezahlvorgangs frei. Kommt die Zahlung erst danach an und ist der Kurs voll, erhältst du den Betrag zurück.',
    `Du kannst eine Buchung bis ${stornoStunden} Stunden vor Kursbeginn in deinem Konto kostenlos stornieren. Eine online bezahlte Einzelbuchung erstatten wir dann auf dem Weg, auf dem du bezahlt hast. Danach ist eine Erstattung ausgeschlossen.`,
    'Eine Einheit deiner Mehrfachkarte wird bei der Buchung zurückgelegt und erst entwertet, wenn du am Kurs teilgenommen hast. Stornierst du oder kommst du nicht, bleibt sie erhalten.',
    'Die Gültigkeit einer Mehrfachkarte und die Kurse, für die sie gilt, stehen beim Kauf dabei. Karten und Abos gelten nur für dich oder das angegebene Kind. Hast du einen triftigen Grund, etwa einen Umzug, kannst du eine Karte an eine andere Person weitergeben. Schreib uns dazu, dann übertragen wir sie.',
    'Fällt ein Kurs aus, kannst du einen Ersatztermin buchen. Für eine online bezahlte Einzelbuchung schreiben wir dir dafür eine Einheit gut, die Einheit einer Mehrfachkarte wird wieder frei, und beim Abo zählt die Buchung nicht mit. Möchtest du lieber dein Geld zurück, erstatten wir dir den Preis für den ausgefallenen Kurs. Verlegen wir einen Termin, kannst du bis zum neuen Beginn kostenlos stornieren.',
    'Die Kurse finden auch in den Schulferien statt. Welche Termine es gibt, steht im Kursplan.',
    'Ein Abo läuft auf unbestimmte Zeit und wird monatlich im Voraus bezahlt. Preis, enthaltene Kurse und eine etwaige Mindestlaufzeit in Monaten stehen beim Abschluss dabei. Du kannst jederzeit zum Ende des bezahlten Monats kündigen, bei einer Mindestlaufzeit frühestens zu deren Ende. Das geht im Konto oder ohne Anmeldung über das Kündigungsformular, das unten auf jeder Seite verlinkt ist. Wir bestätigen die Kündigung per E-Mail und nennen dir das Datum, an dem das Abo endet.',
    'Kinder bucht ein Elternteil oder eine andere sorgeberechtigte Person über das eigene Konto.',
    'Unsere Kurse leiten selbstständige Trainer:innen. Dein Vertragspartner ist der Veranstalter.',
    'Für Gäste mit Urban Sports Club oder Wellpass gelten zusätzlich die Bedingungen des jeweiligen Anbieters, auch für den Check-in.',
  ]
}

export interface RechtsAbschnitt {
  titel: string
  absaetze: string[]
  liste?: string[]
}

/** AGB Abschnitt 10b: Belehrung und Formular für Mehrfachkarten und Abos. */
export function widerrufKartenUndAbos(formularUrl: string): RechtsAbschnitt[] {
  const kontakt = vereinsKontakt()
  return [
    {
      titel: 'Widerrufsrecht',
      absaetze: [
        'Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.',
        `Um dein Widerrufsrecht auszuüben, musst du uns (${kontakt}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über deinen Entschluss, diesen Vertrag zu widerrufen, informieren. Du kannst dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.`,
        `Du kannst dein Widerrufsrecht auch online unter ${formularUrl} ausüben. Wenn du diese Online-Funktion nutzt, übermitteln wir dir auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.`,
        'Zur Wahrung der Widerrufsfrist reicht es aus, dass du die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absendest.',
      ],
    },
    {
      titel: 'Folgen des Widerrufs',
      absaetze: [
        'Wenn du diesen Vertrag widerrufst, haben wir dir alle Zahlungen, die wir von dir erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über deinen Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das du bei der ursprünglichen Transaktion eingesetzt hast, es sei denn, mit dir wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden dir wegen dieser Rückzahlung Entgelte berechnet.',
        'Hast du verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen sollen, so hast du uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem du uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichtest, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.',
      ],
    },
    {
      titel: 'Vorzeitiges Erlöschen',
      absaetze: [
        'Das Widerrufsrecht erlischt, wenn wir die Leistung vollständig erbracht haben und du vorher ausdrücklich zugestimmt hast, dass wir vor Ablauf der Widerrufsfrist beginnen, und bestätigt hast, dass du davon weißt. Bei einer Mehrfachkarte ist das der Fall, wenn alle Einheiten genutzt sind.',
      ],
    },
    {
      titel: 'Muster-Widerrufsformular',
      absaetze: ['(Wenn du den Vertrag widerrufen willst, dann fülle bitte dieses Formular aus und sende es zurück.)'],
      liste: [
        `An ${kontakt}:`,
        'Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung (*)',
        'Bestellt am (*) / erhalten am (*)',
        'Name des/der Verbraucher(s)',
        'Anschrift des/der Verbraucher(s)',
        'Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)',
        'Datum',
        '(*) Unzutreffendes streichen.',
      ],
    },
  ]
}
