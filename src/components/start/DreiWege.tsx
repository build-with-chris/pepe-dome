import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils'

/**
 * Die drei Wege durch die Seite, zusammen unter einem Kuppelbogen.
 *
 * Blau, Weiß und Zeltgelb sind die Farben des Dome: außen blau und weiß, innen
 * das warme Licht unter dem Zeltstoff. Der Bogen ist das einzige Schmuckelement
 * der Seite. Auf dem Desktop spannt er sich über alle drei Flächen, auf dem
 * Handy sitzt er auf der ersten.
 *
 * Die Shows sind der häufigste Grund für einen Besuch. Ihre Fläche ist deshalb
 * breiter und lauter als die beiden anderen.
 */

export interface Weg {
  key: 'show' | 'training' | 'family'
  title: string
  text: string
  image: { src: string; alt: string; position?: string }
  /** Die nächste konkrete Gelegenheit, sonst ein Satz, wo Termine stehen. */
  next: { label: string; title: string; when: string; price: string | null; href: string } | null
  none: string
  cta: { label: string; href: string }
}

const FLAECHE: Record<Weg['key'], string> = {
  show: 'bg-[#0162b6] text-white',
  training: 'bg-[#f2f5f8] text-[#0b1b2b]',
  family: 'bg-[#f7cf78] text-[#0b1b2b]',
}

export default function DreiWege({ label, wege }: { label: string; wege: Weg[] }) {
  return (
    <section
      aria-label={label}
      className="relative -mt-px bg-black lg:-mt-[9rem] lg:bg-transparent"
    >
      <div className="grid overflow-hidden rounded-t-[50%_2.25rem] lg:grid-cols-[1.5fr_1fr_1fr] lg:rounded-t-[50%_9rem]">
        {wege.map((w, i) => (
          <article key={w.key} className={cn('flex flex-col', FLAECHE[w.key])}>
            <div
              className={cn(
                'flex flex-1 flex-col px-6 pt-10 pb-8 lg:px-[clamp(1.75rem,3.2vw,3.5rem)] lg:pt-[7.5rem]',
                i === 0 && 'pt-14'
              )}
            >
              <h2
                className={cn(
                  'm-0 leading-[1.05] font-extrabold tracking-[-0.02em] text-current',
                  w.key === 'show'
                    ? 'text-[clamp(2.75rem,4.6vw,4.5rem)]'
                    : 'text-[2rem] lg:mt-[clamp(0.75rem,1.9vw,1.75rem)] lg:text-[clamp(1.5rem,2.3vw,2.25rem)]'
                )}
              >
                {w.title}
              </h2>
              <p className="mt-3 mb-0 max-w-[26rem] lg:min-h-[3.4em]">{w.text}</p>

              <div className="mt-6 border-t-2 border-current/25 pt-4 lg:min-h-[8.5rem]">
                {w.next ? (
                  <Link href={w.next.href} className="group block text-current hover:text-current">
                    <span className="block text-sm opacity-85">{w.next.label}</span>
                    <span
                      className={cn(
                        'block font-bold underline-offset-4 group-hover:underline',
                        w.key === 'show' ? 'text-2xl lg:text-3xl' : 'text-xl'
                      )}
                    >
                      {w.next.title}
                    </span>
                    <span className="block">
                      {w.next.when}
                      {w.next.price && (
                        <>
                          {' · '}
                          <span className="font-bold whitespace-nowrap">{w.next.price}</span>
                        </>
                      )}
                    </span>
                  </Link>
                ) : (
                  <p className="m-0">{w.none}</p>
                )}
              </div>

              <Link
                href={w.cta.href}
                className={cn(
                  'mt-6 inline-flex min-h-12 items-center justify-center self-start rounded-full px-6 font-bold',
                  w.key === 'show'
                    ? 'bg-white text-[#0b1b2b] hover:text-[#0162b6]'
                    : 'bg-[#0b1b2b] text-white hover:bg-[#0162b6] hover:text-white'
                )}
              >
                {w.cta.label}
              </Link>
            </div>
            <div className="relative aspect-[16/10] lg:aspect-auto lg:h-[clamp(16rem,24vw,25rem)]">
              <Image
                src={w.image.src}
                alt={w.image.alt}
                fill
                sizes="(max-width: 1023px) 100vw, 43vw"
                className="object-cover"
                style={{ objectPosition: w.image.position }}
              />
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
