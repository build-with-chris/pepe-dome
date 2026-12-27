'use client'

/**
 * Formulare der Buchungsverwaltung, im Dialog oder direkt auf der Seite.
 *
 * Erfolg steht erst da, wenn der Server geantwortet hat. Im Dialog ersetzt die
 * Meldung das Formular, und erst beim Schließen lädt die Seite neu. Sonst
 * verschwände die Meldung zusammen mit der Zeile, zu der sie gehört.
 */

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { anfrage } from '@/lib/buchung/anfrage'
import { cn } from '@/lib/utils'

const feld = cn(
  'min-h-11 w-full rounded-lg border border-white/20 bg-[#111113] px-3 py-2 text-base text-white sm:text-sm',
  'focus-visible:border-[#016dca] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#016dca]'
)

interface Beschriftung {
  label: string
  hinweis?: string
}

function Rahmen({ id, label, hinweis, children }: Beschriftung & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-white/80">
        {label}
      </label>
      {children}
      {hinweis && (
        <p id={`${id}-hinweis`} className="text-xs leading-relaxed text-white/60">
          {hinweis}
        </p>
      )}
    </div>
  )
}

export function Feld({ label, hinweis, ...props }: Beschriftung & React.ComponentProps<'input'>) {
  const id = useId()
  return (
    <Rahmen id={id} label={label} hinweis={hinweis}>
      <input id={id} aria-describedby={hinweis && `${id}-hinweis`} className={feld} {...props} />
    </Rahmen>
  )
}

export function Textfeld({ label, hinweis, ...props }: Beschriftung & React.ComponentProps<'textarea'>) {
  const id = useId()
  return (
    <Rahmen id={id} label={label} hinweis={hinweis}>
      <textarea id={id} rows={3} aria-describedby={hinweis && `${id}-hinweis`} className={feld} {...props} />
    </Rahmen>
  )
}

export function Auswahl({ label, hinweis, ...props }: Beschriftung & React.ComponentProps<'select'>) {
  const id = useId()
  return (
    <Rahmen id={id} label={label} hinweis={hinweis}>
      <select id={id} aria-describedby={hinweis && `${id}-hinweis`} className={feld} {...props} />
    </Rahmen>
  )
}

export function Haken({ label, hinweis, ...props }: Beschriftung & React.ComponentProps<'input'>) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-white/80">
      <input
        type="checkbox"
        className="h-5 w-5 shrink-0 accent-[#016dca] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#016dca]"
        {...props}
      />
      <span>
        {label}
        {hinweis && <span className="block text-xs text-white/60">{hinweis}</span>}
      </span>
    </label>
  )
}

export function Fehler({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
      {text}
    </p>
  )
}

export function Erfolg({ text }: { text: string }) {
  return (
    <p
      role="status"
      className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100"
    >
      {text}
    </p>
  )
}

export interface Aktion<T> {
  url: string
  method?: 'POST' | 'PATCH' | 'DELETE'
  /** Macht aus dem Formular den Inhalt der Anfrage. Wirft bei unlesbaren Eingaben. */
  baue?: (f: FormData) => unknown
  erfolg: string | ((antwort: T) => string)
}

function useAktion<T>({ url, method, baue, erfolg }: Aktion<T>) {
  const [laeuft, setLaeuft] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)
  const [fertig, setFertig] = useState<string | null>(null)
  // Der gesperrte Knopf greift erst nach dem nächsten Zeichnen, das hier sofort.
  const gesperrt = useRef(false)

  async function sende(f: FormData): Promise<boolean> {
    if (gesperrt.current) return false
    gesperrt.current = true
    setLaeuft(true)
    setFehler(null)
    setFertig(null)
    try {
      const antwort = await anfrage<T>(url, { method: method ?? 'POST', body: baue?.(f) ?? {} })
      setFertig(typeof erfolg === 'string' ? erfolg : erfolg(antwort))
      return true
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
      return false
    } finally {
      gesperrt.current = false
      setLaeuft(false)
    }
  }
  return { laeuft, fehler, fertig, sende }
}

/** Formular direkt auf der Seite. */
export function AktionsFormular<T = unknown>({
  absenden,
  children,
  ...aktion
}: Aktion<T> & { absenden: string; children: ReactNode }) {
  const router = useRouter()
  const { laeuft, fehler, fertig, sende } = useAktion(aktion)
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (await sende(new FormData(e.currentTarget))) router.refresh()
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {children}
      <Fehler text={fehler} />
      {fertig && <Erfolg text={fertig} />}
      <Button type="submit" className="min-h-11" disabled={laeuft}>
        {laeuft ? 'Einen Moment…' : absenden}
      </Button>
    </form>
  )
}

/** Ein Knopf, eine Anfrage, ohne Rückfrage. */
export function AktionsKnopf({ text, ...aktion }: Aktion<unknown> & { text: string }) {
  const { laeuft, fehler, fertig, sende } = useAktion(aktion)
  if (fertig) return <Erfolg text={fertig} />
  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        size="sm"
        className="min-h-11"
        disabled={laeuft}
        onClick={() => sende(new FormData())}
      >
        {laeuft ? 'Einen Moment…' : text}
      </Button>
      <Fehler text={fehler} />
    </div>
  )
}

interface DialogProps<T> extends Aktion<T> {
  /** Text auf dem Knopf, der den Dialog öffnet. */
  knopf: string
  titel: string
  /** Was passiert, in ein bis zwei Sätzen. */
  text?: string
  absenden: string
  variante?: 'primary' | 'secondary' | 'ghost'
  gefaehrlich?: boolean
  children?: ReactNode
}

export function AktionsDialog<T = unknown>(props: DialogProps<T>) {
  const [offen, setOffen] = useState(false)
  return (
    <>
      <Button variant={props.variante ?? 'secondary'} size="sm" className="min-h-11" onClick={() => setOffen(true)}>
        {props.knopf}
      </Button>
      {/* Erst beim Öffnen einhängen: So stehen immer die aktuellen Werte drin. */}
      {offen && <DialogFenster {...props} onZu={() => setOffen(false)} />}
    </>
  )
}

function DialogFenster<T>({ titel, text, absenden, gefaehrlich, children, onZu, ...aktion }: DialogProps<T> & { onZu: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titelId = useId()
  const router = useRouter()
  const { laeuft, fehler, fertig, sende } = useAktion(aktion)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titelId}
      onCancel={(e) => laeuft && e.preventDefault()}
      onClose={() => {
        if (fertig) router.refresh()
        onZu()
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-white/10 bg-[#18181b] p-5 text-left text-white backdrop:bg-black/70 sm:p-6"
    >
      <h2 id={titelId} className="text-lg font-semibold">
        {titel}
      </h2>
      {fertig ? (
        <div className="mt-4 space-y-4">
          <Erfolg text={fertig} />
          <Button className="min-h-11" onClick={() => ref.current?.close()}>
            Schließen
          </Button>
        </div>
      ) : (
        <form
          className="mt-3 space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            void sende(new FormData(e.currentTarget))
          }}
        >
          {text && <p className="text-sm leading-relaxed text-white/70">{text}</p>}
          {children}
          <Fehler text={fehler} />
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="ghost" className="min-h-11" disabled={laeuft} onClick={() => ref.current?.close()}>
              Abbrechen
            </Button>
            <Button type="submit" variant={gefaehrlich ? 'destructive' : 'primary'} className="min-h-11" disabled={laeuft}>
              {laeuft ? 'Einen Moment…' : absenden}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  )
}
