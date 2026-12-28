import Link from 'next/link'
import { cn } from '@/lib/utils'
import { localizedHref, type Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/get-dictionary'

/**
 * Hinweis auf die Spielpause, mit dem Weg zu dem, was trotzdem geht.
 * Wann er erscheint, entscheidet src/lib/spielpause.ts.
 */
export default function SpielpauseHinweis({
  lang,
  dict,
  className,
}: {
  lang: Locale
  dict: Dictionary
  className?: string
}) {
  const t = dict.spielpause
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-2xl bg-[var(--pepe-gold)] px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-7',
        className
      )}
    >
      <p className="m-0!">
        <strong className="font-bold">{t.title}</strong> {t.text}
      </p>
      <Link
        href={localizedHref(lang, '/training')}
        className="inline-flex min-h-11 flex-shrink-0 items-center gap-2 font-semibold text-white underline underline-offset-4"
      >
        {t.link}
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  )
}
