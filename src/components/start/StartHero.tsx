import Image from 'next/image'
import Link from 'next/link'
import type { Dictionary } from '@/i18n/get-dictionary'

/**
 * Erster Bildschirm: ein Foto, das Können zeigt, und der Weg zu den Shows.
 *
 * Das Hochformat steht vor schwarzem Bühnenraum. Auf dem Desktop hängt es
 * deshalb frei auf der schwarzen Fläche und läuft an den Seiten weich aus,
 * statt beschnitten zu werden: Fuß, Rad und Hand am Boden gehören alle ins Bild.
 * Es ist das größte Element der Seite und lädt mit Vorrang.
 */
export default function StartHero({
  t,
  showsHref,
}: {
  t: Dictionary['start']['hero']
  showsHref: string
}) {
  return (
    <section className="relative overflow-hidden bg-black lg:flex lg:h-[min(86vh,54rem)] lg:min-h-[42rem] lg:items-center">
      <div className="relative h-[50svh] min-h-[20rem] lg:absolute lg:-top-[5%] lg:right-[max(3rem,calc((100vw-80rem)/2))] lg:aspect-[2/3] lg:h-[132%] lg:[mask-image:linear-gradient(to_right,transparent,black_22%,black_82%,transparent)]">
        <Image
          src="/images/circus-poetry/cyr-wheel-handstand.webp"
          alt={t.imageAlt}
          fill
          priority
          sizes="(max-width: 1023px) 100vw, 48rem"
          className="object-cover object-[50%_12%] lg:object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black to-transparent to-25% lg:hidden"
        />
      </div>
      <div className="relative px-6 pt-4 pb-10 lg:w-[56%] lg:pt-0 lg:pr-10 lg:pb-[7rem] lg:pl-[max(4rem,calc((100vw-80rem)/2+4rem))]">
        <h1 className="m-0 text-[clamp(2.75rem,6vw,6rem)] leading-[0.96] font-extrabold tracking-[-0.03em] text-balance text-white">
          {t.title}
        </h1>
        <p className="mt-5 mb-0 max-w-[30rem] text-lg text-white/85 lg:text-xl">{t.text}</p>
        <Link
          href={showsHref}
          className="mt-7 inline-flex min-h-14 items-center rounded-full bg-white px-8 text-lg font-bold text-[#0b1b2b] hover:text-[#0162b6]"
        >
          {t.cta}
        </Link>
      </div>
    </section>
  )
}
