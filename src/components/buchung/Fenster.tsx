'use client'

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import type { Locale } from '@/i18n/config'
import { Erfolg, Fehler, KNOPF, KNOPF_ZWEIT } from './bausteine'
import { useSenden } from './useSenden'

/** Schließt über das native Ereignis, damit der Fokus zurück auf den Auslöser springt. */
export const schliesse = (e: MouseEvent<HTMLElement>) => e.currentTarget.closest('dialog')?.close()

/** Modales Fenster. Es ist offen, solange die Komponente eingehängt ist. */
export function Fenster({
  lang,
  titel,
  onClose,
  children,
}: {
  lang: Locale
  titel: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      // Feste Breite: tokens.css setzt die Tailwind-Stufen (max-w-lg usw.) viel größer.
      className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-[34rem] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--pepe-line-light)] bg-[var(--pepe-ink)] p-5 text-[var(--pepe-t80)] shadow-2xl backdrop:bg-black/75 sm:p-7"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 id={id} className="min-w-0 pt-1.5 text-2xl font-bold break-words text-[var(--pepe-white)]">
          {titel}
        </h2>
        <button
          type="button"
          onClick={schliesse}
          aria-label={lang === 'en' ? 'Close window' : 'Fenster schließen'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--pepe-surface)] text-2xl leading-none text-[var(--pepe-white)] hover:bg-[var(--pepe-line)]"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** Sicherheitsabfrage. `aktion` liefert den Satz, der nach dem Erfolg dasteht. */
export function Rueckfrage({
  lang,
  titel,
  knopf,
  aktion,
  onClose,
  children,
}: {
  lang: Locale
  titel: string
  knopf: string
  aktion: () => Promise<string>
  onClose: () => void
  children: ReactNode
}) {
  const { sendet, fehler, sende } = useSenden()
  const [fertig, setFertig] = useState<string | null>(null)
  const en = lang === 'en'
  return (
    <Fenster lang={lang} titel={titel} onClose={onClose}>
      {fertig ? (
        <div className="grid gap-5">
          <Erfolg titel={fertig} />
          <button type="button" onClick={schliesse} className={KNOPF_ZWEIT}>
            {en ? 'Close' : 'Schließen'}
          </button>
        </div>
      ) : (
        <div className="grid gap-5">
          {children}
          <Fehler text={fehler} />
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={sendet}
              onClick={() => sende(async () => setFertig(await aktion()))}
              className={KNOPF}
            >
              {sendet ? (en ? 'One moment…' : 'Einen Moment…') : knopf}
            </button>
            <button type="button" onClick={schliesse} className={KNOPF_ZWEIT}>
              {en ? 'Go back' : 'Zurück'}
            </button>
          </div>
        </div>
      )}
    </Fenster>
  )
}
