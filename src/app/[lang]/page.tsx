/**
 * Startseite (DE / EN)
 *
 * Aufbau: Was ist das hier, was kann ich machen, was läuft, wie komme ich hin.
 * Den Newsletter bringt die Fußzeile mit, die direkt darunter beginnt.
 * Statische Texte stammen aus src/dictionaries/{lang}.json unter "start",
 * Termine und Kurse aus der Datenbank.
 */

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { isLocale, localizedHref, type Locale } from '@/i18n/config'
import { getDictionary } from '@/i18n/get-dictionary'
import { pageMetadata } from '@/lib/seo'
import { spielpauseAktiv } from '@/lib/spielpause'
import { getUpcomingEvents, ohneErsatzdaten } from '@/lib/db-data'
import { kursText } from '@/lib/kurse-en'
import { naechsteKurse, type StartKurs } from '@/lib/start-kurse'
import { euro, eventTag, kursZeit, naechsteShow } from '@/lib/start-wege'
import SpielpauseHinweis from '@/components/custom/SpielpauseHinweis'
import StartHero from '@/components/start/StartHero'
import DreiWege, { type Weg } from '@/components/start/DreiWege'
import ProgrammListe from '@/components/start/ProgrammListe'
import DomeFilm from '@/components/start/DomeFilm'

/**
 * Zwischengespeichert statt bei jedem Aufruf neu gerendert.
 *
 * Mit `force-dynamic` lief jeder Besuch der Startseite durch eine
 * Serverfunktion und drei Datenbankabfragen, gemessen 1,6 bis 1,9 Sekunden bis
 * zum ersten Byte. Jetzt kommt die fertige Seite aus dem Netz von Vercel.
 *
 * Eine Minute ist das Sicherheitsnetz. Im Normalfall greift es nicht, weil
 * der Admin beim Speichern gezielt verwirft (src/lib/revalidate-content.ts).
 * Es sorgt aber dafür, dass ein Termin von gestern auch ohne Zutun aus
 * "Kommende Events" verschwindet.
 */
export const revalidate = 60

