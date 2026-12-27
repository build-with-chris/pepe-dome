'use client'

/**
 * Die Woche als Kuppel: Sieben Tage sitzen auf einem flachen Bogen, jeder Kurs
 * ist ein Licht darauf. So sieht man auf einen Blick, wann etwas los ist. Ein
 * Klick auf einen Tag zeigt nur ihn, ein zweiter wieder die ganze Woche.
 */

import type { Tag } from '@/lib/buchung/zeit'

export interface BogenTag {
  tag: Tag
  wochentag: string
  zahl: string
  /** Für Vorleseprogramme, etwa „Dienstag, 29. Dezember, 2 Kurse“. */
  name: string
  heute: boolean
  /** Ein Licht je Kurs, `null` für einen, der ausfällt oder vorbei ist. */
  lichter: (string | null)[]
}

export default function Wochenbogen({
  tage,
  gewaehlt,
  onWahl,
  label,
}: {
  tage: BogenTag[]
  gewaehlt: Tag | null
  onWahl: (tag: Tag | null) => void
  label: string
}) {
  return (
    // --bogen: So viel tiefer liegen die Enden als der Scheitel.
    <div
      role="group"
      aria-label={label}
      className="relative pb-[var(--bogen)] [--bogen:30px] sm:[--bogen:48px] lg:[--bogen:72px]"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-x-0 top-[9px] h-[var(--bogen)] w-full overflow-visible"
      >
        <path
          d="M0 100 Q50 -100 100 100"
          fill="none"
          stroke="var(--pepe-line-light)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="relative grid grid-cols-7">
        {tage.map((x, i) => {
          const an = gewaehlt === x.tag
          const leer = x.lichter.length === 0
          return (
            <button
              key={x.tag}
              type="button"
              disabled={leer}
              aria-pressed={an}
              aria-label={x.name}
              onClick={() => onWahl(an ? null : x.tag)}
              className="group grid justify-items-center gap-1.5 pb-1 disabled:cursor-default"
              style={{ transform: `translateY(calc(var(--bogen) * ${(((2 * i + 1) / 7 - 1) ** 2).toFixed(3)}))` }}
            >
              <span aria-hidden="true" className="flex h-5 items-center gap-1">
                {leer && <span className="h-1 w-1 rounded-full bg-[var(--pepe-line-light)]" />}
                {x.lichter.map((farbe, n) => (
                  <span
                    key={n}
                    className="h-2.5 w-2.5 rounded-full transition-transform group-hover:scale-125"
                    style={
                      farbe
                        ? { background: farbe, boxShadow: `0 0 10px 1px ${farbe}` }
                        : { background: 'var(--pepe-black)', border: '1px solid var(--pepe-t48)' }
                    }
                  />
                ))}
              </span>
              <span
                className={`text-xs font-medium sm:text-sm ${
                  x.heute ? 'text-[var(--pepe-accent-text)]' : leer ? 'text-[var(--pepe-t48)]' : 'text-[var(--pepe-t80)]'
                }`}
              >
                {x.wochentag}
              </span>
              <span
                className={`grid h-11 w-11 place-items-center rounded-full text-lg font-bold tabular-nums transition-colors sm:text-xl ${
                  an
                    ? 'bg-[var(--pepe-gold)] text-white'
                    : leer
                      ? 'text-[var(--pepe-t48)]'
                      : 'text-[var(--pepe-white)] group-hover:bg-white/10'
                }`}
              >
                {x.zahl}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
