'use client'

import type { CourseArea, ProductType } from '@prisma/client'
import { BEREICH, PRODUKTART } from './anzeige'
import { alsEuro, cent, haken, text, zahl } from './eingabe'
import { AktionsDialog, Auswahl, Feld, Haken, Textfeld } from './formular'

export interface ProduktWerte {
  id: string
  name: string
  description: string | null
  priceCent: number
  area: CourseArea | null
  units: number | null
  validityMonths: number | null
  bookingsPerMonth: number | null
  minMonths: number
  active: boolean
  sortOrder: number
}

export function ProduktDialog({ type, produkt }: { type: ProductType; produkt?: ProduktWerte }) {
  const art = PRODUKTART[type]
  return (
    <AktionsDialog
      knopf={produkt ? 'Ändern' : `${art} anlegen`}
      titel={produkt ? produkt.name : `${art} anlegen`}
      text="Preisänderungen gelten nur für neue Käufe."
      absenden="Speichern"
      url={produkt ? `/api/admin/buchung/produkte/${produkt.id}` : '/api/admin/buchung/produkte'}
      method={produkt ? 'PATCH' : 'POST'}
      baue={(f) => ({
        type,
        name: text(f, 'name'),
        description: text(f, 'description'),
        priceCent: cent(f, 'preis'),
        area: text(f, 'area'),
        active: haken(f, 'active'),
        sortOrder: zahl(f, 'sortOrder') ?? 0,
        ...(type === 'KARTE' && { units: zahl(f, 'units'), validityMonths: zahl(f, 'validityMonths') }),
        ...(type === 'ABO' && { bookingsPerMonth: zahl(f, 'bookingsPerMonth'), minMonths: zahl(f, 'minMonths') ?? 0 }),
      })}
      erfolg="Gespeichert."
    >
      <Feld name="name" label="Name" required maxLength={100} defaultValue={produkt?.name} />
      <Feld
        name="preis"
        label={type === 'ABO' ? 'Preis im Monat in Euro' : 'Preis in Euro'}
        inputMode="decimal"
        required
        defaultValue={produkt && alsEuro(produkt.priceCent)}
        hinweis={
          type === 'SCHNUPPER' || type === 'EINZEL'
            ? 'Zum Beispiel 12,50. Mit 0 ist es kostenlos, sonst mindestens 0,50.'
            : 'Zum Beispiel 12,50. Mindestens 0,50.'
        }
      />
      <Auswahl
        name="area"
        label="Bereich"
        defaultValue={produkt?.area ?? ''}
        hinweis={
          type === 'ABO'
            ? 'Ein Abo für Kinder braucht den Bereich Kinder. Nur dann wird es für ein Kind abgeschlossen.'
            : undefined
        }
      >
        <option value="">Alle eigenen Kurse</option>
        {Object.entries(BEREICH).map(([wert, name]) => (
          <option key={wert} value={wert}>
            {name}
          </option>
        ))}
      </Auswahl>
      {type === 'KARTE' && (
        <>
          <Feld
            name="units"
            type="number"
            min={1}
            max={100}
            label="Einheiten"
            required
            defaultValue={produkt?.units ?? ''}
          />
          <Feld
            name="validityMonths"
            type="number"
            min={1}
            max={120}
            label="Gültig in Monaten"
            defaultValue={produkt?.validityMonths ?? ''}
            hinweis="Leer heißt: drei Jahre ab Ende des Kaufjahres."
          />
        </>
      )}
      {type === 'ABO' && (
        <>
          <Feld
            name="bookingsPerMonth"
            type="number"
            min={1}
            max={100}
            label="Buchungen im Monat"
            defaultValue={produkt?.bookingsPerMonth ?? ''}
            hinweis="Leer heißt: unbegrenzt."
          />
          <Feld
            name="minMonths"
            type="number"
            min={0}
            max={24}
            label="Mindestlaufzeit in Monaten"
            required
            defaultValue={produkt?.minMonths ?? 0}
            hinweis="0 heißt: monatlich kündbar."
          />
        </>
      )}
      <Textfeld name="description" label="Beschreibung" maxLength={500} defaultValue={produkt?.description ?? ''} />
      <Feld
        name="sortOrder"
        type="number"
        min={0}
        max={999}
        label="Reihenfolge"
        defaultValue={produkt?.sortOrder ?? 0}
        hinweis="Kleine Zahlen stehen vorn."
      />
      <Haken
        name="active"
        label="Im Verkauf"
        hinweis="Ohne Haken kann es niemand mehr kaufen. Verkaufte Karten und laufende Abos gelten weiter."
        defaultChecked={produkt?.active ?? false}
      />
    </AktionsDialog>
  )
}
