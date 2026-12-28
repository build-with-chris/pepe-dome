import Image from 'next/image'
import type { Dictionary } from '@/i18n/get-dictionary'

/**
 * Erster Bildschirm: ein helles Foto aus der Kuppel und ein Satz, der den Ort
 * erklärt. Kein Video, kein Partikelfeld. Das Foto ist das größte Element der
 * Seite und lädt deshalb mit Vorrang.
 *
 * Der Text steht neben dem Bild, auf dem Handy darunter. So braucht das Foto
 * keinen dunklen Schleier und niemand bekommt eine Überschrift ins Gesicht.
 */
export default function StartHero({ t }: { t: Dictionary['start']['hero'] }) {
  return (
    <section className="relative flex flex-col bg-black lg:h-[min(84vh,50rem)] lg:min-h-[40rem] lg:flex-row-reverse">
      <div className="relative h-[44svh] min-h-[16rem] overflow-hidden lg:h-full lg:w-[60%]">
        <Image
          src="/images/dome/flower-partnerakrobatik.webp"
          alt={t.imageAlt}
          fill
          priority
          sizes="(max-width: 1023px) 160vw, 90vw"
          className="object-cover object-[38%_38%] lg:object-[52%_50%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black to-transparent to-20% lg:hidden"
        />
      </div>
      <div className="relative px-6 pt-5 pb-9 lg:flex lg:w-[40%] lg:flex-col lg:justify-center lg:pt-0 lg:pr-10 lg:pb-[8rem] lg:pl-[max(4rem,calc((100vw-80rem)/2+4rem))]">
        <h1 className="m-0 text-[clamp(2.75rem,5vw,5.25rem)] leading-[0.98] font-extrabold tracking-[-0.03em] text-balance text-white">
          {t.title}
        </h1>
        <p className="mt-5 mb-0 max-w-[30rem] text-lg text-white/85">{t.text}</p>
      </div>
    </section>
  )
}
