'use client'

import { useEffect, useState } from 'react'
import { anfrage } from '@/lib/buchung/anfrage'
import type { Stand } from '@/lib/buchung/karten'
import type { Tarif } from '@/lib/buchung/tarife'
import { datumText } from '@/lib/buchung/zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { alsEuro, cent, haken, text, zahl } from './eingabe'
import { AktionsDialog, Auswahl, Fehler, Feld, Haken, Textfeld } from './formular'

const API = '/api/admin/buchung'

interface Person {
  id: string
  name: string
  email: string
  phone: string | null
}

function PersonFelder({ person }: { person?: Person }) {
  return (
    <>
      <Feld name="name" label="Name" required maxLength={100} defaultValue={person?.name} />
      <Feld
        name="email"
        type="email"
        label="Mailadresse"
        required
        maxLength={200}
        defaultValue={person?.email}
        hinweis="Damit meldet sich die Person an und bekommt ihre Bestätigungen."
      />
      <Feld name="phone" type="tel" label="Telefon (freiwillig)" maxLength={25} defaultValue={person?.phone ?? ''} />
    </>
  )
}

const bauePerson = (f: FormData) => ({ name: text(f, 'name'), email: text(f, 'email'), phone: text(f, 'phone') })

export function PersonAnlegen() {
  return (
    <AktionsDialog
      knopf="Person anlegen"
      variante="primary"
      titel="Person anlegen"
      text="Es geht keine Mail raus. Meldet sich die Person später mit dieser Adresse an, gehört das Konto ihr."
      absenden="Anlegen"
      url={`${API}/kunden`}
      baue={bauePerson}
      erfolg="Die Person ist angelegt. Du findest sie über die Suche."
    >
      <PersonFelder />
    </AktionsDialog>
  )
}

export function PersonAendern({ person }: { person: Person }) {
  return (
    <AktionsDialog
      knopf="Daten ändern"
      titel="Daten ändern"
      absenden="Speichern"
      url={`${API}/kunden/${person.id}`}
      method="PATCH"
      baue={bauePerson}
      erfolg="Gespeichert."
    >
      <PersonFelder person={person} />
    </AktionsDialog>
  )
}

export function NotizAendern({ id, notiz }: { id: string; notiz: string | null }) {
  return (
    <AktionsDialog
      knopf="Notiz bearbeiten"
      titel="Interne Notiz"
      absenden="Speichern"
      url={`${API}/kunden/${id}`}
      method="PATCH"
      baue={(f) => ({ internalNote: text(f, 'internalNote') })}
      erfolg="Gespeichert."
    >
      <Textfeld
        name="internalNote"
        label="Notiz"
        rows={5}
        maxLength={2000}
        defaultValue={notiz ?? ''}
        hinweis="Sieht nur das Team. Bitte keine Angaben zur Gesundheit."
      />
    </AktionsDialog>
  )
}

export function KindAnlegen({ customerId, notfall }: { customerId: string; notfall: string | null }) {
  return (
    <AktionsDialog
      knopf="Kind anlegen"
      titel="Kind anlegen"
      text="Bitte nur, wenn der Elternteil dabei ist oder darum gebeten hat."
      absenden="Anlegen"
      url={`${API}/kunden/${customerId}/kinder`}
      baue={(f) => ({
        firstName: text(f, 'firstName'),
        birthYear: zahl(f, 'birthYear'),
        emergencyPhone: text(f, 'emergencyPhone'),
      })}
      erfolg="Das Kind ist angelegt."
    >
      <Feld name="firstName" label="Vorname" required maxLength={60} />
      <Feld name="birthYear" type="number" label="Geburtsjahr" required />
      <Feld
        name="emergencyPhone"
        type="tel"
        label="Telefonnummer für den Notfall"
        required
        maxLength={25}
        defaultValue={notfall ?? ''}
        hinweis="Gilt für alle Kinder im Konto."
      />
    </AktionsDialog>
  )
}

export function KontoLoeschen({ id }: { id: string }) {
  return (
    <AktionsDialog<{ offenerLogin: string | null }>
      knopf="Konto löschen"
      variante="ghost"
      titel="Konto wirklich löschen?"
      text="Name, Mailadresse, Telefon, Kinder und Notiz verschwinden. Buchungen und Zahlungen bleiben ohne Namen stehen, weil Belege aufbewahrt werden müssen. Das lässt sich nicht rückgängig machen."
      absenden="Konto löschen"
      gefaehrlich
      url={`${API}/kunden/${id}`}
      method="DELETE"
      erfolg={({ offenerLogin }) =>
        offenerLogin
          ? `Die Daten sind gelöscht, der Login aber noch nicht. Bitte lösche in Supabase unter Authentication den Eintrag ${offenerLogin}.`
          : 'Das Konto ist gelöscht.'
      }
    />
  )
}

