/**
 * Rechtstexte zur eigenen Kursbuchung: AGB-Abschnitt und Absatz für die
 * Datenschutzerklärung.
 *
 * ENTWURF, am 27.12.2026 ohne anwaltliche Prüfung geschrieben. Vor dem
 * Einschalten von BUCHUNG_AKTIV prüfen lassen, vor allem Abos (Laufzeit,
 * Kündigung, Widerruf) und die Angaben zu Kindern. Die Seiten zeigen die
 * Abschnitte nur bei eingeschalteter Buchung.
 */

import Link from 'next/link'

const karte =
  'bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl scroll-mt-24'
const titel = 'text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8'
const fliesstext = 'space-y-6 text-[var(--pepe-t80)] leading-relaxed'
const verweis = 'text-[var(--pepe-accent-text)] underline'

/** AGB Abschnitt 8a. Der Buchungsdialog verlinkt auf den Anker #kursbuchung. */
export function AgbKursbuchung({ stornoStunden, lang }: { stornoStunden: number; lang: string }) {
  return (
    <div id="kursbuchung" className={karte}>
      <h2 className={titel}>8a. Kurse über unsere eigene Buchung</h2>
      <div className={fliesstext}>
        <p>
          Für Kurse, die du über den Kursplan auf dieser Website buchst, gelten die folgenden Regeln.
          Soweit sie von den Abschnitten 6 und 8 abweichen, gehen sie vor.
        </p>
        <ol className="list-decimal pl-6 space-y-4">
          <li>
            Der Vertrag kommt zustande, wenn wir die Buchung per E-Mail bestätigen. Bei
            Online-Zahlung halten wir den Platz für die Dauer des Bezahlvorgangs frei. Kommt die
            Zahlung erst danach an und ist der Kurs voll, erhältst du den Betrag zurück.
          </li>
          <li>
            Du kannst eine Buchung bis {stornoStunden} Stunden vor Kursbeginn in deinem Konto
            kostenlos stornieren. Eine online bezahlte Einzelbuchung erstatten wir dann auf dem Weg,
            auf dem du bezahlt hast. Danach ist eine Erstattung ausgeschlossen, soweit gesetzlich
            zulässig.
          </li>
          <li>
            Eine Einheit deiner Mehrfachkarte wird bei der Buchung zurückgelegt und erst entwertet,
            wenn du am Kurs teilgenommen hast. Stornierst du oder kommst du nicht, bleibt sie
            erhalten.
          </li>
          <li>
            Die Gültigkeit einer Mehrfachkarte und die Kurse, für die sie gilt, stehen beim Kauf
            dabei. Möchtest du eine Karte weitergeben, schreib uns, dann übertragen wir sie.
          </li>
          <li>
            Verlegen wir einen Termin, kannst du bis zum Beginn kostenlos stornieren. Sagen wir ihn
            ab, erstatten wir eine online bezahlte Einzelbuchung und geben zurückgelegte Einheiten frei.
          </li>
          <li>
            Ein Abo läuft auf unbestimmte Zeit und wird monatlich im Voraus bezahlt. Preis,
            enthaltene Kurse und eine etwaige Mindestlaufzeit stehen beim Abschluss dabei. Du kannst
            jederzeit zum Ende des bezahlten Monats kündigen, bei einer Mindestlaufzeit frühestens zu
            deren Ende. Das geht im Konto oder ohne Anmeldung{' '}
            <Link href={`/${lang}/vertrag`} className={verweis}>
              über dieses Formular
            </Link>
            .
          </li>
          <li>
            Kinder bucht ein Elternteil oder eine andere sorgeberechtigte Person über das eigene
            Konto.
          </li>
          <li>
            Für Gäste mit Urban Sports Club oder Wellpass gelten zusätzlich die Bedingungen des
            jeweiligen Anbieters, auch für den Check-in.
          </li>
        </ol>
        <p>
          Kurse mit festem Termin sind vom Widerrufsrecht ausgenommen (Abschnitt 10). Bei
          Mehrfachkarten und Abos kann ein Widerrufsrecht von vierzehn Tagen bestehen. Den Widerruf
          kannst du ebenfalls{' '}
          <Link href={`/${lang}/vertrag?art=widerruf`} className={verweis}>
            online erklären
          </Link>
          .
        </p>
      </div>
    </div>
  )
}

/** Datenschutzerklärung Abschnitt 9b. */
export function DatenschutzKursbuchung() {
  return (
    <div id="kursbuchung" className={karte}>
      <h2 className={titel}>9b. Kursbuchung und Kundenkonto</h2>
      <div className={fliesstext}>
        <p>Wenn du bei uns einen Kurs buchst, verarbeiten wir:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li>deinen Namen, deine E-Mail-Adresse und, wenn du sie angibst, deine Telefonnummer</li>
          <li>deine Buchungen, Wartelistenplätze und Teilnahmen</li>
          <li>deine Karten, Abos und Zahlungen, aber keine Kartennummern</li>
          <li>
            bei Kinderkursen den Vornamen und das Geburtsjahr des Kindes und eine Telefonnummer für
            den Notfall
          </li>
        </ul>
        <p>
          Wir brauchen diese Angaben, um deine Buchung abzuwickeln, dich über Änderungen zu
          informieren und den Kurs durchzuführen. An einen Kurs erinnern wir dich per E-Mail, das
          kannst du im Konto abschalten. Für den Newsletter meldet dich eine Buchung nicht an.
          <br />
          <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1
          lit. b DSGVO.
        </p>
        <p>
          Wer den Kurs leitet, sieht die Teilnehmerliste mit Namen, bei Kindern auch Alter und
          Notfallnummer. Zum Anmelden schicken wir dir einen Code per E-Mail und setzen ein technisch
          nötiges Cookie. Zum Schutz vor Missbrauch speichern wir zu Anmeldeversuchen für einen Tag
          einen nicht lesbaren Prüfwert.
        </p>
        <p>
          Die Daten liegen beim Dienstleister Supabase, E-Mails verschicken wir über Resend. Zahlst du
          online, gibst du deine Zahlungsdaten direkt bei Stripe ein. Zur Übermittlung in Drittländer
          siehe Abschnitt 17.
        </p>
        <p>
          Du kannst deine Daten im Konto herunterladen und das Konto löschen. Dann entfernen wir Name,
          Kontaktdaten und die Angaben zu Kindern. Angaben zu Zahlungen bewahren wir ohne deinen Namen
          so lange auf, wie es steuer- und handelsrechtlich nötig ist.
          <br />
          <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1
          lit. c DSGVO.
        </p>
      </div>
    </div>
  )
}
