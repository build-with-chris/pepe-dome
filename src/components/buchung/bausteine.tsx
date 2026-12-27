'use client'

/** Kleine Bausteine, die alle Seiten der Buchung teilen. */

import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react'
import Link from 'next/link'
import { localizedHref, type Locale } from '@/i18n/config'

export const KNOPF =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--pepe-gold)] px-6 py-2.5 text-center font-semibold text-white transition-colors hover:bg-[var(--pepe-gold-active)] disabled:opacity-60'
export const KNOPF_ZWEIT =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--pepe-line-light)] px-5 py-2 text-center font-medium text-[var(--pepe-white)] transition-colors hover:bg-white/5 disabled:opacity-60'
export const KNOPF_TEXT =
  'inline-flex min-h-11 items-center text-left text-[var(--pepe-accent-text)] underline disabled:opacity-60'
export const LINK = 'text-[var(--pepe-accent-text)] underline'
export const EINGABE =
  'min-h-11 w-full rounded-lg border border-[var(--pepe-line-light)] bg-[var(--pepe-surface)] px-4 py-3 text-base text-[var(--pepe-white)] focus:border-[var(--pepe-accent-text)]'
export const BESCHRIFTUNG = 'mb-2 block text-sm font-medium text-[var(--pepe-t80)]'
export const KASTEN = 'rounded-xl border border-[var(--pepe-line)] bg-[var(--pepe-ink)] p-5'
export const WAHL =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-[var(--pepe-line-light)] px-4 py-3 text-[var(--pepe-white)] has-[:checked]:border-[var(--pepe-accent-text)] has-[:checked]:bg-[var(--pepe-gold)]/10'
export const HAKEN = 'h-5 w-5 shrink-0 accent-[var(--pepe-gold)]'

export function Feld({ label, hinweis, ...rest }: { label: string; hinweis?: string } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={BESCHRIFTUNG}>
        {label}
      </label>
      <input id={id} aria-describedby={hinweis ? `${id}-h` : undefined} className={EINGABE} {...rest} />
      {hinweis && (
        <p id={`${id}-h`} className="mt-1 text-sm text-[var(--pepe-t64)]">
          {hinweis}
        </p>
      )}
    </div>
  )
}

export function Fehler({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <p
      role="alert"
      className="rounded-lg border border-[var(--pepe-error)]/40 bg-[var(--pepe-error-bg)] p-3 text-sm text-[var(--pepe-white)]"
    >
      {text}
    </p>
  )
}

/** Bestätigung an der Stelle des Formulars. Holt den Fokus, weil der Knopf weg ist. */
export function Erfolg({ titel, children }: { titel: string; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <div
      ref={ref}
      role="status"
      tabIndex={-1}
      className="grid gap-2 rounded-xl border border-[var(--pepe-success)]/40 bg-[var(--pepe-success-bg)] p-4 text-[var(--pepe-t80)] outline-none"
    >
      <p className="text-lg font-bold text-[var(--pepe-white)]">{titel}</p>
      {children}
    </div>
  )
}

export function AgbHaken({ lang, wert, onWert }: { lang: Locale; wert: boolean; onWert: (w: boolean) => void }) {
  const link = (pfad: string, text: string) => (
    <Link href={localizedHref(lang, pfad)} target="_blank" className={LINK}>
      {text}
    </Link>
  )
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-[var(--pepe-t80)]">
      <input type="checkbox" required checked={wert} onChange={(e) => onWert(e.target.checked)} className={HAKEN} />
      {lang === 'en' ? (
        <span>
          I have read the {link('/agb', 'terms and conditions')} and agree to them. I have taken note of the{' '}
          {link('/datenschutz', 'privacy policy')}.
        </span>
      ) : (
        <span>
          Ich habe die {link('/agb', 'AGB')} gelesen und stimme ihnen zu. Die{' '}
          {link('/datenschutz', 'Datenschutzerklärung')} habe ich zur Kenntnis genommen.
        </span>
      )}
    </label>
  )
}

/** Pflicht bei Karten und Abos: Ohne dieses Verlangen dürften wir 14 Tage lang nicht beginnen. */
export function SofortHaken({ lang, wert, onWert }: { lang: Locale; wert: boolean; onWert: (w: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-[var(--pepe-t80)]">
      <input type="checkbox" required checked={wert} onChange={(e) => onWert(e.target.checked)} className={HAKEN} />
      <span>
        {lang === 'en'
          ? 'I want to use this right away, before the 14-day withdrawal period ends. If I withdraw, I pay for what I have used until then. I know that my right of withdrawal ends once the contract has been fully performed.'
          : 'Ich möchte sofort loslegen, also schon vor Ablauf der 14-tägigen Widerrufsfrist. Widerrufe ich, bezahle ich, was ich bis dahin genutzt habe. Mir ist bekannt, dass mein Widerrufsrecht erlischt, wenn der Vertrag vollständig erfüllt ist.'}
      </span>
    </label>
  )
}