// -------------------------------------------------------------- Buchungen

export function BuchungStornieren({
  id,
  name,
  fristVorbei,
  onlineBezahlt,
  darfErstatten,
}: {
  id: string
  name: string
  fristVorbei: boolean
  onlineBezahlt: boolean
  darfErstatten: boolean
}) {
  const kulanz = fristVorbei && onlineBezahlt
  return (
    <AktionsDialog
      knopf="Stornieren"
      variante="ghost"
      titel="Buchung stornieren?"
      text={`${name}. Die Person bekommt eine Mail. Eine Karteneinheit wird wieder frei.${
        onlineBezahlt && !fristVorbei ? ' Die Onlinezahlung geht zurück.' : ''
      }`}
      absenden="Buchung stornieren"
      gefaehrlich
      url={`${API}/buchungen/${id}/storno`}
      baue={(f) => ({ trotzFrist: haken(f, 'trotzFrist') })}
      erfolg="Die Buchung ist storniert."
    >
      {kulanz && darfErstatten && (
        <Haken
          name="trotzFrist"
          label="Trotz Frist kostenlos"
          hinweis="Die Frist ist vorbei. Mit Haken geht die Onlinezahlung trotzdem zurück."
        />
      )}
      {kulanz && !darfErstatten && (
        <p className="text-sm text-white/70">
          Die Frist ist vorbei, deshalb geht kein Geld zurück. Eine Ausnahme kann nur ein Super Admin machen.
        </p>
      )}
    </AktionsDialog>
  )
}

export interface TerminWahl {
  id: string
  text: string
  fuerKinder: boolean
  auchKinder: boolean
}

function tarifText(t: Tarif): string {
  if (t.art === 'ABO') return `Abo: ${t.name}${t.frei == null ? '' : `, noch ${t.frei} in diesem Monat`}`
  if (t.art === 'KARTE') return `Karte: ${t.name}, ${t.frei} frei`
  return t.priceCent === 0 ? `${t.name}: kostenlos` : `${t.name}: ${euro(t.priceCent)} vor Ort`
}

/** Mit `key` je Termin und Kind eingehängt, deshalb gibt es hier nie alte Preise. */
function TarifWahl({ sessionId, customerId, kind }: { sessionId: string; customerId: string; kind: string }) {
  const [tarife, setTarife] = useState<Tarif[] | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)

  useEffect(() => {
    const suche = new URLSearchParams({ person: customerId, kind })
    anfrage<Tarif[]>(`${API}/termine/${sessionId}/tarife?${suche}`)
      .then(setTarife)
      .catch((e: Error) => setFehler(e.message))
  }, [customerId, kind, sessionId])

  if (fehler) return <Fehler text={fehler} />
  if (!tarife) return <p className="text-sm text-white/60">Lädt…</p>
  if (tarife.length === 0) return <Fehler text="Für diesen Kurs gibt es weder Karte noch Abo noch einen Einzelpreis." />
  return (
    <Auswahl name="tarif" label="Bezahlung" required>
      {tarife.map((t) => (
        <option key={`${t.art}:${t.id}`} value={`${t.art}:${t.id}`}>
          {tarifText(t)}
        </option>
      ))}
    </Auswahl>
  )
}

