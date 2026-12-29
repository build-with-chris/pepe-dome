'use client'

/** Was Trainer:innen mit einem ganzen Termin tun: anschreiben, ändern, absagen. */

import { useState } from 'react'
import { text } from '@/components/admin/buchung/eingabe'
import { AktionsDialog, Haken, Textfeld } from '@/components/admin/buchung/formular'
import { TerminAbsagen, TerminAendern } from '@/components/admin/buchung/TerminDialoge'
import type { TerminDetail } from '@/lib/buchung/trainerbereich'
import { berlinTag, berlinUhrzeit, terminText } from '@/lib/buchung/zeit'

/** Entsteht beim Öffnen des Dialogs und bleibt bei einem zweiten Versuch gleich. */
function NachrichtId() {
  const [id] = useState(() => crypto.randomUUID())
  return <input type="hidden" name="nachrichtId" value={id} />
}

function Nachricht({ termin }: { termin: TerminDetail }) {
  const erreichbar = termin.teilnehmer.filter((t) => t.perMail)
  const ohne = termin.teilnehmer.filter((t) => !t.perMail)
  return (
    <AktionsDialog<{ empfaenger: number }>
      knopf="Nachricht schreiben"
      variante="primary"
      titel="Nachricht an Teilnehmende"
      text="Die Nachricht geht als Mail raus, bei Kindern an das Elternteil. Antworten landen beim Team."
      absenden="Nachricht senden"
      url={`/api/trainer/termine/${termin.id}/nachricht`}
      baue={(f) => {
        const buchungen = f.getAll('buchungen').map(String)
        if (buchungen.length === 0) throw new Error('Bitte wähle mindestens eine Person aus.')
        return { nachrichtId: text(f, 'nachrichtId'), text: text(f, 'text'), buchungen }
      }}
      erfolg={({ empfaenger }) =>
        empfaenger === 1 ? 'Die Nachricht geht an 1 Person raus.' : `Die Nachricht geht an ${empfaenger} Personen raus.`
      }
    >
      <NachrichtId />
      <Textfeld name="text" label="Nachricht" required maxLength={2000} rows={6} />
      <fieldset>
        <legend className="text-sm font-medium text-white/80">Wer bekommt sie?</legend>
        {erreichbar.map((t) => (
          <Haken
            key={t.id}
            name="buchungen"
            value={t.id}
            defaultChecked
            label={t.name}
            hinweis={t.kind?.eltern ? `an ${t.kind.eltern}` : undefined}
          />
        ))}
      </fieldset>
      {ohne.length > 0 && (
        <p className="text-sm text-white/70">Ohne Mailadresse bei uns: {ohne.map((t) => t.name).join(', ')}</p>
      )}
    </AktionsDialog>
  )
}

export default function TerminAktionen({ termin }: { termin: TerminDetail }) {
  const schreiben = termin.schreibbar && termin.teilnehmer.some((t) => t.perMail)
  if (!schreiben && !termin.aenderbar) return null
  const beginn = new Date(termin.beginn)
  return (
    <div className="mt-5 flex flex-wrap gap-3">
      {schreiben && <Nachricht termin={termin} />}
      {termin.aenderbar && (
        <>
          <TerminAendern
            id={termin.id}
            vomTrainer
            trainer={termin.trainerWahl}
            werte={{
              tag: berlinTag(beginn),
              von: berlinUhrzeit(beginn),
              bis: berlinUhrzeit(new Date(termin.ende)),
              capacity: termin.plaetze,
              trainerId: termin.trainerId,
              note: termin.hinweis,
            }}
          />
          <TerminAbsagen
            id={termin.id}
            vomTrainer
            name={`${termin.kurs}, ${terminText(beginn)}`}
            belegt={termin.angemeldet + termin.gehalten}
          />
        </>
      )}
    </div>
  )
}
