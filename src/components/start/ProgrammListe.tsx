import Image from 'next/image'
import Link from 'next/link'
import { formatTimeRange } from '@/lib/event-time'
import type { EventData } from '@/lib/db-data'
import { localizedHref, type Locale } from '@/i18n/config'

/**
 * Das Programm als Liste, wie ein Spielplan: Tag, Titel, Uhrzeit, Preis. Man
 * liest von oben nach unten, statt in einem Karussell zu blättern.
 */
export default function ProgrammListe({
  events,
  lang,
  soldOutLabel,
}: {
  events: EventData[]
  lang: Locale
  soldOutLabel: string
}) {
  const locale = lang === 'en' ? 'en-GB' : 'de-DE'
  const teil = (date: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...o, timeZone: 'UTC' }).format(new Date(date))

  return (
    <ol className="m-0 list-none border-b border-white/20 p-0">
      {events.map((e) => {
        const zeit = formatTimeRange(e.time, null, lang)
        const preis = e.soldOut ? soldOutLabel : e.price
        return (
          <li key={e.id} className="m-0 border-t border-white/20">
            <Link
              href={localizedHref(lang, `/events/${e.slug}`)}
              className="group grid grid-cols-[5rem_1fr] items-center gap-x-3 py-5 text-white hover:text-white sm:grid-cols-[6.5rem_1fr_auto] sm:gap-x-8 sm:py-6"
            >
              <span className="self-start sm:self-center">
                <span className="block font-[family-name:var(--font-display)] text-5xl leading-none font-extrabold tabular-nums sm:text-6xl">
                  {teil(e.date, { day: 'numeric' }).replace('.', '')}
                </span>
                <span className="mt-1 block text-sm whitespace-nowrap text-white/75">
                  {teil(e.date, { month: 'short', year: 'numeric' })}
                </span>
              </span>
              <span>
                <span className="block text-xl font-bold text-balance underline-offset-4 group-hover:underline sm:text-2xl">
                  {e.title}
                </span>
                <span className="mt-1 block text-white/75">
                  {[teil(e.date, { weekday: 'long' }), zeit, preis].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="relative hidden h-24 w-36 overflow-hidden rounded-xl sm:block">
                <Image
                  src={e.imageUrl || '/images/dome-platzhalter.svg'}
                  alt=""
                  fill
                  unoptimized={!e.imageUrl}
                  sizes="144px"
                  className="object-cover"
                />
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
