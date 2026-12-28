'use client'

/**
 * EventsListingClient — interaktiver Event-Kalender (Client Component).
 *
 * Erhält das geladene Dictionary + die aktuelle Locale per Props, damit
 * alle Texte (Hero, Empty-State, Pagination, …) ohne i18next-Hook
 * lokalisiert werden können.
 */

import { useState, useEffect, useMemo, useRef } from 'react'
import EventCard from '@/components/custom/EventCard'
import HeroSection from '@/components/custom/HeroSection'
import SpielpauseHinweis from '@/components/custom/SpielpauseHinweis'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'
import { nachbarMonate, naechsterMonatNach, zwoelfMonateAb, type TerminMonat } from '@/lib/termin-monate'
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon } from 'lucide-react'
import { localizedHref, type Locale } from '@/i18n/config'
import { formatEventDateRange, laeuftNoch, tagesbeginn } from '@/lib/event-window'
import type { Dictionary } from '@/i18n/get-dictionary'

type EventData = {
  id: string
  slug: string
  title: string
  subtitle: string | null
  description: string
  date: string
  endDate: string | null
  time: string | null
  location: string
  category: string
  ticketUrl: string | null
  price: string | null
  trailerUrl: string | null
  imageUrl: string | null
  featured: boolean
  soldOut?: boolean
  highlights: string[]
}

const ITEMS_PER_PAGE = 9

