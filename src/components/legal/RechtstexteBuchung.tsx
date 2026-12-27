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
import { widerrufUrl } from '@/lib/buchung/mails'
import { kursRegeln, widerrufKartenUndAbos } from '@/lib/buchung/rechtstexte'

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
          Soweit sie von den Abschnitten 6, 8 und 9 abweichen, gehen sie vor.
        </p>
        <ol className="list-decimal pl-6 space-y-4">
          {kursRegeln(stornoStunden).map((regel) => (
            <li key={regel}>{regel}</li>
          ))}
        </ol>
        <p>
          <Link href={`/${lang}/vertrag`} className={verweis}>
            Zum Formular für Kündigung und Widerruf
          </Link>
        </p>
      </div>
    </div>
  )
}

/** AGB Abschnitt 10b: Widerrufsbelehrung für Mehrfachkarten und Abos. */
export function AgbWiderrufKurse({ lang }: { lang: string }) {
  return (
    <div id="widerruf-kurse" className={karte}>
      <h2 className={titel}>10b. Widerrufsbelehrung für Mehrfachkarten und Abos</h2>
      <div className={fliesstext}>
        <p>
          Eine Mehrfachkarte oder ein Abo ist an keinen Termin gebunden. Verbraucher:innen steht
          deshalb beim Kauf über die Website ein Widerrufsrecht zu. Für einzelne Kurse mit festem
          Termin gilt es nicht (Abschnitt 10).
        </p>
        {widerrufKartenUndAbos(widerrufUrl(lang)).map((a) => (
          <div key={a.titel}>
            <h3 className="text-lg font-semibold text-[var(--pepe-white)] mb-3">{a.titel}</h3>
            <div className="space-y-4">
              {a.absaetze.map((text) => (
                <p key={text} className="break-words">
                  {text}
                </p>
              ))}
              {a.liste && (
                <ul className="list-disc pl-6 space-y-2">
                  {a.liste.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ))}
        <p>
          <Link href={`/${lang}/vertrag?art=widerruf`} className={verweis}>
            Vertrag widerrufen
          </Link>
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
          Die Kurse leiten selbstständige Trainer:innen. Wer deinen Kurs leitet, bekommt vorher eine
          Teilnehmerliste mit Namen, bei Kindern mit Vornamen, Alter und Notfallnummer, und darf sie
          nur für diesen Kurs verwenden.
        </p>
        <p>
          Zum Anmelden schicken wir dir einen Code per E-Mail und setzen ein technisch nötiges Cookie.
          Zum Schutz vor Missbrauch speichern wir zu Anmeldeversuchen für einen Tag einen nicht
          lesbaren Prüfwert.
          <br />
          <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1
          lit. f DSGVO, § 25 Abs. 2 TDDDG.
        </p>
        <div>
          <p className="mb-3">Dabei helfen uns diese Dienstleister:</p>
          <ul className="list-disc pl-6 space-y-2">
            <li>Supabase speichert Konto, Buchungen, Karten und Abos und prüft die Anmeldung.</li>
            <li>Resend verschickt unsere E-Mails zu Buchungen und Verträgen.</li>
            <li>
              Stripe wickelt Online-Zahlungen und den Einzug der Abos ab. Deine Zahlungsdaten gibst du
              direkt bei Stripe ein, wir sehen sie nicht. Stripe erhält von uns Name, E-Mail-Adresse,
              Betrag und Bezeichnung des Kaufs. Einen Teil der Daten verarbeitet Stripe in eigener
              Verantwortung, etwa um Betrug zu verhindern. Mehr dazu:{' '}
              <a href="https://stripe.com/de/privacy" target="_blank" rel="noopener noreferrer" className={verweis}>
                stripe.com/de/privacy
              </a>
            </li>
          </ul>
          <p className="mt-3">Zur Übermittlung in Drittländer siehe Abschnitt 17.</p>
        </div>
        <p>
          Du kannst deine Daten im Konto herunterladen und das Konto jederzeit löschen. Dann entfernen
          wir Name, Kontaktdaten und die Angaben zu Kindern und löschen auch deinen Kundeneintrag bei
          Stripe. Nutzt du dein Konto nicht mehr, löschen wir es nach drei Jahren, gerechnet ab dem
          Ende des Jahres, in dem du zuletzt etwas gebucht, gekauft oder geändert hast.
        </p>
        <p>
          Kündigungen und Widerrufe bewahren wir mit Name und E-Mail-Adresse als Nachweis bis zum Ende
          des dritten Jahres nach dem Eingang auf, auch wenn du dein Konto vorher löschst. Belege über
          Zahlungen bewahren wir acht Jahre auf, wie es das Steuer- und Handelsrecht verlangt. Nach
          dem Löschen des Kontos steht dein Name dort nicht mehr.
          <br />
          <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1
          lit. c und f DSGVO.
        </p>
      </div>
    </div>
  )
}
