/**
 * Training (DE / EN)
 *
 * Aufbau nach den Fragen, mit denen Leute kommen: Wann kann ich hin, was
 * kostet es, welcher Kurs passt zu mir, und wo melde ich mich als Profi. Oben
 * führt zu jeder Frage ein Knopf.
 *
 * Texte aus src/dictionaries/{lang}.json unter "training". Kurse und Preise
 * kommen aus der Datenbank und werden im Admin gepflegt. Die Kurstexte liegen
 * auf Deutsch vor, die englische Fassung steht in src/lib/kurse-en.ts.
 *
 * ISR statt statischem Build: die Seite wird zwischengespeichert und bei
 * einer Kurs- oder Preisänderung gezielt neu erzeugt (siehe
 * src/lib/revalidate-training.ts). Der Zeittakt darunter ist nur das
 * Sicherheitsnetz.
 *
 * Bewusst kein try/catch um getKursprogramm: schlägt die Datenbank fehl,
 * bricht die Neuerzeugung ab und Next liefert weiter die zuletzt erfolgreich
 * erzeugte Seite aus. Ein Fallback auf leere Daten würde stattdessen einen
 * leeren Kursplan zwischenspeichern.
 */

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import CourseScheduleGrid from '@/components/custom/CourseScheduleGrid'
import StickyBookingButton from '@/components/custom/StickyBookingButton'
import KursplanAufSeite from '@/components/buchung/KursplanAufSeite'
import Preise from '@/components/training/Preise'
import { isLocale, localizedHref, type Locale } from '@/i18n/config'
import { getDictionary } from '@/i18n/get-dictionary'
import { pageMetadata } from '@/lib/seo'
import { db } from '@/lib/buchung/db'
import { ladePreisliste } from '@/lib/buchung/preisliste'
import { ladeRegeln } from '@/lib/buchung/regeln'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { getKursprogramm } from '@/lib/db-courses'
import { programmInSprache } from '@/lib/kurse-en'
import { AIRCROBATIC, partnerTermine } from '@/lib/partner-kurse'
import { CoursesJsonLd } from '@/components/seo/JsonLd'

export const revalidate = 3600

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
    path: '/training',
    title: dict.training.meta.title,
    description: dict.training.meta.description,
  })
}

const H2 = 'm-0 text-[clamp(2.25rem,4.5vw,3.75rem)] leading-[1.02] font-extrabold tracking-[-0.02em]'
const KNOPF_HELL =
  'inline-flex min-h-12 items-center justify-center rounded-full bg-white px-6 text-center font-bold text-[#0b1b2b] hover:text-[#0162b6]'
const KNOPF_DUNKEL =
  'inline-flex min-h-12 items-center justify-center rounded-full bg-[#0b1b2b] px-6 text-center font-bold text-white hover:bg-[#0162b6] hover:text-white'
/** Sprungziele verschwinden sonst unter der festen Kopfzeile. */
const ZIEL = 'scroll-mt-20'

