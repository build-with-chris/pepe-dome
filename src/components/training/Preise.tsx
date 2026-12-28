import type { CourseArea } from '@prisma/client'
import type { Locale } from '@/i18n/config'
import type { Dictionary } from '@/i18n/get-dictionary'
import type { Preis } from '@/lib/buchung/preisliste'
import { BEREICHE } from '@/components/buchung/typen'
import { euro } from '@/lib/gutscheine/pakete'
import { kursText } from '@/lib/kurse-en'

const REIHENFOLGE: (CourseArea | null)[] = ['AKROBATIK', 'CAPOEIRA', 'KINDER', 'WORKSHOP', null]

/**
 * Was kostet was? Die Preise kommen aus derselben Tabelle wie die Buchung und
 * werden im Admin unter Preise gepflegt. Hier steht deshalb keine Zahl im Text.
 */
export default function Preise({
  lang,
  preise,
  t,
}: {
  lang: Locale
  preise: Preis[]
  t: Dictionary['training']['prices']
}) {
  const gruppen = REIHENFOLGE.map((bereich) => ({
    titel: bereich ? BEREICHE[lang][bereich] : t.allClasses,
    zeilen: preise.filter((p) => p.area === bereich),
  })).filter((g) => g.zeilen.length > 0)

  return (
    <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
      {gruppen.map((g) => (
        <div key={g.titel}>
          <h3 className="m-0 text-2xl font-bold text-white">{g.titel}</h3>
          <dl className="mt-3 mb-0">
            {g.zeilen.map((p) => (
              <div key={p.id} className="flex items-baseline justify-between gap-6 border-t-2 border-white/25 py-3">
                <dt className="min-w-0 break-words">{kursText(p.name, lang)}</dt>
                <dd className="m-0 shrink-0 font-bold">
                  {p.priceCent === 0 ? t.free : euro(p.priceCent, lang)}
                  {p.type === 'ABO' && ` ${t.perMonth}`}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  )
}
