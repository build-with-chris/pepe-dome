'use client'

import type { Regeln } from '@/lib/buchung/regeln'
import { haken, zahl } from './eingabe'
import { AktionsDialog, AktionsFormular, AktionsKnopf, Feld, Haken } from './formular'

const API = '/api/admin/buchung'

export function ErklaerungErledigen({ id }: { id: string }) {
  return (
    <AktionsDialog
      knopf="Erledigt"
      titel="Als erledigt vermerken?"
      text="Damit verschwindet der Eintrag nur aus dieser Liste. Kündigen, stornieren oder erstatten musst du vorher bei der Person selbst."
      absenden="Erledigt vermerken"
      url={`${API}/erklaerungen/${id}`}
      erfolg="Als erledigt vermerkt."
    />
  )
}

export function MailErneut({ id }: { id: string }) {
  return (
    <AktionsKnopf text="Erneut versuchen" url={`${API}/mails/${id}`} erfolg="Die Mail wird jetzt noch einmal verschickt." />
  )
}

type Zahlregel = { [K in keyof Regeln]: Regeln[K] extends number ? K : never }[keyof Regeln]

// Die Grenzen prüft der Server mit regelnSchema, hier helfen sie nur beim Tippen.
const ZAHLEN: { name: Zahlregel; label: string; min: number; max: number; hinweis: string }[] = [
  {
    name: 'stornoStunden',
    label: 'Kostenlos stornieren bis (Stunden vor Beginn)',
    min: 0,
    max: 168,
    hinweis: 'Danach geht bei Onlinezahlung kein Geld zurück.',
  },
  {
    name: 'buchungsschlussMinuten',
    label: 'Buchungsschluss (Minuten vor Beginn)',
    min: 0,
    max: 2880,
    hinweis: '0 heißt: buchbar bis zum Kursbeginn.',
  },
  {
    name: 'wochenVoraus',
    label: 'Kursplan im Voraus (Wochen)',
    min: 1,
    max: 26,
    hinweis: 'So weit in die Zukunft entstehen Termine aus den Wochenzeiten.',
  },
  {
    name: 'erinnerungStunden',
    label: 'Erinnerung an Teilnehmende (Stunden vor Beginn)',
    min: 0,
    max: 168,
    hinweis: '0 schaltet sie aus.',
  },
  {
    name: 'zweiteErinnerungStunden',
    label: 'Zweite Erinnerung (Stunden vor Beginn)',
    min: 0,
    max: 24,
    hinweis: '0 schaltet sie aus.',
  },
  {
    name: 'trainerErinnerungStunden',
    label: 'Teilnehmerliste an Trainer:innen (Stunden vor Beginn)',
    min: 0,
    max: 168,
    hinweis: '0 schaltet sie aus.',
  },
  {
    name: 'angebotMinuten',
    label: 'Angebot von der Warteliste gilt (Minuten)',
    min: 15,
    max: 1440,
    hinweis: 'So lange bleibt der Platz frei, bevor die nächste Person gefragt wird.',
  },
]

export function RegelnFormular({ regeln }: { regeln: Regeln }) {
  return (
    <AktionsFormular
      absenden="Regeln speichern"
      url={`${API}/regeln`}
      method="PATCH"
      baue={(f) => ({
        ...Object.fromEntries(ZAHLEN.map(({ name }) => [name, zahl(f, name)])),
        vorOrtErlaubt: haken(f, 'vorOrtErlaubt'),
        trainerEinzelmeldungen: haken(f, 'trainerEinzelmeldungen'),
      })}
      erfolg="Die Regeln sind gespeichert."
    >
      <div className="grid gap-4 md:grid-cols-2">
        {ZAHLEN.map(({ name, ...rest }) => (
          <Feld key={name} name={name} type="number" required defaultValue={regeln[name]} {...rest} />
        ))}
      </div>
      <Haken
        name="vorOrtErlaubt"
        label="Buchen und erst im Dome bezahlen"
        hinweis="Ohne Haken geht auf der Website nur Onlinezahlung, Karte oder Abo."
        defaultChecked={regeln.vorOrtErlaubt}
      />
      <Haken
        name="trainerEinzelmeldungen"
        label="Trainer:innen bekommen bei jeder Buchung und Absage eine Mail"
        defaultChecked={regeln.trainerEinzelmeldungen}
      />
    </AktionsFormular>
  )
}
