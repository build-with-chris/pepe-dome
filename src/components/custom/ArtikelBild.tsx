import Image from 'next/image'
import { cn } from '@/lib/utils'
import type { ArtikelBildDaten, BildGroesse } from '@/lib/artikel-bild'

/**
 * Bilder im Artikeltext, gesetzt wie in einem Magazin.
 *
 * Die Breiten rechnen mit cqw statt vw, also mit der Breite des umgebenden
 * `@container`. So stimmt das Bild auf der Website und in der schmalen Vorschau
 * im Admin, und die Bildlaufleiste zählt nicht mit.
 */

/** Zieht ein Element mittig über die Textspalte hinaus */
const AUSBRUCH = 'relative left-1/2 -translate-x-1/2 clear-both'

const RAHMEN: Record<BildGroesse, string> = {
  text: 'my-12 clear-both',
  breit: `my-14 ${AUSBRUCH} w-[min(100cqw-2.5rem,68rem)]`,
  voll: `my-16 ${AUSBRUCH} w-[100cqw]`,
  // Ab breiten Bildschirmen steht das Bild halb im Text, halb im Rand
  seite: 'my-10 @5xl:float-right @5xl:w-[21rem] @5xl:mt-2 @5xl:mb-8 @5xl:ml-10 @5xl:-mr-40',
}

const SIZES: Record<BildGroesse, string> = {
  text: '(max-width: 712px) 100vw, 672px',
  breit: '(max-width: 1128px) 100vw, 1088px',
  voll: '100vw',
  seite: '(max-width: 1023px) 100vw, 336px',
}

/** Ältere Zeilen ohne Maße: übliches Querformat annehmen, das echte setzt sich beim Laden */
const ERSATZ = { breite: 1500, hoehe: 1000 }

function Bildtext({ bild, className }: { bild: ArtikelBildDaten; className?: string }) {
  if (!bild.unterschrift && !bild.nachweis) return null
  return (
    <figcaption className={cn('mt-3 text-sm leading-relaxed text-[var(--pepe-t64)]', className)}>
      {bild.unterschrift}
      {bild.unterschrift && bild.nachweis && ' '}
      {bild.nachweis && <span className="text-[var(--pepe-t48)]">{bild.nachweis}</span>}
    </figcaption>
  )
}

export default function ArtikelBild({ bild }: { bild: ArtikelBildDaten }) {
  const voll = bild.groesse === 'voll'
  return (
    <figure className={RAHMEN[bild.groesse]}>
      <Image
        src={bild.src}
        alt={bild.alt}
        width={bild.breite ?? ERSATZ.breite}
        height={bild.hoehe ?? ERSATZ.hoehe}
        sizes={SIZES[bild.groesse]}
        className={cn('h-auto w-full', voll ? 'max-h-[85vh] object-cover' : 'rounded-lg')}
      />
      <Bildtext bild={bild} className={voll ? 'mx-auto max-w-[44.5rem] px-5' : undefined} />
    </figure>
  )
}

const REIHE_MAX_HOEHE_REM = 38

/**
 * Zwei oder drei Bilder nebeneinander, alle gleich hoch.
 *
 * Jedes Bild bekommt so viel Breite, wie es seinem Seitenverhältnis entspricht.
 * Ein Hoch- und ein Querformat stehen dadurch auf einer Linie, ohne dass etwas
 * abgeschnitten wird. Zwei Hochformate wären über die volle Breite höher als
 * der Bildschirm, deshalb ist die Reihe höchstens 38rem hoch.
 */
export function ArtikelBildreihe({ bilder }: { bilder: ArtikelBildDaten[] }) {
  const verhaeltnisse = bilder.map((b) => (b.breite ?? ERSATZ.breite) / (b.hoehe ?? ERSATZ.hoehe))
  const maxBreite = verhaeltnisse.reduce((summe, v) => summe + v, 0) * REIHE_MAX_HOEHE_REM
  return (
    <div
      className={cn('my-14 flex items-start gap-3 @3xl:gap-5', AUSBRUCH, 'w-[min(100cqw-2.5rem,68rem)]')}
      style={{ maxWidth: `${maxBreite.toFixed(1)}rem` }}
    >
      {bilder.map((bild, index) => {
        const breite = bild.breite ?? ERSATZ.breite
        const hoehe = bild.hoehe ?? ERSATZ.hoehe
        return (
          <figure key={`${bild.src}-${index}`} className="m-0 min-w-0" style={{ flex: `${verhaeltnisse[index].toFixed(4)} 1 0` }}>
            <Image
              src={bild.src}
              alt={bild.alt}
              width={breite}
              height={hoehe}
              sizes={`(max-width: 1128px) ${Math.round(100 / bilder.length)}vw, ${Math.round(1088 / bilder.length)}px`}
              className="h-auto w-full rounded-lg"
            />
            <Bildtext bild={bild} />
          </figure>
        )
      })}
    </div>
  )
}
