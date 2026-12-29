'use client'

import type { Abgleich } from '@/lib/buchung/termine'
import { BEREICH } from './anzeige'
import { haken, text, zahl } from './eingabe'
import { AktionsDialog, Auswahl, Feld, Haken, Textfeld } from './formular'

export interface TrainerWahl {
  id: string
  name: string
  active: boolean
}

function TrainerFeld({
  trainer,
  wert,
  label,
  pflicht,
}: {
  trainer: TrainerWahl[]
  wert: string | null
  label: string
  pflicht?: boolean
}) {
  return (
    <Auswahl name="trainerId" label={label} defaultValue={wert ?? ''}>
      {!(pflicht && wert) && <option value="">Niemand eingetragen</option>}
      {trainer
        .filter((t) => t.active || t.id === wert)
        .map((t) => (
          <option key={t.id} value={t.id}>
            {t.active ? t.name : `${t.name} (nicht aktiv)`}
          </option>
        ))}
    </Auswahl>
  )
}

export interface TerminWerte {
  tag: string
  von: string
  bis: string
  capacity: number
  trainerId: string | null
  note: string | null
}

const baueTermin = (f: FormData) => ({
  tag: text(f, 'tag'),
  von: text(f, 'von'),
  bis: text(f, 'bis'),
  capacity: zahl(f, 'capacity'),
  trainerId: text(f, 'trainerId'),
  note: text(f, 'note'),
})

function TerminFelder({
  werte,
  trainer,
  vomTrainer,
}: {
  werte: Partial<TerminWerte>
  trainer: TrainerWahl[]
  vomTrainer?: boolean
}) {
  return (
    <>
      <Feld name="tag" type="date" label="Tag" required defaultValue={werte.tag} />
      <div className="grid grid-cols-2 gap-3">
        <Feld name="von" type="time" label="Beginn" required defaultValue={werte.von} />
        <Feld name="bis" type="time" label="Ende" required defaultValue={werte.bis} />
      </div>
      {!vomTrainer && (
        <Feld name="capacity" type="number" min={1} max={500} label="Plätze" required defaultValue={werte.capacity} />
      )}
      <TrainerFeld
        trainer={trainer}
        wert={werte.trainerId ?? null}
        label={vomTrainer ? 'Wer leitet den Kurs?' : 'Trainer:in'}
        pflicht={vomTrainer}
      />
      <Textfeld
        name="note"
        label="Hinweis im Kursplan"
        maxLength={300}
        defaultValue={werte.note ?? ''}
        hinweis="Den Hinweis sehen alle auf der Website."
      />
    </>
  )
}

/** `vomTrainer`: aus dem Trainerbereich, ohne Plätze und mit eigener Route. */
export function TerminAendern({
  id,
  werte,
  trainer,
  vomTrainer,
}: {
  id: string
  werte: TerminWerte
  trainer: TrainerWahl[]
  vomTrainer?: boolean
}) {
  return (
    <AktionsDialog<{ abgegeben: boolean } | null>
      knopf="Ändern"
      titel="Termin ändern"
      text="Es ändert sich nur dieser eine Termin. Bei neuer Zeit oder Vertretung bekommen alle, die gebucht haben, eine Mail."
      absenden="Speichern"
      url={vomTrainer ? `/api/trainer/termine/${id}` : `/api/admin/buchung/termine/${id}`}
      method="PATCH"
      baue={baueTermin}
      erfolg={(a) =>
        a?.abgegeben
          ? 'Gespeichert. Den Kurs leitet jetzt jemand anderes, deshalb steht er nicht mehr in deiner Liste.'
          : 'Der Termin ist gespeichert.'
      }
    >
      <TerminFelder werte={werte} trainer={trainer} vomTrainer={vomTrainer} />
    </AktionsDialog>
  )
}

export function TerminAbsagen({
  id,
  name,
  belegt,
  vomTrainer,
}: {
  id: string
  name: string
  belegt: number
  vomTrainer?: boolean
}) {
  return (
    <AktionsDialog<{ geloest: number }>
      knopf="Absagen"
      variante="ghost"
      titel="Termin wirklich absagen?"
      text={`${name}. Belegte Plätze: ${belegt}. Alle Buchungen werden gelöst, und alle Betroffenen bekommen eine Mail. Karteneinheiten werden wieder frei. Wer online bezahlt hat, bekommt eine Gutschrift und auf Wunsch das Geld zurück. Das lässt sich nicht rückgängig machen.`}
      absenden="Termin absagen"
      gefaehrlich
      url={vomTrainer ? `/api/trainer/termine/${id}/absage` : `/api/admin/buchung/termine/${id}/absage`}
      baue={(f) => ({ hinweis: text(f, 'hinweis') })}
      erfolg={({ geloest }) => `Der Termin ist abgesagt. Gelöste Buchungen: ${geloest}.`}
    >
      <Textfeld
        name="hinweis"
        label="Hinweis (freiwillig)"
        maxLength={300}
        hinweis="Steht in der Mail und im Kursplan, zum Beispiel der Grund."
      />
    </AktionsDialog>
  )
}

