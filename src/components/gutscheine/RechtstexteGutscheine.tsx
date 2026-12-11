/**
 * Rechtstexte zum Gutscheinverkauf: AGB-Abschnitt, Widerrufsbelehrung und
 * Absatz für die Datenschutzerklärung.
 *
 * ENTWURF, am 11.12.2026 ohne anwaltliche Prüfung geschrieben. Chris liest
 * gegen, bevor der Verkauf eingeschaltet wird. Die Seiten AGB und Datenschutz
 * zeigen diese Abschnitte nur, solange `GUTSCHEINE_AKTIV` gesetzt ist.
 *
 * Die Widerrufsbelehrung folgt dem gesetzlichen Muster (Anlage 1 zu
 * Art. 246a § 1 Abs. 2 EGBGB) in der Fassung für Dienstleistungen, das
 * Formular dem Muster aus Anlage 2.
 */
/* eslint-disable react/no-unescaped-entities */

import type { ReactNode } from 'react'
import { TRAEGERVEREIN } from '@/lib/traegerverein'

const karte =
  'bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl'
const titel = 'text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8'
const zwischentitel = 'text-lg font-semibold text-[var(--pepe-white)] mb-3'
const fliesstext = 'space-y-6 text-[var(--pepe-t80)] leading-relaxed'
const stark = 'text-[var(--pepe-white)]'

interface Kontakt {
  email: string
  phone?: string
}

function Anschrift({ kontakt }: { kontakt: Kontakt }) {
  return (
    <>
      {TRAEGERVEREIN.name}, {TRAEGERVEREIN.anschrift.slice(0, 2).join(', ')}
      {kontakt.phone ? `, Telefon: ${kontakt.phone}` : ''}, E-Mail: {kontakt.email}
    </>
  )
}

/** AGB Abschnitt 6a. Das Bestellformular verlinkt auf den Anker #gutscheine. */
export function AgbGutscheine() {
  return (
    <div id="gutscheine" className={`${karte} scroll-mt-24`}>
      <h2 className={titel}>6a. Gutscheine für Tickets</h2>

      <div className={fliesstext}>
        <ol className="list-decimal pl-6 space-y-4">
          <li>
            Über die Website können Gutscheine bestellt werden, die zum Bezug einer festen Zahl von
            Tickets berechtigen ("Ticket-Gutscheine"). Mit dem Klick auf "Zahlungspflichtig
            bestellen" gibst du ein verbindliches Angebot ab. Der Vertrag kommt zustande, wenn wir
            die Bestellung per E-Mail bestätigen.
          </li>
          <li>
            Abweichend von Abschnitt 4 wird ein Ticket-Gutschein per Überweisung im Voraus bezahlt.
            Der Betrag ist innerhalb von 14 Tagen nach der Bestellbestätigung auf das dort genannte
            Konto zu überweisen. Geht in dieser Zeit keine Zahlung ein, können wir die Bestellung
            stornieren.
          </li>
          <li>
            Nach Zahlungseingang schicken wir den Gutschein als PDF an die bei der Bestellung
            angegebene E-Mail-Adresse.
          </li>
          <li>
            Der Gutschein wird an der Abendkasse im Pepe Dome gegen die darauf genannte Zahl von
            Tickets für eine Veranstaltung nach Wahl getauscht. Er gilt für alle Shows im Pepe
            Dome, unabhängig vom jeweiligen Ticketpreis. Für Workshops, Kurse, Speisen und Getränke
            gilt er nicht.
          </li>
          <li>
            Eingelöst wird, solange für die gewünschte Veranstaltung Plätze frei sind. Ein Anspruch
            auf Tickets für eine bestimmte Veranstaltung besteht nicht.
          </li>
          <li>
            Ein Gutschein wird im Ganzen und nur einmal eingelöst. Alle Tickets eines Gutscheins
            gelten für dieselbe Veranstaltung.
          </li>
          <li>
            Der Gutschein ist 3 Jahre gültig, gerechnet ab dem Ende des Jahres, in dem die Zahlung
            eingegangen ist. Das Datum steht auf dem Gutschein.
          </li>
          <li>
            Eine Auszahlung in Geld ist ausgeschlossen, soweit gesetzlich zulässig. Das gilt auch
            für einen Unterschied zum Preis der gewählten Tickets.
          </li>
          <li>
            Der Gutschein ist übertragbar. Jede Gutscheinnummer kann nur einmal eingelöst werden.
            Wir dürfen an die Person leisten, die den Gutschein vorlegt. Für Verlust oder für die
            Einlösung durch Unbefugte, etwa nach Weitergabe einer Kopie, haften wir nicht.
          </li>
          <li>
            Fällt die Veranstaltung aus, für die der Gutschein eingelöst wurde, gilt Abschnitt 9.
            An die Stelle einer Erstattung in Geld tritt ein neuer Gutschein über dieselbe Zahl von
            Tickets.
          </li>
          <li>Das Widerrufsrecht für Ticket-Gutscheine regelt Abschnitt 10.</li>
        </ol>
      </div>
    </div>
  )
}

function Absatz({ children }: { children: ReactNode }) {
  return <p>{children}</p>
}