/**
 * Die Startseite hatte keine eigenen Metadaten und erbte deshalb komplett vom
 * Root-Layout — inklusive `alternates.canonical: 'https://www.pepe-dome.de'`.
 * Damit sagten /de *und* /en dem Crawler "die kanonische Fassung bin ich nicht,
 * sondern die Startseite ohne Locale". Folge: /en wurde als Duplikat behandelt
 * und die wichtigste Seite der Site trug auf Englisch deutschen Titel und
 * deutsche Beschreibung.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>
}): Promise<Metadata> {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang)) return {}
  const dict = await getDictionary(rawLang)
  return pageMetadata({
    lang: rawLang,
    path: '/',
    title: dict.home.meta.title,
    description: dict.home.meta.description,
    keywords: [
      'Pepe Dome',
      'Zirkus München',
      'Artistik München',
      'Ostpark München',
      'Shows München',
      'Veranstaltungsort München',
    ],
  })
}

export default async function HomePage({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang)) notFound()
  const lang: Locale = rawLang

  const dict = await getDictionary(lang)
  const t = dict.start
  const href = (pfad: string) => localizedHref(lang, pfad)

  // Bewusst kein try/catch und keine Ersatzdaten: Scheitert die Datenbank,
  // bricht die Neuerzeugung ab und Next liefert weiter die letzte gute
  // Fassung aus. Siehe ohneErsatzdaten in src/lib/db-data.ts.
  const [events, kurse] = await ohneErsatzdaten(() =>
    Promise.all([getUpcomingEvents(lang), naechsteKurse()])
  )
  const spielpause = spielpauseAktiv()

  const show = naechsteShow(events)
  const alsNaechstes = (kurs: StartKurs | null, label: string): Weg['next'] =>
    kurs && {
      label,
      title: kursText(kurs.termin.kurs, lang),
      when: kursZeit(kurs.termin.beginn, lang),
      price: kurs.abCent === null ? null : `${t.wege.ab} ${euro(kurs.abCent, lang)}`,
      href: `${href('/kursplan')}?termin=${kurs.termin.id}`,
    }

  const wege: Weg[] = [
    {
      key: 'show',
      ...t.wege.show,
      image: { src: '/images/shows/aerial-silk-02.jpg', alt: t.wege.show.imageAlt, position: '50% 24%' },
      next: show && {
        label: t.wege.show.next,
        title: show.title,
        when: eventTag(show.date, lang),
        price: show.price || null,
        href: href(`/events/${show.slug}`),
      },
      cta: { label: t.wege.show.cta, href: href('/events') },
    },
    {
      key: 'training',
      ...t.wege.training,
      image: { src: '/kurse/cyr-wheel/02-rad.jpg', alt: t.wege.training.imageAlt },
      next: alsNaechstes(kurse.training, t.wege.training.next),
      cta: { label: t.wege.training.cta, href: href('/training') },
    },
    {
      key: 'family',
      ...t.wege.family,
      image: { src: '/kurse/kinder-akrobatik/01-michael-mit-kind.jpg', alt: t.wege.family.imageAlt, position: '50% 62%' },
      next: alsNaechstes(kurse.kinder, t.wege.family.next),
      cta: { label: t.wege.family.cta, href: `${href('/training')}?fuer=kinder#kursprogramm` },
    },
  ]

  return (
    <>
      <StartHero t={t.hero} showsHref={href('/events')} />
      <DreiWege label={t.wege.label} wege={wege} />

      {/* Programm */}
      <section className="relative bg-black py-14 lg:py-24">
        <div className="stage-container">
          {spielpause && <SpielpauseHinweis lang={lang} dict={dict} className="mb-12" />}
          <h2 className="mt-0 mb-6 text-[clamp(2.25rem,5vw,4rem)] font-extrabold text-white">
            {t.programm.title}
          </h2>
          {events.length > 0 ? (
            <ProgrammListe events={events.slice(0, 5)} lang={lang} soldOutLabel={dict.events.soldOutBadge} />
          ) : (
            <p className="text-white/80">{t.wege.show.none}</p>
          )}
          <Link
            href={href('/events')}
            className="mt-8 inline-flex min-h-12 items-center rounded-full bg-white px-6 font-bold text-[#0b1b2b] hover:text-[#0162b6]"
          >
            {t.programm.all}
          </Link>
        </div>
      </section>

      {/* Film */}
      <section className="relative bg-[#0162b6] text-white lg:py-20">
        <div className="lg:stage-container lg:mx-auto lg:grid lg:max-w-[80rem] lg:grid-cols-[1fr_1.7fr] lg:items-end lg:gap-12 lg:px-16">
          <div className="px-6 pt-12 pb-8 lg:p-0">
            <h2 className="m-0 text-[clamp(2.25rem,4vw,3.5rem)] font-extrabold text-white">{t.film.title}</h2>
            <p className="mt-4 mb-0 max-w-[26rem]">{t.film.text}</p>
            <Link
              href={href('/galerie')}
              className="mt-4 inline-flex min-h-11 items-center font-bold text-white underline underline-offset-4 hover:text-white"
            >
              {t.film.gallery}
            </Link>
          </div>
          <DomeFilm play={t.film.play} posterAlt={t.film.posterAlt} />
        </div>
      </section>

      {/* Hinkommen */}
      <section className="relative bg-[#f2f5f8] text-[#0b1b2b]">
        <div className="lg:grid lg:grid-cols-2">
          <div className="relative aspect-[4/3] lg:order-2 lg:aspect-auto lg:min-h-[44rem]">
            <Image
              src="/images/festival/freeman-kuppel-herbst.webp"
              alt={t.besuch.imageAlt}
              fill
              sizes="(max-width: 1023px) 100vw, 50vw"
              className="object-cover object-[45%_50%]"
            />
          </div>
          <div className="px-6 py-12 lg:ml-auto lg:max-w-[40rem] lg:px-16 lg:py-24">
            <h2 className="m-0 text-[clamp(2.25rem,4vw,3.5rem)] font-extrabold text-[#0b1b2b]">
              {dict.anreise.title}
            </h2>
            <p className="mt-4 mb-8 text-lg">{dict.anreise.lead}</p>
            <dl className="m-0 grid gap-6">
              {[dict.anreise.transit, dict.anreise.car, dict.anreise.maps].map((weg) => (
                <div key={weg.title}>
                  <dt className="font-bold">{weg.title}</dt>
                  <dd className="m-0">{weg.text}</dd>
                </div>
              ))}
              {/* In der Winterpause ist das Café zu, dann steht es hier nicht im Weg. */}
              {!spielpause && (
                <div className="border-t-2 border-current/20 pt-6">
                  <dt className="font-bold">{t.besuch.cafeTitle}</dt>
                  <dd className="m-0">
                    {dict.home.cafe.days}. {dict.home.cafe.time}.{' '}
                    <Link
                      href={href('/cafe')}
                      className="font-bold text-[#0162b6] underline underline-offset-4 hover:text-[#0b1b2b]"
                    >
                      {t.besuch.cafeLink}
                    </Link>
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </section>
    </>
  )
}
