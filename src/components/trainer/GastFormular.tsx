'use client'

import { useRef, useState, type FormEvent } from 'react'
import { AnfrageFehler } from '@/lib/buchung/anfrage'

type Herkunft = 'URBAN_SPORTS' | 'WELLPASS' | 'TEAM'
export interface Gast {
  name: string
  herkunft: Herkunft
  partnerRef: string | null
  ueberbuchen: boolean
}

const FELD =
  'mt-1 block min-h-12 w-full rounded-lg border border-white/30 bg-[#111113] px-3 text-base text-white disabled:opacity-60'
const KNOPF = 'min-h-12 rounded-lg px-4 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-50'

export default function GastFormular({
  angemeldet,
  plaetze,
  darfUeberbuchen,
  eintragen,
}: {
  angemeldet: number
  plaetze: number
  darfUeberbuchen: boolean
  eintragen: (gast: Gast) => Promise<unknown>
}) {
  const [name, setName] = useState('')
  const [herkunft, setHerkunft] = useState<Herkunft>('URBAN_SPORTS')
  const [partnerRef, setPartnerRef] = useState('')
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [erfolg, setErfolg] = useState<string | null>(null)
  const rueckfrage = useRef<HTMLDialogElement>(null)

  async function sende(ueberbuchen: boolean) {
    rueckfrage.current?.close()
    setLaeuft(true)
    setFehler(null)
    setErfolg(null)
    try {
      await eintragen({
        name: name.trim(),
        herkunft,
        partnerRef: herkunft === 'TEAM' ? null : partnerRef.trim() || null,
        ueberbuchen,
      })
      setErfolg(`${name.trim()} steht jetzt auf der Liste.`)
      setName('')
      setPartnerRef('')
    } catch (e) {
      const code = e instanceof AnfrageFehler ? e.code : null
      if (code === 'AUSGEBUCHT' && darfUeberbuchen) {
        rueckfrage.current?.showModal()
      } else if (code === 'AUSGEBUCHT') {
        setFehler('Der Kurs ist voll. Mehr Gäste kann nur das Team mit Bearbeitungsrechten eintragen.')
      } else if (code === 'OFFLINE') {
        // Die Verbindung kann auch erst nach dem Speichern abgebrochen sein.
        // Ein zweiter Versuch würde den Gast dann doppelt eintragen.
        setFehler('Keine Verbindung. Sieh erst in der Liste nach, bevor du es noch einmal versuchst.')
      } else {
        setFehler(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
      }
    } finally {
      setLaeuft(false)
    }
  }

  function absenden(e: FormEvent) {
    e.preventDefault()
    if (!laeuft) void sende(false)
  }

  return (
    <section className="mt-8 rounded-xl border border-white/[0.12] p-4">
      <h2 className="text-lg font-semibold text-white">Gast nachtragen</h2>
      <form onSubmit={absenden} className="mt-3 space-y-4">
        <label className="block text-base text-white/80">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            pattern=".*\S.*"
            maxLength={100}
            autoComplete="off"
            disabled={laeuft}
            className={FELD}
          />
        </label>
        <label className="block text-base text-white/80">
          Herkunft
          <select
            value={herkunft}
            onChange={(e) => setHerkunft(e.target.value as Herkunft)}
            disabled={laeuft}
            className={FELD}
          >
            <option value="URBAN_SPORTS">Urban Sports</option>
            <option value="WELLPASS">Wellpass</option>
            <option value="TEAM">vom Team</option>
          </select>
        </label>
        {herkunft === 'TEAM' ? (
          <p className="text-sm text-white/70">Der Gast wird kostenlos eingetragen.</p>
        ) : (
          <label className="block text-base text-white/80">
            Buchungsnummer (freiwillig)
            <input
              value={partnerRef}
              onChange={(e) => setPartnerRef(e.target.value)}
              maxLength={100}
              autoComplete="off"
              disabled={laeuft}
              className={FELD}
            />
          </label>
        )}
        <button type="submit" disabled={laeuft} className={`${KNOPF} w-full bg-[#016dca] text-white hover:bg-[#015ab0]`}>
          {laeuft ? 'Wird eingetragen' : 'Gast eintragen'}
        </button>
      </form>
      <p role="status" className="mt-3 text-base text-emerald-200">
        {erfolg}
      </p>
      {fehler && (
        <p role="alert" className="mt-3 text-base font-medium text-red-300">
          {fehler}
        </p>
      )}

      <dialog
        ref={rueckfrage}
        aria-labelledby="ueberbuchen-titel"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl border border-white/20 bg-[#111113] p-5 text-white backdrop:bg-black/70"
      >
        <h3 id="ueberbuchen-titel" className="text-lg font-semibold text-white">
          Der Kurs ist voll
        </h3>
        <p className="mt-2 text-base text-white/80">
          Es ist kein Platz mehr frei, {angemeldet} von {plaetze} sind angemeldet. Soll {name.trim()} trotzdem auf die
          Liste?
        </p>
        <div className="mt-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => rueckfrage.current?.close()}
            className={`${KNOPF} border border-white/30 hover:bg-white/10`}
          >
            Nicht eintragen
          </button>
          <button type="button" onClick={() => sende(true)} className={`${KNOPF} bg-amber-300 text-black hover:bg-amber-200`}>
            Trotzdem eintragen
          </button>
        </div>
      </dialog>
    </section>
  )
}