function BuchenFelder({
  customerId,
  termine,
  kinder,
}: {
  customerId: string
  termine: TerminWahl[]
  kinder: { id: string; firstName: string }[]
}) {
  const [sessionId, setSessionId] = useState('')
  const [kind, setKind] = useState('')
  const termin = termine.find((t) => t.id === sessionId)
  const fuerKinder = termin?.fuerKinder ?? false
  const mitWahl = (fuerKinder || (termin?.auchKinder ?? false)) && kinder.length > 0
  const wer = mitWahl ? kind : ''

  return (
    <>
      <Auswahl
        name="sessionId"
        label="Termin"
        required
        value={sessionId}
        onChange={(e) => setSessionId(e.currentTarget.value)}
      >
        <option value="" disabled>
          Bitte wählen
        </option>
        {termine.map((t) => (
          <option key={t.id} value={t.id}>
            {t.text}
          </option>
        ))}
      </Auswahl>
      {fuerKinder && kinder.length === 0 && (
        <Fehler text="Dieser Kurs ist für Kinder, und im Konto steht noch kein Kind. Leg es zuerst unter „Daten“ an." />
      )}
      {mitWahl && (
        <Auswahl
          name="participantId"
          label={fuerKinder ? 'Kind' : 'Für wen?'}
          required={fuerKinder}
          value={kind}
          onChange={(e) => setKind(e.currentTarget.value)}
        >
          <option value="" disabled={fuerKinder}>
            {fuerKinder ? 'Bitte wählen' : 'Für die Person selbst'}
          </option>
          {kinder.map((k) => (
            <option key={k.id} value={k.id}>
              {k.firstName}
            </option>
          ))}
        </Auswahl>
      )}
      {sessionId && (!fuerKinder || kind) && (
        <TarifWahl key={`${sessionId}:${wer}`} sessionId={sessionId} customerId={customerId} kind={wer} />
      )}
      <Haken name="ueberbuchen" label="Auch eintragen, wenn der Kurs voll ist" />
    </>
  )
}

export function FuerPersonBuchen(props: {
  customerId: string
  termine: TerminWahl[]
  kinder: { id: string; firstName: string }[]
}) {
  return (
    <AktionsDialog
      knopf="Für die Person buchen"
      titel="Für die Person buchen"
      text="Liegt der Termin in der Zukunft, bekommt die Person eine Bestätigung per Mail."
      absenden="Buchen"
      url={`${API}/kunden/${props.customerId}/buchungen`}
      baue={(f) => {
        const [art, id] = (text(f, 'tarif') ?? '').split(':')
        if (!id) throw new Error('Bitte wähle Termin und Bezahlung.')
        return {
          sessionId: text(f, 'sessionId'),
          participantId: text(f, 'participantId'),
          tarif: { art, id },
          ueberbuchen: haken(f, 'ueberbuchen'),
        }
      }}
      erfolg="Die Buchung steht."
    >
      <BuchenFelder {...props} />
    </AktionsDialog>
  )
}

// ----------------------------------------------------------------- Karten

export interface KartenProdukt {
  id: string
  name: string
  priceCent: number
  units: number | null
  active: boolean
}

/** Entsteht beim Öffnen und bleibt, falls man noch einmal absendet. */
function Schluessel() {
  const [key] = useState(() => crypto.randomUUID())
  return <input type="hidden" name="key" value={key} />
}

function KartenFelder({ produkte }: { produkte: KartenProdukt[] }) {
  const [productId, setProductId] = useState(produkte[0]?.id ?? '')
  const produkt = produkte.find((p) => p.id === productId)
  return (
    <>
      <Schluessel />
      <Auswahl name="productId" label="Karte" value={productId} onChange={(e) => setProductId(e.currentTarget.value)}>
        {produkte.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}, {euro(p.priceCent)}
            {!p.active && ' (nicht im Verkauf)'}
          </option>
        ))}
      </Auswahl>
      <Auswahl name="art" label="Bezahlt" required defaultValue="">
        <option value="" disabled>
          Bitte wählen
        </option>
        <option value="BAR">Bar</option>
        <option value="UEBERWEISUNG">Überwiesen</option>
        <option value="UEBERNAHME">Übernahme aus Eversports, kein Umsatz</option>
      </Auswahl>
      {/* key: Wechselt die Karte, steht wieder deren übliche Zahl im Feld. */}
      <Feld
        key={productId}
        name="units"
        type="number"
        min={1}
        max={100}
        label="Einheiten"
        required
        defaultValue={produkt?.units ?? ''}
        hinweis="Bei einer Übernahme nur die Einheiten, die noch übrig sind."
      />
      <Feld
        name="gueltigBis"
        type="date"
        label="Gültig bis"
        hinweis="Leer heißt: so lange, wie es beim Produkt steht."
      />
    </>
  )
}

export function KarteAusstellen({ customerId, produkte }: { customerId: string; produkte: KartenProdukt[] }) {
  return (
    <AktionsDialog
      knopf="Karte ausstellen"
      titel="Karte ausstellen"
      text="Bar oder überwiesen zählt mit dem vollen Preis der Karte zum Umsatz. Bitte erst speichern, wenn das Geld da ist."
      absenden="Ausstellen"
      url={`${API}/kunden/${customerId}/karten`}
      baue={(f) => ({
        productId: text(f, 'productId'),
        art: text(f, 'art'),
        units: zahl(f, 'units'),
        gueltigBis: text(f, 'gueltigBis'),
        key: text(f, 'key'),
      })}
      erfolg="Die Karte ist ausgestellt."
    >
      <KartenFelder produkte={produkte} />
    </AktionsDialog>
  )
}