/** Ergänzung zu AGB Abschnitt 10: Belehrung und Formular für Ticket-Gutscheine. */
export function AgbWiderrufGutscheine({ kontakt }: { kontakt: Kontakt }) {
  return (
    <div id="widerruf-gutscheine" className={`${karte} scroll-mt-24`}>
      <h2 className={titel}>10a. Widerrufsbelehrung für Ticket-Gutscheine</h2>

      <div className={fliesstext}>
        <Absatz>
          Ein Ticket-Gutschein (Abschnitt 6a) ist an keinen Termin gebunden. Verbraucher:innen
          steht deshalb beim Kauf über die Website ein Widerrufsrecht zu.
        </Absatz>

        <div>
          <h3 className={zwischentitel}>Widerrufsrecht</h3>
          <div className="space-y-4">
            <Absatz>
              Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu
              widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des
              Vertragsabschlusses.
            </Absatz>
            <Absatz>
              Um dein Widerrufsrecht auszuüben, musst du uns (
              <strong className={stark}>
                <Anschrift kontakt={kontakt} />
              </strong>
              ) mittels einer eindeutigen Erklärung (z.B. ein mit der Post versandter Brief oder
              eine E-Mail) über deinen Entschluss, diesen Vertrag zu widerrufen, informieren. Du
              kannst dafür das unten stehende Muster-Widerrufsformular verwenden, das jedoch nicht
              vorgeschrieben ist.
            </Absatz>
            <Absatz>
              Zur Wahrung der Widerrufsfrist reicht es aus, dass du die Mitteilung über die
              Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absendest.
            </Absatz>
          </div>
        </div>

        <div>
          <h3 className={zwischentitel}>Folgen des Widerrufs</h3>
          <div className="space-y-4">
            <Absatz>
              Wenn du diesen Vertrag widerrufst, haben wir dir alle Zahlungen, die wir von dir
              erhalten haben, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag
              zurückzuzahlen, an dem die Mitteilung über deinen Widerruf dieses Vertrags bei uns
              eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das du
              bei der ursprünglichen Transaktion eingesetzt hast, es sei denn, mit dir wurde
              ausdrücklich etwas anderes vereinbart. In keinem Fall werden dir wegen dieser
              Rückzahlung Entgelte berechnet.
            </Absatz>
            <Absatz>
              Mit dem Widerruf verliert der Gutschein seine Gültigkeit. Wurde er bereits gegen
              Tickets für eine bestimmte Veranstaltung eingelöst, besteht für diese Tickets kein
              Widerrufsrecht (Abschnitt 10 Nr. 2).
            </Absatz>
          </div>
        </div>

        <div>
          <h3 className={zwischentitel}>Muster-Widerrufsformular</h3>
          <div className="space-y-4">
            <Absatz>
              (Wenn du den Vertrag widerrufen willst, fülle bitte dieses Formular aus und sende es
              zurück.)
            </Absatz>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                An <Anschrift kontakt={kontakt} />:
              </li>
              <li>
                Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über
                den Kauf des folgenden Gutscheins (Gutschein-Nr.):
              </li>
              <li>Bestellt am (*) / erhalten am (*)</li>
              <li>Name des/der Verbraucher(s)</li>
              <li>Anschrift des/der Verbraucher(s)</li>
              <li>Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)</li>
              <li>Datum</li>
            </ul>
            <Absatz>(*) Unzutreffendes streichen.</Absatz>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Datenschutzerklärung Abschnitt 9a. */
export function DatenschutzGutscheine() {
  return (
    <div id="gutscheine" className={`${karte} scroll-mt-24`}>
      <h2 className={titel}>9a. Bestellung von Gutscheinen</h2>

      <div className={fliesstext}>
        <p>
          Wenn du über unsere Website einen Gutschein bestellst, verarbeiten wir die Angaben aus
          dem Bestellformular:
        </p>
        <ul className="list-disc pl-6 space-y-2">
          <li>deinen Namen und deine E-Mail-Adresse</li>
          <li>das gewählte Paket und den Betrag</li>
          <li>
            die freiwillige Widmung: Name der beschenkten Person, Grußtext und Name der schenkenden
            Person
          </li>
          <li>
            Gutscheinnummer und Stand der Bestellung (bestellt, bezahlt, eingelöst) mit den
            jeweiligen Zeitpunkten
          </li>
        </ul>
        <p>
          Wir nutzen diese Daten, um die Bestellung abzuwickeln: für die Bestellbestätigung mit den
          Bankdaten, für die Zuordnung deiner Überweisung, für den Versand des Gutscheins und für
          die Einlösung an der Abendkasse. Die Widmung erscheint auf dem Gutschein. Bitte trage dort
          nur Angaben ein, mit denen die beschenkte Person einverstanden ist.
          <br />
          <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1
          lit. b DSGVO.
        </p>
        <p>
          Die Bestellung wird in unserer Datenbank beim Dienstleister Supabase gespeichert. Die
          E-Mails zur Bestellung verschicken wir über den Dienstleister Resend. Beide verarbeiten
          die Daten in unserem Auftrag. Zur Übermittlung in Drittländer siehe Abschnitt 17. Bei der
          Überweisung erhalten wir über unsere Bank die Angaben aus dem Zahlungsvorgang (Name,
          IBAN, Betrag, Verwendungszweck).
        </p>
        <p>
          Wir speichern die Bestellung bis zum Ablauf der Gültigkeit des Gutscheins. Soweit
          steuer- und handelsrechtliche Aufbewahrungspflichten bestehen, bewahren wir die dafür
          nötigen Angaben bis zu deren Ablauf auf.
          <br />
          <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1
          lit. c DSGVO.
        </p>
      </div>
    </div>
  )
}
