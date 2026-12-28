/**
 * Café Page — localized (DE / EN)
 *
 * Eigene Seite für das Café am Pepe Dome. Lädt Texte aus dem Dictionary
 * (cafe-Block). Die Gäste-Bewertungen kommen aus cafe.reviews.items —
 * die Sektion erscheint erst, sobald echte Zitate dort stehen.
 */

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { Button } from '@/components/ui/Button'
import CafeReviewsSlider from '@/components/custom/CafeReviewsSlider'
import Directions from '@/components/custom/Directions'
import { isLocale, localizedHref, type Locale } from '@/i18n/config'
import { getDictionary } from '@/i18n/get-dictionary'
import { pageMetadata } from '@/lib/seo'
import { spielpauseAktiv } from '@/lib/spielpause'

// Die Öffnungszeiten hängen am Datum der Spielpause. Ohne diese Zeile bliebe
// der Stand des letzten Builds stehen, auch nach dem Ende der Pause.
export const revalidate = 3600

const MAPS_URL =
  'https://www.google.com/maps/search/?api=1&query=Pepe+Dome+Theatron+im+Ostpark+M%C3%BCnchen'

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
    path: '/cafe',
    title: dict.cafe.meta.title,
    description: dict.cafe.meta.description,
  })
}

export default async function CafePage({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang)) notFound()
  const lang: Locale = rawLang
  const dict = await getDictionary(lang)
  const t = dict.cafe
  const pause = spielpauseAktiv()
  const zeit = pause ? dict.spielpause.cafeTime : t.hours.time
  const reviewsWord = lang === 'en' ? 'reviews on Google' : 'Bewertungen bei Google'

  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      {/* ── HERO ── */}
      <section className="relative h-[60vh] min-h-[440px] max-h-[680px] overflow-hidden">
        <Image
          src="/images/cafe/cafe-hero.webp"
          alt={t.hero.title}
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--pepe-black)] via-[var(--pepe-black)]/40 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 z-10 pb-10 pt-24 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
          <div className="stage-container">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-widest bg-[var(--pepe-gold)]/20 text-[var(--pepe-accent-text)] border border-[var(--pepe-gold)]/40 mb-4 backdrop-blur-sm">
              Café
            </span>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-[var(--pepe-white)] leading-tight [text-shadow:0_2px_16px_rgba(0,0,0,0.7)]">
              {t.hero.title}
            </h1>
            <p className="mt-4 text-lg md:text-2xl text-[var(--pepe-gold-hover)] font-medium max-w-2xl [text-shadow:0_1px_8px_rgba(0,0,0,0.8)]">
              {t.hero.subtitle}
            </p>
            {/*
              Die Öffnungszeiten stehen schon hier oben, nicht erst in der
              Karte darunter. Auf dem Handy lag die Karte einen ganzen
              Bildschirm tiefer. Wer wissen will, ob er heute einen Kaffee
              bekommt, sah zuerst ein Sommerbild mit Liegestühlen und musste
              scrollen, um zu erfahren, dass im Winter nur an Showtagen offen
              ist.

              Bewusst der gepflegte Text und keine Anzeige "jetzt geöffnet":
              Die Zeiten hängen an der Saison und an den Showtagen. Eine
              errechnete Ampel wäre genau dann falsch, wenn sich jemand auf
              sie verlässt.
            */}
            <p className="mt-5 inline-flex max-w-full flex-wrap items-baseline gap-x-2 gap-y-1 rounded-2xl border border-white/25 bg-black/50 px-4 py-2.5 text-sm md:text-base text-[var(--pepe-white)] backdrop-blur-sm">
              <span className="text-[var(--pepe-t64)]">{pause ? dict.spielpause.cafeLabel : t.hours.daysLabel}:</span>
              <span className="font-semibold">
                {!pause && `${t.hours.days}, `}
                {zeit}
              </span>
            </p>
          </div>
        </div>
      </section>

      {/* ── INTRO + ÖFFNUNGSZEITEN ── */}
      <section className="py-16 md:py-24">
        <div className="stage-container">
          <div className="grid lg:grid-cols-[1fr_360px] gap-12 lg:gap-16 items-start">
            <div>
              <h2 className="text-3xl md:text-4xl font-bold text-[var(--pepe-white)] mb-6">
                {t.intro.title}
              </h2>
              <p className="text-lg text-[var(--pepe-t80)] leading-relaxed">
                {t.intro.text}
              </p>

              {/* Google-Review-Slider — nutzt den Freiraum unter dem Intro-Text */}
              <div className="mt-10">
                <CafeReviewsSlider
                  lang={lang}
                  title={t.reviews.title}
                  subtitle={t.reviews.subtitle}
                  viaLabel="via Google"
                  reviewsWord={reviewsWord}
                />
              </div>
            </div>

            {/* Öffnungszeiten-Karte */}
            <aside className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-7 md:p-8 lg:sticky lg:top-24">
              <h3 className="text-lg font-bold text-[var(--pepe-white)] mb-5 flex items-center gap-2">
                <span className="text-[var(--pepe-accent-text)]">🕐</span> {t.hours.title}
              </h3>
              <div className="mb-5">
                <div className="text-xs font-bold uppercase tracking-widest text-[var(--pepe-accent-text)] mb-1">
                  {pause ? dict.spielpause.cafeLabel : t.hours.daysLabel}
                </div>
                {!pause && <div className="text-[var(--pepe-white)] font-medium">{t.hours.days}</div>}
                <div className={`${pause ? 'text-lg' : 'text-2xl'} font-bold text-[var(--pepe-white)] tabular-nums mt-1`}>
                  {zeit}
                </div>
              </div>
              <p className="text-sm text-[var(--pepe-t80)] leading-relaxed mb-6 pb-6 border-b border-[var(--pepe-line)]">
                {pause ? dict.spielpause.cafeNote : t.hours.note}
              </p>
              <div className="text-xs font-bold uppercase tracking-widest text-[var(--pepe-accent-text)] mb-2">
                {t.hours.addressLabel}
              </div>
              <p className="text-sm text-[var(--pepe-t80)] leading-relaxed">
                {t.hours.address}
                <br />
                {t.hours.transport}
              </p>
              <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="inline-block mt-5">
                <Button variant="secondary" size="sm">{t.hours.directions}</Button>
              </a>
            </aside>
          </div>
        </div>
      </section>

      {/* ── ANREISE ── */}
      <section id="anfahrt" className="py-16 md:py-24 bg-[var(--pepe-ink)]/40 scroll-mt-24">
        <div className="stage-container">
          <h2 className="text-3xl md:text-4xl font-bold text-[var(--pepe-white)] mb-4">
            {dict.anreise.title}
          </h2>
          <Directions t={dict.anreise} />

          <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="inline-block mt-8">
            <Button variant="secondary" size="md">{t.hours.directions}</Button>
          </a>
        </div>
      </section>

      {/* ── ATMOSPHÄRE ── */}
      <section className="py-16 md:py-24">
        <div className="stage-container">
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div className="relative h-80 lg:h-[520px] rounded-2xl overflow-hidden bg-[var(--pepe-surface)] order-1 lg:order-2">
              <Image
                src="/images/cafe/cafe-atmosphere-1.webp"
                alt={t.atmosphere.title}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
            <div className="order-2 lg:order-1">
              <h2 className="text-3xl md:text-4xl font-bold text-[var(--pepe-white)] mb-6">
                {t.atmosphere.title}
              </h2>
              <p className="text-lg text-[var(--pepe-t80)] leading-relaxed mb-8">
                {t.atmosphere.text}
              </p>
              <div className="flex items-center gap-4">
                <div className="relative w-14 h-14 rounded-full overflow-hidden flex-shrink-0 bg-[var(--pepe-surface)] border border-[var(--pepe-line)]">
                  <Image
                    src="/images/cafe/cafe-barista.webp"
                    alt={t.atmosphere.baristaNote}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                </div>
                <p className="text-sm text-[var(--pepe-t64)]">{t.atmosphere.baristaNote}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-20 md:py-28 bg-gradient-to-b from-[var(--pepe-ink)] to-[var(--pepe-black)]">
        <div className="stage-container">
          <div className="max-w-2xl mx-auto text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-[var(--pepe-white)] mb-5">
              {t.cta.title}
            </h2>
            <p className="text-[var(--pepe-t80)] text-lg mb-10">{t.cta.text}</p>
            <div className="flex flex-wrap justify-center gap-4">
              <Link href={localizedHref(lang, '/events')}>
                <Button variant="primary" size="lg">{t.cta.events}</Button>
              </Link>
              <a href={MAPS_URL} target="_blank" rel="noopener noreferrer">
                <Button variant="secondary" size="lg">{t.cta.directions}</Button>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
