/** Kennzahlen, offene Aufgaben, Regeln, Export und Protokoll. Kundendaten, deshalb ab Editor. */

import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/admin/PageHeader'
import StatsCard from '@/components/admin/StatsCard'
import { Abschnitt, detailText, Kasten, Leer, Marke, verweis, wer } from '@/components/admin/buchung/anzeige'
import { ErklaerungErledigen, MailErneut, RegelnFormular } from '@/components/admin/buchung/BuchungenAktionen'
import { Auswahl, Feld } from '@/components/admin/buchung/formular'
import { kennzahlen, ladeProtokoll, zuErledigen } from '@/lib/buchung/auswertung'
import { db } from '@/lib/buchung/db'
import { ERKLAERUNG } from '@/lib/buchung/erklaerungen'
import { ladeRegeln } from '@/lib/buchung/regeln'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { berlinTag, terminText } from '@/lib/buchung/zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { canRoleEdit, isRoleSuperAdmin } from '@/lib/roles'
import { getUserRole } from '@/lib/roles.server'

export const dynamic = 'force-dynamic'

const prozent = (anteil: number | null) => (anteil === null ? 'Noch keine Daten' : `${Math.round(anteil * 100)} %`)

const AKTION: Record<string, string> = {
  'abo.fortgesetzt': 'Abo fortgesetzt',
  'abo.gekuendigt': 'Abo gekündigt',
  'abo.pausiert': 'Abo pausiert',
  'angebot.geaendert': 'Angebot geändert',
  'anwesenheit.korrigiert': 'Anwesenheit korrigiert',
  'buchung.angelegt': 'Buchung vom Team angelegt',
  'buchung.storniert': 'Buchung storniert',
  'csv.exportiert': 'CSV exportiert',
  'erklaerung.erledigt': 'Erklärung erledigt',
  'gast.eingetragen': 'Gast eingetragen',
  'karte.korrigiert': 'Guthaben korrigiert',
  'karte.uebernommen': 'Karte übernommen',
  'karte.verkauft': 'Karte verkauft',
  'kind.angelegt': 'Kind vom Team angelegt',
  'konto.angelegt': 'Person angelegt',
  'konto.exportiert': 'Auskunft heruntergeladen',
  'konto.geaendert': 'Daten einer Person geändert',
  'konto.geloescht': 'Konto gelöscht',
  'mail.erneut': 'Mail erneut verschickt',
  'partner.status': 'Partner-Check-in vermerkt',
  'produkt.angelegt': 'Produkt angelegt',
  'produkt.geaendert': 'Produkt geändert',
  'regeln.geaendert': 'Regeln geändert',
  'termin.abgesagt': 'Termin abgesagt',
  'termin.angelegt': 'Sondertermin angelegt',
  'termin.geaendert': 'Termin geändert',
  'trainer.angelegt': 'Trainer:in angelegt',
  'trainer.geaendert': 'Trainer:in geändert',
  'zahlung.erstattet': 'Zahlung erstattet',
  'zahlung.vor_ort': 'Zahlung vor Ort vermerkt',
  'zahlung.vor_ort_zurueck': 'Zahlung vor Ort zurückgenommen',
}

function Aufgaben({ titel, anzahl, children }: { titel: string; anzahl: number; children: React.ReactNode }) {
  if (anzahl === 0) return null
  return (
    <div className="space-y-3">
      <h3 className="text-base font-medium text-white">
        {titel} ({anzahl})
      </h3>
      <ul className="space-y-3">{children}</ul>
    </div>
  )
}

function Zeile({ children, aktion }: { children: React.ReactNode; aktion?: React.ReactNode }) {
  return (
    <li>
      <Kasten className="flex flex-wrap items-center justify-between gap-3 text-sm text-white/70">
        <div className="min-w-0 space-y-1 break-words">{children}</div>
        {aktion}
      </Kasten>
    </li>
  )
}