export function SonderterminAnlegen({ kurse, trainer }: { kurse: { id: string; title: string }[]; trainer: TrainerWahl[] }) {
  return (
    <AktionsDialog
      knopf="Sondertermin anlegen"
      variante="primary"
      titel="Sondertermin anlegen"
      text="Ein einzelner Termin außerhalb der Wochenzeiten. Er steht sofort im Kursplan."
      absenden="Anlegen"
      url="/api/admin/buchung/termine"
      baue={(f) => ({ ...baueTermin(f), courseId: text(f, 'courseId') })}
      erfolg="Der Sondertermin steht im Kursplan."
    >
      <Auswahl name="courseId" label="Kurs" required defaultValue="">
        <option value="" disabled>
          Bitte wählen
        </option>
        {kurse.map((k) => (
          <option key={k.id} value={k.id}>
            {k.title}
          </option>
        ))}
      </Auswahl>
      <TerminFelder werte={{}} trainer={trainer} />
    </AktionsDialog>
  )
}

export interface AngebotWerte {
  bookable: boolean
  area: keyof typeof BEREICH | null
  capacity: number | null
  forChildren: boolean
  urbanSports: boolean
  wellpass: boolean
  trainerId: string | null
}

export function AngebotAendern({
  id,
  titel,
  werte,
  trainer,
}: {
  id: string
  titel: string
  werte: AngebotWerte
  trainer: TrainerWahl[]
}) {
  return (
    <AktionsDialog<Abgleich>
      knopf="Einstellen"
      titel={titel}
      text="Gilt für alle kommenden Termine aus den Wochenzeiten. Einzeln geänderte Termine bleiben, wie sie sind."
      absenden="Speichern"
      url={`/api/admin/buchung/angebote/${id}`}
      method="PATCH"
      baue={(f) => ({
        bookable: haken(f, 'bookable'),
        area: text(f, 'area'),
        capacity: zahl(f, 'capacity'),
        forChildren: haken(f, 'forChildren'),
        urbanSports: haken(f, 'urbanSports'),
        wellpass: haken(f, 'wellpass'),
        trainerId: text(f, 'trainerId'),
      })}
      erfolg={(a) => `Gespeichert. Termine neu: ${a.angelegt}, geändert: ${a.geaendert}, entfernt: ${a.entfernt}.`}
    >
      <Haken
        name="bookable"
        label="Auf der Website buchbar"
        hinweis="Ohne Haken entstehen keine Termine. Termine mit Buchungen bleiben stehen, bis du sie absagst."
        defaultChecked={werte.bookable}
      />
      <Auswahl
        name="area"
        label="Bereich"
        required
        defaultValue={werte.area ?? ''}
        hinweis="Entscheidet, welche Karten und Abos hier gelten."
      >
        <option value="" disabled>
          Bitte wählen
        </option>
        {Object.entries(BEREICH).map(([wert, name]) => (
          <option key={wert} value={wert}>
            {name}
          </option>
        ))}
      </Auswahl>
      <Feld name="capacity" type="number" min={1} max={500} label="Plätze" required defaultValue={werte.capacity ?? ''} />
      <TrainerFeld trainer={trainer} wert={werte.trainerId} label="Trainer:in" />
      <Haken name="forChildren" label="Gebucht wird für ein Kind" defaultChecked={werte.forChildren} />
      <Haken name="urbanSports" label="Urban Sports Club nimmt teil" defaultChecked={werte.urbanSports} />
      <Haken name="wellpass" label="Wellpass nimmt teil" defaultChecked={werte.wellpass} />
    </AktionsDialog>
  )
}

export function TrainerBearbeiten({ trainer }: { trainer?: { id: string; name: string; email: string; active: boolean } }) {
  return (
    <AktionsDialog
      knopf={trainer ? 'Ändern' : 'Trainer:in anlegen'}
      titel={trainer ? trainer.name : 'Trainer:in anlegen'}
      absenden="Speichern"
      url={trainer ? `/api/admin/buchung/trainer/${trainer.id}` : '/api/admin/buchung/trainer'}
      method={trainer ? 'PATCH' : 'POST'}
      baue={(f) => ({
        name: text(f, 'name'),
        email: text(f, 'email'),
        active: trainer ? haken(f, 'active') : true,
      })}
      erfolg="Gespeichert."
    >
      <Feld name="name" label="Name" required maxLength={100} defaultValue={trainer?.name} hinweis="Steht im Kursplan." />
      <Feld
        name="email"
        type="email"
        label="Mailadresse"
        required
        maxLength={200}
        defaultValue={trainer?.email}
        hinweis="Mit dieser Adresse meldet sich die Person an."
      />
      {trainer && (
        <Haken
          name="active"
          label="Aktiv"
          hinweis="Ohne Haken gibt es keine Mails mehr, und niemand kann die Person neu eintragen."
          defaultChecked={trainer.active}
        />
      )}
    </AktionsDialog>
  )
}