export default function EventsListingClient({
  lang,
  dict,
  initialMonth,
  initialEvents,
  terminMonate,
  spielpause = false,
}: {
  lang: Locale
  dict: Dictionary
  /**
   * Monat, den der Server ausgewählt und geladen hat. Fehlt er, holt die
   * Komponente sich alles selbst. Das ist die Rückfallebene für den Fall, dass
   * die Datenbank beim Rendern der Seite nicht erreichbar war.
   */
  initialMonth?: { year: number; month: number } | null
  initialEvents?: EventData[] | null
  /** Monate mit kommenden Terminen, aufsteigend. Siehe src/lib/termin-monate.ts. */
  terminMonate?: TerminMonat[]
  /** Hinweis auf die Spielpause zeigen. Das entscheidet der Server. */
  spielpause?: boolean
}) {
  const t = dict.events
  const dateLocale = lang === 'en' ? 'en-US' : 'de-DE'

  const now = new Date()
  const [events, setEvents] = useState<EventData[]>(initialEvents ?? [])
  const [loading, setLoading] = useState(!initialMonth)
  const [year, setYear] = useState(initialMonth?.year ?? now.getFullYear())
  const [month, setMonth] = useState(initialMonth?.month ?? now.getMonth() + 1)
  const [initialized, setInitialized] = useState(Boolean(initialMonth))
  /**
   * Welcher Monat schon im Zustand liegt.
   *
   * Der vom Server gelieferte Monat darf beim ersten Rendern nicht noch einmal
   * abgerufen werden, sonst wäre die Ersparnis wieder weg. Beim Blättern und
   * beim späteren Zurückblättern wird dagegen frisch geladen, Termine ändern
   * sich.
   */
  const geladenerMonat = useRef<string | null>(
    initialMonth ? `${initialMonth.year}-${initialMonth.month}` : null
  )
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [showPast] = useState(false)
  const [visibleCount, setVisibleCount] = useState(ITEMS_PER_PAGE)
  const [showStickyNav, setShowStickyNav] = useState(false)
  const monthNavRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Hat der Server den Monat schon bestimmt, ist hier nichts zu tun.
    if (initialMonth) return

    async function initMonth() {
      try {
        const res = await fetch('/api/events/next-available')
        if (res.ok) {
          const { year: y, month: m } = await res.json()
          setYear(y)
          setMonth(m)
        }
      } catch {
        // keep defaults
      } finally {
        setInitialized(true)
      }
    }
    initMonth()
  }, [initialMonth])

  useEffect(() => {
    const el = monthNavRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => setShowStickyNav(!entry.isIntersecting),
      { threshold: 0 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!initialized) return

    const schluessel = `${year}-${month}`
    if (geladenerMonat.current === schluessel) return

    async function fetchEvents() {
      setLoading(true)
      try {
        const res = await fetch(`/api/events?year=${year}&month=${month}&locale=${lang}`)
        if (res.ok) {
          const data = await res.json()
          setEvents(data)
          geladenerMonat.current = schluessel
        }
      } catch (error) {
        console.error('Failed to fetch events:', error)
      } finally {
        setLoading(false)
      }
    }
    fetchEvents()
  }, [year, month, lang, initialized])

  const filteredEvents = useMemo(() => {
    let filtered = events
    if (selectedCategory !== 'all') {
      filtered = filtered.filter((e) => e.category.toUpperCase() === selectedCategory)
    }
    // Der Server liefert den Monat schon passend, dieser Filter blendet nur
    // noch die vergangenen aus. Er muss dieselbe Regel benutzen, sonst wirft
    // er einen laufenden mehrtägigen Termin gleich wieder raus.
    const today = tagesbeginn()
    if (!showPast) {
      filtered = filtered.filter((e) => laeuftNoch(e, today))
    }
    return filtered
  }, [events, selectedCategory, showPast])

  const displayedEvents = filteredEvents.slice(0, visibleCount)
  const hasMore = visibleCount < filteredEvents.length

  const monthName = new Date(year, month - 1).toLocaleDateString(dateLocale, {
    month: 'long',
    year: 'numeric',
  })

  const goToMonth = (ziel: TerminMonat) => {
    setYear(ziel.year); setMonth(ziel.month)
    setVisibleCount(ITEMS_PER_PAGE)
  }

  /**
   * Die Schnellwahl zeigt nur Monate, in denen etwas stattfindet, mit Jahr.
   *
   * Vorher standen dort die zwölf Monate des angezeigten Jahres. Im Dezember
   * 2026 führte "Jan" deshalb in den Januar 2026, also in die Vergangenheit,
   * und dort stand "Keine Events gefunden". Ohne Liste vom Server bleibt die
   * Rückfallebene: zwölf Monate ab jetzt, jeder im richtigen Jahr.
   */
  const schnellwahl: TerminMonat[] = terminMonate?.length
    ? terminMonate
    : zwoelfMonateAb({ year: now.getFullYear(), month: now.getMonth() + 1 })
  const sprungziel = terminMonate?.length
    ? naechsterMonatNach(terminMonate, { year, month })
    : null
  const { davor, danach } = nachbarMonate(schnellwahl, { year, month })
  const monatsText = (m: TerminMonat) =>
    new Date(m.year, m.month - 1).toLocaleDateString(dateLocale, { month: 'long', year: 'numeric' })
  /** Beide Pfeilpaare, das klebende oben und das über der Liste, tun dasselbe. */
  const pfeil = (ziel: TerminMonat | null, label: string) => ({
    onClick: () => ziel && goToMonth(ziel),
    disabled: !ziel,
    'aria-label': ziel ? `${label}: ${monatsText(ziel)}` : label,
  })
  const loadMore = () => setVisibleCount((p) => p + ITEMS_PER_PAGE)

  const eventLabel = (count: number) =>
    count === 1 ? t.listing.eventSingular : t.listing.eventPlural

  const eventsBaseHref = localizedHref(lang, '/events')

  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      {/* Hero Section */}
      <HeroSection
        title={t.hero.title}
        subtitle={t.hero.subtitle}
        size="sm"
        dotCloudIcon="events"
        compact
      />

      {/* Sticky Month Navigation
          top-20 = 80px = Höhe der Navbar (.nav in components.css). Stand vorher
          auf top-16 (64px) und lag damit 16px unter der Navbar, die auf Mobile
          genau den Monatsnamen verdeckte. */}
      <div
        className={cn(
          'fixed top-20 left-0 right-0 z-40 transition-all duration-300',
          showStickyNav
            ? 'translate-y-0 opacity-100'
            : '-translate-y-full opacity-0 pointer-events-none'
        )}
      >
        <div className="bg-[var(--pepe-black)]/90 backdrop-blur-lg border-b border-[var(--pepe-line)]">
          {/* Der Monatsname stand hier zweimal: einmal als Label links, einmal
              zwischen den Pfeilen. Auf 360px Breite passte "September 2026" plus
              Event-Zahl plus dieselbe Angabe erneut nicht in eine Zeile. Jetzt
              steht er einmal links; die Pfeile brauchen kein eigenes Label. */}
          <div className="stage-container flex items-center justify-between gap-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <CalendarIcon className="h-4 w-4 flex-shrink-0 text-[var(--pepe-accent-text)]" />
              <span className="truncate text-sm md:text-base font-bold text-[var(--pepe-white)] capitalize">
                {monthName}
              </span>
              <span className="flex-shrink-0 text-xs text-[var(--pepe-t64)] tabular-nums">
                {!loading && `${filteredEvents.length} ${eventLabel(filteredEvents.length)}`}
              </span>
            </div>
            {/* h-11 w-11 = 44px, die kleinste zuverlässig treffbare Fläche auf
                einem Touchscreen. Vorher 32px. */}
            <div className="flex flex-shrink-0 items-center gap-1">
              <button
                type="button"
                {...pfeil(davor, t.listing.previousMonth)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--pepe-ink)] border border-[var(--pepe-line)] text-[var(--pepe-t80)] hover:border-[var(--pepe-gold)] hover:text-[var(--pepe-accent-text)] disabled:pointer-events-none disabled:opacity-35 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pepe-gold)]"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                {...pfeil(danach, t.listing.nextMonth)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--pepe-ink)] border border-[var(--pepe-line)] text-[var(--pepe-t80)] hover:border-[var(--pepe-gold)] hover:text-[var(--pepe-accent-text)] disabled:pointer-events-none disabled:opacity-35 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pepe-gold)]"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Events + Monatsfilter */}
      {/*
        Auf dem Handy eine Zeile statt eines Kastens.

        Vorher stapelten sich Monat, Zähler und Pfeile untereinander in einer
        Box mit 32 Pixel Innenabstand und 64 Pixel Abstand nach unten. Zusammen
        mit dem Seitenkopf war der erste Bildschirm damit voll, und vom ersten
        Termin ragte nur der obere Bildrand herein. Wer die Seite öffnet, will
        aber Termine sehen. Barbican, Muffatwerk und Chamäleon Berlin setzen
        über den ersten Termin deshalb gar keine Einleitung.

        Jetzt steht links der Monat mit Zähler, rechts die Pfeile, und der
        erste Termin beginnt in der oberen Bildschirmhälfte. Ab sm bleibt die
        Box, wie sie war.
      */}
      <div className="stage-container py-4 sm:py-10">
        {spielpause && <SpielpauseHinweis lang={lang} dict={dict} className="mb-4 sm:mb-6" />}
        <div ref={monthNavRef} className="flex flex-row items-center justify-between gap-4 sm:gap-8 mb-6 sm:mb-8 p-4 sm:px-8 sm:py-6 bg-[var(--pepe-ink)]/40 backdrop-blur-md rounded-2xl sm:rounded-3xl border border-[var(--pepe-line)] shadow-xl">
          <div className="min-w-0 text-left">
            <div className="flex items-center gap-2 sm:gap-3 sm:mb-2 justify-start">
              {/* Das Symbol fällt auf dem Handy weg: neben den Pfeilen bleibt
                  sonst zu wenig Platz, und "September 2026" wurde abgeschnitten. */}
              <CalendarIcon className="hidden sm:block w-6 h-6 flex-shrink-0 text-[var(--pepe-accent-text)]" />
              <h2 className="text-lg leading-tight sm:text-2xl md:text-4xl font-bold text-[var(--pepe-white)] capitalize">
                {monthName}
              </h2>
            </div>
            <p className="text-[var(--pepe-t64)] text-sm sm:text-lg">
              {loading
                ? t.listing.loading
                : `${filteredEvents.length} ${eventLabel(filteredEvents.length)} ${t.listing.inFocus}`}
            </p>
          </div>

          {/* Der Monatsname steht schon als Überschrift links daneben. Ihn hier
              zwischen den Pfeilen ein zweites Mal zu wiederholen half niemandem
              und drückte die Zeile auf kleinen Schirmen auseinander. Die Pfeile
              tragen jetzt ihre Beschriftung als aria-label, damit klar bleibt,
              was sie tun. */}
          <div className="flex flex-shrink-0 items-center gap-2 sm:gap-4">
            <Button
              variant="secondary"
              size="icon"
              {...pfeil(davor, t.listing.previousMonth)}
              className="rounded-full w-11 h-11 sm:w-12 sm:h-12"
            >
              <ChevronLeft className="w-6 h-6" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              {...pfeil(danach, t.listing.nextMonth)}
              className="rounded-full w-11 h-11 sm:w-12 sm:h-12"
            >
              <ChevronRight className="w-6 h-6" />
            </Button>
          </div>
        </div>

        {/* Events Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-6xl mx-auto">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-xl overflow-hidden animate-pulse"
              >
                <div className="h-48 bg-[var(--pepe-surface)]" />
                <div className="p-6 space-y-3">
                  <div className="h-4 bg-[var(--pepe-surface)] rounded w-1/4" />
                  <div className="h-6 bg-[var(--pepe-surface)] rounded w-3/4" />
                  <div className="h-4 bg-[var(--pepe-surface)] rounded w-full" />
                  <div className="h-4 bg-[var(--pepe-surface)] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : displayedEvents.length > 0 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 max-w-6xl mx-auto">
              {displayedEvents.map((event) => (
                <EventCard
                  key={event.id}
                  title={event.title}
                  description={event.description}
                  date={formatEventDateRange(event, dateLocale)}
                  time={event.time}
                  category={event.category}
                  image={event.imageUrl || undefined}
                  price={event.price}
                  freeEntryLabel={t.freeBadge}
                  soldOut={event.soldOut}
                  soldOutLabel={t.soldOutBadge}
                  trailer={{
                    url: event.trailerUrl,
                    labels: t.trailer,
                    privacyHref: localizedHref(lang, '/datenschutz'),
                  }}
                  href={`${eventsBaseHref}/${event.slug}`}
                />
              ))}
            </div>

            {hasMore && (
              <div className="text-center mt-12">
                <Button variant="secondary" size="lg" onClick={loadMore}>
                  {t.listing.loadMore} ({filteredEvents.length - visibleCount} {t.listing.remaining})
                </Button>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-20 bg-[var(--pepe-ink)] rounded-2xl border border-[var(--pepe-line)]">
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-[var(--pepe-gold)]/10 flex items-center justify-center">
              <span className="text-[var(--pepe-accent-text)] text-4xl">&#128197;</span>
            </div>
            <h3 className="text-xl font-bold text-[var(--pepe-white)] mb-3">
              {t.listing.emptyTitle}
            </h3>
            {sprungziel && (
              <p className="text-[var(--pepe-t64)] text-lg mb-8 max-w-md mx-auto">
                {t.listing.emptyText}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              {sprungziel && (
                <Button variant="primary" onClick={() => goToMonth(sprungziel)}>
                  {t.listing.jumpTo}{' '}
                  {new Date(sprungziel.year, sprungziel.month - 1).toLocaleDateString(dateLocale, {
                    month: 'long',
                    year: 'numeric',
                  })}
                </Button>
              )}
              {selectedCategory !== 'all' && (
                <Button variant="secondary" onClick={() => setSelectedCategory('all')}>
                  {t.listing.allCategories}
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Monats-Schnellwahl */}
        <div className="mt-16 flex flex-col items-center gap-4">
          <p className="text-sm text-[var(--pepe-t64)] font-medium">{t.listing.monthQuickSelect}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {schnellwahl.map((m) => {
              const label = new Date(m.year, m.month - 1).toLocaleDateString(dateLocale, {
                month: 'short',
                year: 'numeric',
              })
              const isActive = m.month === month && m.year === year
              return (
                <button
                  key={`${m.year}-${m.month}`}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    goToMonth(m)
                    window.scrollTo({ top: 0, behavior: 'smooth' })
                  }}
                  className={cn(
                    'min-h-11 px-4 py-2 rounded-full text-sm font-semibold transition-all duration-300 border',
                    isActive
                      ? 'bg-[var(--pepe-gold)] text-white border-[var(--pepe-gold)] shadow-[0_0_12px_var(--pepe-gold-glow)]'
                      : 'bg-[var(--pepe-ink)]/80 text-[var(--pepe-t80)] border-[var(--pepe-line)] hover:border-[var(--pepe-gold)]/60 hover:text-[var(--pepe-accent-text)]'
                  )}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Programm Section */}
      <section className="py-12 md:py-16 bg-[var(--pepe-black)]">
        <div className="stage-container">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-4 text-center">
              {t.programme.title}
            </h2>
            <p className="text-lg text-[var(--pepe-t80)] leading-relaxed text-center">
              {t.programme.text}
            </p>
          </div>
        </div>
      </section>

      {/* Geplante Projekte */}
      <section className="py-16 md:py-24 bg-gradient-to-b from-[var(--pepe-black)] via-[var(--pepe-ink)]/30 to-[var(--pepe-black)]">
        <div className="stage-container">
          <div className="max-w-5xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-12 text-center">
              {t.planned.title}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                { href: 'https://www.danimisima.de/',         host: 'danimisima.de',       ...t.planned.items.danielaJakob },
                { href: 'https://zeitfuerzirkus.de/',         host: 'zeitfuerzirkus.de',   ...t.planned.items.zeitFuer },
              ].map((p, i) => (
                <a
                  key={i}
                  href={p.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-xl p-6 hover:border-[var(--pepe-gold)] hover:shadow-[0_8px_24px_rgba(0,0,0,0.35),0_0_8px_var(--pepe-gold-glow)] transition-all duration-300 ease-out group"
                >
                  <h3 className="text-lg font-bold text-[var(--pepe-white)] mb-2 group-hover:text-[var(--pepe-accent-text)] transition-colors">
                    {p.title}
                  </h3>
                  {p.sub && (
                    <p className="text-sm text-[var(--pepe-t64)] mb-3">{p.sub}</p>
                  )}
                  <p className="text-xs text-[var(--pepe-t48)]">{p.host}</p>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