export default async function BuchungenPage() {
  if (!buchungAktiv()) notFound()
  const role = await getUserRole()
  if (!canRoleEdit(role)) redirect('/admin')
  const istSuper = isRoleSuperAdmin(role)

  const jetzt = new Date()
  const heute = berlinTag(jetzt)
  const [zahlen, offen, regeln, protokoll] = await Promise.all([
    kennzahlen(jetzt),
    zuErledigen(jetzt),
    ladeRegeln(db),
    ladeProtokoll(),
  ])
  const { umsatz } = zahlen
  const nichtsOffen = [offen.erklaerungen, offen.mails, offen.stripe, offen.erstattungen, offen.ohneAnwesenheit].every(
    (l) => l.length === 0
  )

  return (
    <div className="space-y-10">
      <PageHeader title="Buchungen" description="Was läuft, was offen ist und nach welchen Regeln gebucht wird." />

      <Abschnitt titel="Zu erledigen">
        {nichtsOffen && <Leer>Gerade ist nichts offen.</Leer>}
        <Aufgaben titel="Kündigungen und Widerrufe" anzahl={offen.erklaerungen.length}>
          {offen.erklaerungen.map((e) => (
            <Zeile key={e.id} aktion={<ErklaerungErledigen id={e.id} />}>
              <p className="text-base font-medium text-white">
                {ERKLAERUNG[e.type]}: {e.contract}
              </p>
              <p>
                {e.name}, {e.email}
              </p>
              <p>Eingegangen am {terminText(e.createdAt)}</p>
              {e.wantedDate && <p>Gewünscht zum: {e.wantedDate}</p>}
              {e.reason && <p>Grund: {e.reason}</p>}
              {e.customerId ? (
                <Link className={verweis} href={`/admin/kunden/${e.customerId}`}>
                  Zur Person
                </Link>
              ) : (
                <p>Zu dieser Mailadresse gibt es kein Konto.</p>
              )}
            </Zeile>
          ))}
        </Aufgaben>
        <Aufgaben titel="Mails, die nicht ankamen" anzahl={offen.mails.length}>
          {offen.mails.map((m) => (
            <Zeile key={m.id} aktion={m.status === 'FEHLGESCHLAGEN' && <MailErneut id={m.id} />}>
              <p className="text-base font-medium text-white">{m.subject}</p>
              <p>
                An {m.recipient}, {terminText(m.createdAt)}
              </p>
              <p>
                {m.status === 'UNZUSTELLBAR'
                  ? 'Unzustellbar. Bitte prüfe die Mailadresse der Person.'
                  : `Fehler: ${m.lastError ?? 'unbekannt'}`}
              </p>
            </Zeile>
          ))}
        </Aufgaben>
        <Aufgaben titel="Meldungen von Stripe, die nicht verarbeitet sind" anzahl={offen.stripe.length}>
          {offen.stripe.map((s) => (
            <Zeile key={s.id}>
              <p className="text-base font-medium text-white">{s.type}</p>
              <p>
                {s.id}, {terminText(s.receivedAt)}
              </p>
              <p>Fehler: {s.error ?? 'unbekannt'}. Stripe schickt die Meldung von selbst noch einmal.</p>
            </Zeile>
          ))}
        </Aufgaben>
        <Aufgaben titel="Fällige Erstattungen" anzahl={offen.erstattungen.length}>
          {offen.erstattungen.map((k) => (
            <Zeile key={k.id}>
              <p className="text-base font-medium text-white">{euro(k.amountCent - k.refundedCent)}</p>
              <p>{k.productName}</p>
              <p>Wird automatisch weiter versucht. Bleibt sie hier stehen, sieh bitte bei Stripe nach.</p>
              <Link className={verweis} href={`/admin/kunden/${k.customerId}`}>
                Zur Person
              </Link>
            </Zeile>
          ))}
        </Aufgaben>
        <Aufgaben titel="Kurse ohne Anwesenheit" anzahl={offen.ohneAnwesenheit.length}>
          {offen.ohneAnwesenheit.map((s) => (
            <Zeile key={s.id}>
              <p className="text-base font-medium text-white">
                {s.course.title}, {terminText(s.startsAt)}
              </p>
              <Link className={verweis} href={`/trainer/${s.id}`}>
                Anwesenheit eintragen
              </Link>
            </Zeile>
          ))}
        </Aufgaben>
        {offen.erledigte.length > 0 && (
          <details className="text-sm text-white/70">
            <summary className="flex min-h-11 cursor-pointer items-center focus-visible:outline-2 focus-visible:outline-[#016dca]">
              Zuletzt erledigte Kündigungen und Widerrufe
            </summary>
            <ul className="space-y-2">
              {offen.erledigte.map((e) => (
                <li key={e.id}>
                  {ERKLAERUNG[e.type]} von {e.name}, erledigt am {terminText(e.handledAt!)} durch{' '}
                  {wer(`team:${e.handledBy}`)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Abschnitt>

      <Abschnitt titel="Überblick">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatsCard compact label="Buchungen heute" value={zahlen.buchungenHeute} />
          <StatsCard compact label="Buchungen in 7 Tagen, mit heute" value={zahlen.buchungenWoche} />
          <StatsCard compact label="Auslastung der letzten 30 Tage" value={prozent(zahlen.auslastung)} />
          <StatsCard compact label="Nicht erschienen, letzte 30 Tage" value={prozent(zahlen.nichtErschienen)} />
          <StatsCard compact label="Aktive Abos" value={zahlen.aktiveAbos} />
          <StatsCard compact label="Offene Einheiten auf gültigen Karten" value={zahlen.kartenguthaben} />
          <StatsCard
            compact
            label="Partnerbesuche im Monat: Bildschirm gesehen"
            value={zahlen.partnerGesehen}
          />
          <StatsCard
            compact
            label="Partnerbesuche im Monat: vom Partner bestätigt"
            value={zahlen.partnerBestaetigt}
          />
        </div>
        <Kasten className="space-y-3 text-sm text-white/70">
          <p className="text-white/60">Umsatz in diesem Monat</p>
          <p className="text-3xl font-bold text-white">{euro(umsatz.summeCent)}</p>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-white/50">Bezahlte Käufe</dt>
              <dd className="text-white">{euro(umsatz.kaeufeCent)}</dd>
            </div>
            <div>
              <dt className="text-white/50">Davon erstattet</dt>
              <dd className="text-white">{euro(umsatz.erstattetCent)}</dd>
            </div>
            <div>
              <dt className="text-white/50">Vor Ort bezahlt</dt>
              <dd className="text-white">{euro(umsatz.vorOrtCent)}</dd>
            </div>
          </dl>
          <p>Eine Erstattung zählt in dem Monat, in dem gekauft wurde. Zahlungen vor Ort zählen am Kurstag.</p>
          <p className="font-medium text-white">Übersicht, kein Kassenbuch und kein Steuerbeleg.</p>
        </Kasten>
      </Abschnitt>

      {istSuper && (
        <Abschnitt
          titel="Export"
          text="Als CSV für Excel oder Numbers. Buchungen zählen nach Kurstag, Zahlungen nach Zahlungstag. Die Datei enthält Namen und Mailadressen."
        >
          <Kasten>
            <form action="/api/admin/buchung/csv" method="get" className="grid gap-4 sm:grid-cols-3">
              <Auswahl name="art" label="Inhalt" defaultValue="buchungen">
                <option value="buchungen">Buchungen</option>
                <option value="zahlungen">Zahlungen</option>
              </Auswahl>
              <Feld name="von" type="date" label="Von" required defaultValue={`${heute.slice(0, 7)}-01`} />
              <Feld name="bis" type="date" label="Bis" required defaultValue={heute} />
              <Button type="submit" variant="secondary" className="min-h-11 sm:col-span-3 sm:justify-self-start">
                CSV herunterladen
              </Button>
            </form>
          </Kasten>
        </Abschnitt>
      )}

      {istSuper && (
        <Abschnitt titel="Regeln" text="Gelten sofort, auch für Termine, die schon gebucht sind.">
          <Kasten>
            <RegelnFormular regeln={regeln} />
          </Kasten>
        </Abschnitt>
      )}

      <Abschnitt titel="Protokoll" text="Die letzten 100 Änderungen. Einträge lassen sich nicht löschen.">
        {protokoll.length === 0 && <Leer>Noch keine Einträge.</Leer>}
        <ul className="divide-y divide-white/[0.06] text-sm text-white/70">
          {protokoll.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <span className="text-white">{AKTION[p.action] ?? p.action}</span>
              <span>{terminText(p.createdAt)}</span>
              <span>{wer(p.actor)}</span>
              {p.entity === 'customer' && (
                <Link className={verweis} href={`/admin/kunden/${p.entityId}`}>
                  Zur Person
                </Link>
              )}
              {p.details !== null && (
                <span className="w-full break-words text-xs text-white/50">{detailText(p.details)}</span>
              )}
            </li>
          ))}
        </ul>
      </Abschnitt>

      {!istSuper && <Marke>Regeln und Export sieht nur ein Super Admin.</Marke>}
    </div>
  )
}