export default async function TrainingPage({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang)) notFound()
  const lang: Locale = rawLang
  const dict = await getDictionary(lang)
  const t = dict.training
  const href = (pfad: string) => localizedHref(lang, pfad)

  const programm = programmInSprache(await getKursprogramm(), lang)
  const buchung = buchungAktiv()
    ? await Promise.all([ladeRegeln(db), ladePreisliste(db)]).then(([regeln, preise]) => ({ regeln, preise }))
    : null

  return (
    <>
      <CoursesJsonLd programm={programm} />
      <StickyBookingButton targetId="buchung" lang={lang} />

      {/* Kopf: Was gibt es, und wo muss ich hin */}
      <section className="relative bg-[#f2f5f8] text-[#0b1b2b] lg:grid lg:min-h-[34rem] lg:grid-cols-[1.15fr_1fr]">
        <div className="px-6 pt-10 pb-10 lg:flex lg:flex-col lg:justify-center lg:py-16 lg:pr-12 lg:pl-[max(4rem,calc((100vw-80rem)/2+4rem))]">
          <h1 className="m-0 text-[clamp(3rem,6vw,5.5rem)] leading-[0.96] font-extrabold tracking-[-0.03em] text-[#0b1b2b]">
            {t.hero.title}
          </h1>
          <p className="mt-5 mb-0 max-w-[32rem] text-lg lg:text-xl">{t.hero.text}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href="#buchung" className={KNOPF_DUNKEL}>
              {t.hero.book}
            </a>
            {[
              ['#kursprogramm', t.hero.classes],
              ['#profis', t.hero.pros],
            ].map(([ziel, text]) => (
              <a
                key={ziel}
                href={ziel}
                className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-[#0b1b2b] px-6 text-center font-bold text-[#0b1b2b] hover:border-[#0162b6] hover:text-[#0162b6]"
              >
                {text}
              </a>
            ))}
          </div>
        </div>
        <div className="relative aspect-[16/11] lg:aspect-auto">
          <Image
            src="/kurse/capoeira-erwachsene/01-handstand.jpg"
            alt={t.hero.imageAlt}
            fill
            priority
            sizes="(max-width: 1023px) 100vw, 47vw"
            className="object-cover"
          />
        </div>
      </section>

      {/* Termine und Buchung */}
      <section id="buchung" className={`relative bg-black py-14 lg:py-20 ${ZIEL}`}>
        <div className="stage-container">
          <h2 className={`${H2} text-white`}>{t.booking.title}</h2>
          <p className="mt-4 mb-10 max-w-[40rem] text-lg text-white/85">
            {buchung ? t.booking.text : t.booking.byMail}{' '}
            {!buchung && (
              <a href="mailto:info@pepe-dome.de" className="font-bold text-white underline underline-offset-4">
                info@pepe-dome.de
              </a>
            )}
          </p>
          {buchung && (
            <KursplanAufSeite
              lang={lang}
              wochenVoraus={buchung.regeln.wochenVoraus}
              partner={partnerTermine(programm)}
            />
          )}
        </div>
      </section>

      {/* Preise */}
      {buchung && buchung.preise.length > 0 && (
        <section id="preise" className={`relative bg-[#0162b6] py-14 text-white lg:py-20 ${ZIEL}`}>
          <div className="stage-container">
            <h2 className={`${H2} mb-10 text-white`}>{t.prices.title}</h2>
            <Preise lang={lang} preise={buchung.preise} t={t.prices} />
            <p className="mt-10 mb-6 max-w-[40rem]">{t.prices.note}</p>
            <Link href={href('/konto')} className={KNOPF_HELL}>
              {t.prices.cta}
            </Link>
          </div>
        </section>
      )}

      {/* Kurse kennenlernen */}
      <section id="kursprogramm" className={`relative bg-black py-14 lg:py-20 ${ZIEL}`}>
        <div className="stage-container">
          <h2 className={`${H2} mb-8 text-white`}>{t.schedule.title}</h2>
          <CourseScheduleGrid programm={programm} lang={lang} mitWochenplan={!buchung} />
        </div>
      </section>

      {/* Für Profis */}
      <section
        id="profis"
        className={`relative bg-[#f7cf78] text-[#0b1b2b] lg:grid lg:min-h-[32rem] lg:grid-cols-2 ${ZIEL}`}
      >
        <div className="relative aspect-[16/11] lg:aspect-auto">
          <Image
            src="/images/shows/jonas-acrobatics.jpg"
            alt={t.pro.imageAlt}
            fill
            sizes="(max-width: 1023px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
        <div className="px-6 py-12 lg:flex lg:max-w-[40rem] lg:flex-col lg:justify-center lg:px-16 lg:py-20">
          <h2 className={`${H2} text-[#0b1b2b]`}>{t.pro.title}</h2>
          <p className="mt-5 mb-0 text-lg">{t.pro.text}</p>
          <p className="mt-3 mb-7">{t.pro.how}</p>
          <Link href={`${href('/contact')}?betreff=Profitraining`} className={`${KNOPF_DUNKEL} self-start`}>
            {t.pro.cta}
          </Link>
        </div>
      </section>

      {/* Gut zu wissen */}
      <section className="relative bg-[#f2f5f8] py-14 text-[#0b1b2b] lg:py-20">
        <div className="stage-container">
          <h2 className={`${H2} mb-8 text-[#0b1b2b]`}>{t.info.title}</h2>
          <dl className="m-0 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {t.info.items.map((punkt) => (
              <div key={punkt.title} className="border-t-2 border-current/20 pt-4">
                <dt className="text-xl font-bold">{punkt.title}</dt>
                <dd className="mt-1 mb-0 ml-0">{punkt.text}</dd>
              </div>
            ))}
            <div className="border-t-2 border-current/20 pt-4">
              <dt className="text-xl font-bold">{t.info.partner.title}</dt>
              <dd className="mt-1 mb-0 ml-0">
                {t.info.partner.text}{' '}
                <a
                  href={AIRCROBATIC.uebersicht}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#0162b6] underline underline-offset-4 hover:text-[#0b1b2b]"
                >
                  {t.info.partner.link} <span aria-hidden="true">↗</span>
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </>
  )
}