function KorrekturFelder() {
  return (
    <>
      <Schluessel />
      <Feld
        name="units"
        type="number"
        min={-100}
        max={100}
        label="Einheiten"
        required
        hinweis="2 schreibt zwei Einheiten gut, -1 zieht eine ab."
      />
      <Textfeld
        name="reason"
        label="Grund"
        required
        minLength={3}
        maxLength={300}
        hinweis="Bleibt dauerhaft bei der Karte stehen. Bitte keine Namen."
      />
    </>
  )
}

export function GuthabenKorrigieren({ passId }: { passId: string }) {
  return (
    <AktionsDialog<Stand>
      knopf="Guthaben korrigieren"
      titel="Guthaben korrigieren"
      absenden="Korrigieren"
      url={`${API}/karten/${passId}/korrektur`}
      baue={(f) => ({ units: zahl(f, 'units'), reason: text(f, 'reason'), key: text(f, 'key') })}
      erfolg={(s) => `Neuer Stand: ${s.guthaben} übrig, ${s.zurueckgelegt} zurückgelegt, ${s.frei} frei.`}
    >
      <KorrekturFelder />
    </AktionsDialog>
  )
}

// -------------------------------------------------------- Abos und Geld

const ABO_AKTION = {
  kuendigen: {
    knopf: 'Kündigen',
    titel: 'Abo kündigen?',
    text: 'Das Abo endet mit dem bezahlten Monat, frühestens am Ende der Mindestlaufzeit. Termine danach werden storniert.',
    absenden: 'Abo kündigen',
  },
  pausieren: {
    knopf: 'Pausieren',
    titel: 'Abo pausieren?',
    text: 'Solange die Pause läuft, wird nichts abgebucht, und mit dem Abo lässt sich nichts buchen.',
    absenden: 'Abo pausieren',
  },
  fortsetzen: {
    knopf: 'Fortsetzen',
    titel: 'Abo fortsetzen?',
    text: 'Ab dem nächsten Termin wird wieder abgebucht.',
    absenden: 'Abo fortsetzen',
  },
} as const

export function AboAktion({ id, aktion }: { id: string; aktion: keyof typeof ABO_AKTION }) {
  return (
    <AktionsDialog<{ endet: string | null }>
      {...ABO_AKTION[aktion]}
      gefaehrlich={aktion === 'kuendigen'}
      url={`${API}/abos/${id}`}
      baue={() => ({ aktion })}
      erfolg={({ endet }) => (endet ? `Gekündigt zum ${datumText(new Date(endet))}.` : 'Gespeichert.')}
    />
  )
}

export function Erstatten({
  id,
  name,
  offenCent,
  bisherCent,
  online,
  freieEinheiten,
}: {
  id: string
  name: string
  offenCent: number
  bisherCent: number
  online: boolean
  freieEinheiten: number
}) {
  return (
    <AktionsDialog
      knopf="Erstatten"
      variante="ghost"
      titel="Geld zurückgeben"
      text={`${name}. ${
        online
          ? 'Das Geld geht über Stripe auf dem gleichen Weg zurück.'
          : 'Hier wird die Rückgabe nur vermerkt. Das Geld gibst du selbst bar oder per Überweisung zurück.'
      } Die Person bekommt eine Mail.`}
      absenden="Erstatten"
      gefaehrlich
      url={`${API}/zahlungen/${id}/erstattung`}
      baue={(f) => ({ betragCent: cent(f, 'betrag'), einheiten: zahl(f, 'einheiten') ?? 0, bisherCent })}
      erfolg={online ? 'Die Erstattung ist bei Stripe eingereicht.' : 'Die Erstattung ist vermerkt.'}
    >
      <Feld
        name="betrag"
        label="Betrag in Euro"
        inputMode="decimal"
        required
        defaultValue={alsEuro(offenCent)}
        hinweis={`Höchstens ${euro(offenCent)}.`}
      />
      {freieEinheiten > 0 && (
        <Feld
          name="einheiten"
          type="number"
          min={0}
          max={freieEinheiten}
          label="Einheiten, die dafür verfallen"
          defaultValue={freieEinheiten}
          hinweis={`Frei sind ${freieEinheiten}.`}
        />
      )}
    </AktionsDialog>
  )
}
