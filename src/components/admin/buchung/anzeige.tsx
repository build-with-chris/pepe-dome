/** Kleine Bausteine und Beschriftungen für die Seiten der Buchungsverwaltung. */

import type { ReactNode } from 'react'
import { terminText } from '@/lib/buchung/zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { cn } from '@/lib/utils'

export const BEREICH = { KINDER: 'Kinder', AKROBATIK: 'Akrobatik', CAPOEIRA: 'Capoeira', WORKSHOP: 'Workshops' } as const

export const PRODUKTART = {
  SCHNUPPER: 'Schnupperstunde',
  EINZEL: 'Einzelstunde',
  KARTE: 'Karte',
  ABO: 'Abo',
} as const

export const BUCHUNGSSTATUS = {
  RESERVIERT: 'Zahlung läuft',
  BESTAETIGT: 'Gebucht',
  STORNIERT: 'Storniert',
  ABGELAUFEN: 'Abgelaufen',
} as const

export const TARIF = {
  VOR_ORT: 'Vor Ort',
  ONLINE: 'Online',
  KARTE: 'Karte',
  ABO: 'Abo',
  KOSTENLOS: 'Kostenlos',
  PARTNER: 'Partner',
} as const

export const ANWESENHEIT = {
  OFFEN: 'Anwesenheit offen',
  ANWESEND: 'Anwesend',
  NICHT_ERSCHIENEN: 'Nicht erschienen',
} as const

export const ZAHLUNG = {
  OFFEN: 'offen',
  BEZAHLT: 'bezahlt',
  ERSTATTET: 'erstattet',
  NICHT_NOETIG: '',
} as const

export const KAUFSTATUS = {
  OFFEN: 'Offen',
  BEZAHLT: 'Bezahlt',
  ABGEBROCHEN: 'Abgebrochen',
  FEHLGESCHLAGEN: 'Fehlgeschlagen',
  TEILERSTATTET: 'Teilweise erstattet',
  ERSTATTET: 'Erstattet',
} as const

export const ZAHLART = { STRIPE: 'Online', BAR: 'Bar', UEBERWEISUNG: 'Überweisung' } as const

export const ABOSTATUS = {
  ZAHLUNG_AUSSTEHEND: 'Wartet auf die erste Zahlung',
  AKTIV: 'Aktiv',
  ZAHLUNG_FEHLGESCHLAGEN: 'Zahlung fehlgeschlagen',
  PAUSIERT: 'Pausiert',
  BEENDET: 'Beendet',
} as const

export const JOURNAL = {
  KAUF: 'Ausgestellt',
  RESERVIERUNG: 'Zurückgelegt',
  FREIGABE: 'Freigegeben',
  ENTWERTUNG: 'Entwertet',
  RUECKNAHME: 'Entwertung zurückgenommen',
  KORREKTUR: 'Korrektur',
  ERSTATTUNG: 'Erstattet',
  ABLAUF: 'Verfallen',
} as const

/** Wer etwas getan hat. Namen stehen bewusst nicht in der Datenbank. */
export function wer(actor: string): string {
  if (actor.startsWith('team:')) return `Team (${actor.slice(-6)})`
  if (actor.startsWith('kunde:')) return 'Kund:in'
  return actor === 'system' ? 'Automatisch' : actor
}

const DETAIL: Record<string, string> = {
  aktiv: 'aktiv',
  betragCent: 'Betrag',
  bis: 'bis',
  buchungen: 'Buchungen',
  einheiten: 'Einheiten',
  erstatten: 'mit Erstattung',
  felder: 'Felder',
  grund: 'Grund',
  nach: 'nach',
  preisCent: 'Preis',
  quelle: 'Herkunft',
  tarif: 'Bezahlung',
  ueberbucht: 'über die Plätze hinaus',
  von: 'von',
  vorherCent: 'vorher',
  zeilen: 'Zeilen',
}

const WERT: Record<string, string> = {
  ...TARIF,
  ...ANWESENHEIT,
  URBAN_SPORTS: 'Urban Sports',
  WELLPASS: 'Wellpass',
  TEAM: 'Team',
  AUSSTEHEND: 'noch nicht geprüft',
  BILDSCHIRM_GESEHEN: 'Bildschirm gesehen',
}

function wertText(schluessel: string, wert: unknown): string {
  if (typeof wert === 'boolean') return wert ? 'ja' : 'nein'
  if (typeof wert === 'number') return schluessel.endsWith('Cent') ? euro(wert) : String(wert)
  if (typeof wert === 'string') return /^\d{4}-.*T.*Z$/.test(wert) ? terminText(new Date(wert)) : (WERT[wert] ?? wert)
  return Array.isArray(wert) ? wert.join(', ') : JSON.stringify(wert)
}

/** Einzelheiten eines Protokolleintrags in Worten. Unbekanntes bleibt stehen, wie es ist. */
export function detailText(details: unknown): string {
  if (typeof details !== 'object' || details === null) return ''
  return Object.entries(details)
    .filter(([, wert]) => wert !== null)
    .map(([schluessel, wert]) => `${DETAIL[schluessel] ?? schluessel}: ${wertText(schluessel, wert)}`)
    .join(' · ')
}

export function Abschnitt({
  titel,
  text,
  aktion,
  children,
}: {
  titel: string
  text?: string
  aktion?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">{titel}</h2>
          {text && <p className="mt-1 max-w-3xl text-sm leading-relaxed text-white/60">{text}</p>}
        </div>
        {aktion}
      </div>
      {children}
    </section>
  )
}

export function Kasten({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-xl border border-white/[0.08] bg-white/[0.02] p-4', className)}>{children}</div>
}

export function Leer({ children }: { children: ReactNode }) {
  return <Kasten className="text-sm text-white/60">{children}</Kasten>
}

/** Die Farbe kommt nur dazu, der Status steht immer als Text da. */
export function Marke({ art = 'neutral', children }: { art?: 'gut' | 'achtung' | 'neutral'; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium',
        art === 'gut' && 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
        art === 'achtung' && 'border-amber-400/30 bg-amber-400/10 text-amber-200',
        art === 'neutral' && 'border-white/15 bg-white/[0.04] text-white/70'
      )}
    >
      {children}
    </span>
  )
}

export const verweis =
  'inline-flex min-h-11 items-center text-sm text-[#5ab0f5] underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-[#016dca]'
