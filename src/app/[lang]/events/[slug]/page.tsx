/**
 * Event Detail Page — localized (DE / EN)
 *
 * Server Component mit dynamischen Metadaten. Event-Daten kommen aus
 * der DB (sind aktuell nur auf Deutsch); UI-Chrome ist lokalisiert.
 */

import { cache } from 'react'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getEventBySlug, getUpcomingEvents, getRecentArticles, ohneErsatzdaten } from '@/lib/db-data'
import { Button } from '@/components/ui/Button'
import EventCard from '@/components/custom/EventCard'
import { MarkdownText } from '@/components/ui/MarkdownText'
import NewsCard from '@/components/custom/NewsCard'
import SignupForm from '@/components/custom/SignupForm'
import { EventJsonLd, BreadcrumbJsonLd } from '@/components/seo/JsonLd'
import FreeEntryBadge from '@/components/events/FreeEntryBadge'
import { isFreeEntry } from '@/lib/event-price'
import { formatEventDateRange, laeuftNoch } from '@/lib/event-window'
import { parseTrailer } from '@/lib/event-trailer'
import TrailerPlayer from '@/components/events/TrailerPlayer'
import EventArtists from '@/components/events/EventArtists'
import { formatTimeRange } from '@/lib/event-time'
import TicketLink from '@/components/events/TicketLink'
import MobileTicketBar from '@/components/events/MobileTicketBar'
import EventViewTracker from '@/components/events/EventViewTracker'
import { istEigeneBuchung, isMailTicket } from '@/lib/ticket-url'
import { isLocale, localizedHref, type Locale } from '@/i18n/config'
import { getDictionary } from '@/i18n/get-dictionary'
import { metaDescription, pageMetadata } from '@/lib/seo'
import { cn } from '@/lib/utils'

const BASE_URL = 'https://www.pepe-dome.de'

/**
 * Zwischengespeichert, erzeugt beim ersten Aufruf.
 *
 * `generateStaticParams` gibt bewusst nichts zurück: Beim Build wird keine
 * einzelne Seite vorgerendert. Die leere Liste ist trotzdem nötig, ohne sie
 * rendert Next eine Route mit [slug] bei jedem Aufruf neu, egal was bei
 * `revalidate` steht.
 *
 * Eine Minute als Sicherheitsnetz, beim Speichern im Admin wird sofort
 * verworfen (src/lib/revalidate-content.ts). Das gilt auch für eine
 * gespeicherte 404: Wer einen Link aufruft, bevor veröffentlicht ist,
 * blockiert die Adresse höchstens für diese Minute.
 */
export const revalidate = 60

export function generateStaticParams() {
  return []
}

/**
 * Der Termin wird von generateMetadata und von der Seite gebraucht. `cache`
 * sorgt dafür, dass daraus eine Abfrage wird statt zwei. Ohne Ersatzdaten,
 * damit ein Datenbankfehler nicht als 404 im Zwischenspeicher landet.
 */
const ladeEvent = cache((slug: string, lang: Locale) =>
  ohneErsatzdaten(() => getEventBySlug(slug, lang))
)

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>
}): Promise<Metadata> {
  const { lang: rawLang, slug } = await params
  if (!isLocale(rawLang)) return {}
  const event = await ladeEvent(slug, rawLang)
  const dict = await getDictionary(rawLang)

  if (!event) {
    return { title: dict.events.detail.notFound }
  }

  const dateLocale = rawLang === 'en' ? 'en-US' : 'de-DE'
  const eventDate = new Date(event.date).toLocaleDateString(dateLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  // Kein "| Pepe Dome" mehr im Titel: das hängt die Vorlage im Root-Layout
  // ('%s | Pepe Dome') sowieso an. Vorher stand die Marke deshalb zweimal im
  // Tab und im Suchergebnis ("Schmucklos — 31. Juli 2026 | Pepe Dome | Pepe
  // Dome"), was zusätzlich Platz für den eigentlichen Titel wegnahm.
  //
  // Komma statt Gedankenstrich, wie in der gesamten sichtbaren Copy.
  const title = `${event.title}, ${eventDate}`
  const description = metaDescription(event.description)

  return pageMetadata({
    lang: rawLang,
    path: `/events/${event.slug}`,
    title,
    description,
    keywords: [event.category, 'Pepe Dome', 'München', event.title, 'Event', 'Zirkus'],
    images: event.imageUrl
      ? [{ url: event.imageUrl, width: 1200, height: 630, alt: event.title }]
      : undefined,
  })
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>
}) {
  const { lang: rawLang, slug } = await params
  if (!isLocale(rawLang)) notFound()
  const lang: Locale = rawLang
  const dict = await getDictionary(lang)
  const t = dict.events.detail
  const dateLocale = lang === 'en' ? 'en-US' : 'de-DE'

  const event = await ladeEvent(slug, lang)
  if (!event) notFound()

  const isFree = isFreeEntry(event.price)
  // "20:00 bis 22:00 Uhr" bzw. "20:00 Uhr" ohne Endzeit
  const timeLabel = formatTimeRange(event.time, event.endTime, lang)
  const trailer = parseTrailer(event.trailerUrl)

  const [upcomingEvents, recentArticles] = await ohneErsatzdaten(() =>
    Promise.all([
      getUpcomingEvents(lang),
      getRecentArticles(3, lang),
    ])
  )

  const similarEvents = upcomingEvents
    .filter((e) => e.category === event.category && e.id !== event.id)
    .slice(0, 3)

  const eventDate = new Date(event.date)
  const formattedDate = eventDate.toLocaleDateString(dateLocale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  /**
   * Termin, Uhrzeit und Preis für den Kopf der Seite.
   *
   * Vorher standen dort nur Kategorie, Titel und Untertitel. Wann die Show
   * ist und was sie kostet, erfuhr man erst in der Infokarte, und die liegt
   * auf dem Handy unter dem gesamten Inhalt. Genau diese drei Angaben
   * entscheiden aber, ob jemand weiterliest. Die grossen Häuser setzen sie
   * deshalb direkt an den Titel (Barbican: "Sat 31 Oct 2026" unter der
   * Überschrift, Chamäleon Berlin: Datum und Ticket-Knopf vor dem Text).
   *
   * Mit Wochentag: "Fr., 27. Nov. 2026" beantwortet die erste Rückfrage
   * gleich mit. Bei mehrtägigen Terminen lässt formatEventDateRange ihn weg.
   */
  const heroDate = formatEventDateRange(event, dateLocale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const startTime = formatTimeRange(event.time, null, lang)
  // Für die Ticket-Leiste auf dem Handy: ohne Jahr, die Zeile ist schmal.
  const barWhen = [
    formatEventDateRange(event, dateLocale, { weekday: 'short', day: 'numeric', month: 'short' }),
    startTime,
  ]
    .filter(Boolean)
    .join(' · ')
  // Dieselbe Bedingung wie beim Knopf in der Infokarte, dazu: nicht für
  // Termine, die vorbei sind. Eine Kaufleiste unter einer Show von gestern
  // führt nur in einen Shop, der nichts mehr verkauft.
  const showTicketBar = Boolean(event.ticketUrl) && !event.soldOut && laeuftNoch(event)

  const ticketText = (url: string) =>
    isMailTicket(url) ? t.registerMail : istEigeneBuchung(url) ? t.bookPlace : t.ticketsBuy

  const homeHref = localizedHref(lang, '/')
  const eventsHref = localizedHref(lang, '/events')
  const newsHref = localizedHref(lang, '/news')
  const contactHref = localizedHref(lang, '/contact')
  const privacyHref = localizedHref(lang, '/datenschutz')

  return (
    <div className={cn('min-h-screen bg-[var(--pepe-black)]', showTicketBar && 'pb-20 lg:pb-0')}>
      {showTicketBar && event.ticketUrl && (
        <MobileTicketBar
          ticketUrl={event.ticketUrl}
          eventTitle={event.title}
          eventSlug={event.slug}
          price={isFree ? null : event.price}
          when={barWhen}
          lang={lang}
          label={ticketText(event.ticketUrl)}
          targetId="tickets"
        />
      )}
      {/* Baut die Retargeting-Zielgruppe auf, siehe src/lib/tracking.ts */}
      <EventViewTracker title={event.title} slug={event.slug} category={event.category} />

      {/* JSON-LD */}
      <EventJsonLd
        name={event.title}
        description={event.description}
        startDate={event.date}
        endDate={event.endDate}
        time={event.time}
        endTime={event.endTime}
        location={event.location}
        image={event.imageUrl}
        url={`/${lang}/events/${event.slug}`}
        price={event.price}
        ticketUrl={event.ticketUrl}
        soldOut={event.soldOut}
        category={event.category}
        lang={lang}
      />
      <BreadcrumbJsonLd
        items={[
          { name: t.breadcrumbHome, url: `/${lang}` },
          { name: t.breadcrumbEvents, url: `/${lang}/events` },
          { name: event.title, url: `/${lang}/events/${event.slug}` },
        ]}
      />

      {/* Hero Image */}
      <section className="relative h-[50vh] min-h-[400px] max-h-[600px] overflow-hidden">
        {event.imageUrl ? (
          <>
            <Image
              src={event.imageUrl}
              alt={event.title}
              fill
              className="object-cover"
              priority
              sizes="100vw"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--pepe-black)] via-[var(--pepe-black)]/60 to-transparent" />
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--pepe-black)] to-[var(--pepe-ink)]" />
        )}

        <nav className="absolute top-8 left-0 right-0 z-10" aria-label="Breadcrumb">
          <div className="stage-container">
            <ol className="inline-flex items-center gap-2 text-sm list-none m-0 px-4 py-2 rounded-full bg-black/50 backdrop-blur-md border border-white/10 max-w-full">
              <li className="m-0"><Link href={homeHref} className="text-white/70 hover:text-white transition-colors">{t.breadcrumbHome}</Link></li>
              <li className="m-0 text-white/40" aria-hidden="true">/</li>
              <li className="m-0"><Link href={eventsHref} className="text-white/70 hover:text-white transition-colors">{t.breadcrumbEvents}</Link></li>
              <li className="m-0 text-white/40" aria-hidden="true">/</li>
              <li className="m-0 text-white font-medium truncate max-w-[200px]">{event.title}</li>
            </ol>
          </div>
        </nav>

        <div className="absolute bottom-0 left-0 right-0 z-10 pb-8 pt-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
          <div className="stage-container">
            {/* Kategorie und Gratis-Sticker in einer Zeile: der Preis ist eine
                Entscheidungsinformation und gehört über die erste Bildschirmkante,
                nicht nur in die Sidebar weiter unten. */}
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide bg-[var(--pepe-gold)]/20 text-[var(--pepe-accent-text)] border border-[var(--pepe-gold)]/40">
                {event.category}
              </span>
              {isFree && <FreeEntryBadge label={dict.events.freeBadge} size="lg" />}
            </div>
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-[var(--pepe-white)] mb-2 leading-tight [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
              {event.title}
            </h1>
            {event.subtitle && (
              <p className="text-xl text-[var(--pepe-gold-hover)] font-medium [text-shadow:0_1px_3px_rgba(0,0,0,0.9),0_2px_12px_rgba(0,0,0,0.7)]">{event.subtitle}</p>
            )}
            {/* Datum und Uhrzeit bleiben zusammen in einer Zeile. Der Preis
                steht als eigenes Stück daneben und rutscht auf schmalen
                Schirmen geschlossen darunter, ohne dass ein Trennpunkt am
                Zeilenende hängen bleibt. */}
            <p className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-base md:text-lg font-semibold text-[var(--pepe-white)] [text-shadow:0_1px_3px_rgba(0,0,0,0.95)]">
              <span className="whitespace-nowrap">
                {heroDate}
                {startTime && (
                  <>
                    <span aria-hidden="true" className="mx-2 text-white/40">·</span>
                    {startTime}
                  </>
                )}
              </span>
              {event.soldOut ? (
                <span className="text-[var(--pepe-t80)]">{t.ticketsSoldOut}</span>
              ) : (
                event.price &&
                !isFree && <span className="text-[var(--pepe-accent-text)]">{event.price}</span>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Main */}
      <div className="stage-container py-20 md:py-28">
        <div className="grid lg:grid-cols-[1fr_380px] gap-12 lg:gap-16">
          <div>
            {event.featured && (
              <div className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--pepe-gold)]/10 border border-[var(--pepe-gold)]/30 rounded-full mb-6">
                <span className="text-[var(--pepe-accent-text)] font-semibold">{t.highlight}</span>
              </div>
            )}

            {/* Der Trailer steht vor der Beschreibung. Wer auf einer
                Eventseite landet, will zuerst wissen, was da überhaupt
                passiert, und dreissig Sekunden Film beantworten das schneller
                als drei Absätze Text. Wer lieber liest, scrollt daran vorbei:
                geladen wird erst auf Klick. */}
            {trailer && (
              <section className="mb-10">
                <h2 className="text-xl font-bold text-[var(--pepe-white)] mb-4">
                  {t.trailerTitle}
                </h2>
                <TrailerPlayer
                  trailer={trailer}
                  poster={event.imageUrl}
                  title={event.title}
                  privacyHref={privacyHref}
                  labels={dict.events.trailer}
                />
              </section>
            )}

            <div className="prose prose-invert prose-lg max-w-none mb-8">
              <MarkdownText content={event.description} className="text-lg text-[var(--pepe-t80)] leading-relaxed space-y-4" />
            </div>

            {event.artists && event.artists.length > 0 && (
              <EventArtists artists={event.artists} labels={t.artists} />
            )}

            {event.highlights && event.highlights.length > 0 && (
              <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-xl p-6 mb-8">
                <h3 className="text-xl font-bold text-[var(--pepe-white)] mb-4">{t.highlights}</h3>
                <ul className="space-y-3">
                  {event.highlights.map((highlight, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <span className="text-[var(--pepe-accent-text)] mt-1">&#10003;</span>
                      <span className="text-[var(--pepe-t80)]">{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

          </div>

          {/* Sidebar.
              Spannt auf dem Desktop beide Zeilen, damit die Karte so lange
              mitscrollt wie bisher. Auf dem Handy steht sie jetzt vor der
              Newsletter-Anmeldung statt dahinter: erst wann, wo und was es
              kostet, dann die Bitte um die Mailadresse. */}
          <aside className="space-y-6 lg:row-span-2">
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-xl p-6 sticky top-24">
              <h3 className="text-lg font-bold text-[var(--pepe-white)] mb-6">{t.infoTitle}</h3>
              <div className="space-y-5 mb-6">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[var(--pepe-gold)]/10 flex items-center justify-center flex-shrink-0">
                    <span className="text-[var(--pepe-accent-text)]">📅</span>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--pepe-t48)] mb-1 uppercase tracking-wide">{t.infoDate}</div>
                    <div className="text-[var(--pepe-white)] font-medium">
                      {formattedDate}
                      {event.endDate && (
                        <span className="text-[var(--pepe-t64)]">
                          {' - '}{new Date(event.endDate).toLocaleDateString(dateLocale, { day: 'numeric', month: 'long', year: 'numeric' })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {timeLabel && (
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[var(--pepe-gold)]/10 flex items-center justify-center flex-shrink-0">
                      <span className="text-[var(--pepe-accent-text)]">&#128336;</span>
                    </div>
                    <div>
                      <div className="text-xs text-[var(--pepe-t48)] mb-1 uppercase tracking-wide">{t.infoTime}</div>
                      <div className="text-[var(--pepe-white)] font-medium">{timeLabel}</div>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[var(--pepe-gold)]/10 flex items-center justify-center flex-shrink-0">
                    <span className="text-[var(--pepe-accent-text)]">📍</span>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--pepe-t48)] mb-1 uppercase tracking-wide">{t.infoLocation}</div>
                    <div className="text-[var(--pepe-white)] font-medium">{event.location}</div>
                    {/* Nur bei Events am Dome: der Weg durch den Park ist nicht offensichtlich. */}
                    {/dome|ostpark|theatron/i.test(event.location ?? '') && (
                      <Link
                        href={`${contactHref}#anfahrt`}
                        className="inline-block py-1.5 text-sm text-[var(--pepe-accent-text)] hover:underline"
                      >
                        {dict.anreise.linkLabel}
                      </Link>
                    )}
                  </div>
                </div>
                {event.price && (
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        'w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0',
                        isFree ? 'bg-[var(--pepe-success-bg)]' : 'bg-[var(--pepe-gold)]/10'
                      )}
                    >
                      <span className={isFree ? 'text-[var(--pepe-success)]' : 'text-[var(--pepe-accent-text)]'}>
                        &#128176;
                      </span>
                    </div>
                    <div>
                      <div className="text-xs text-[var(--pepe-t48)] mb-1 uppercase tracking-wide">{t.infoPrice}</div>
                      <div
                        className={cn(
                          'font-bold text-lg',
                          isFree ? 'text-[var(--pepe-success)]' : 'text-[var(--pepe-accent-text)]'
                        )}
                      >
                        {event.price}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Die ID braucht die Ticket-Leiste auf dem Handy: sie blendet
                  sich aus, sobald dieser Knopf im Bild ist. */}
              <div id="tickets" className="scroll-mt-28">
              {event.soldOut ? (
                <Button variant="secondary" size="lg" className="w-full" disabled>
                  {t.ticketsSoldOut}
                </Button>
              ) : event.ticketUrl ? (
                <TicketLink
                  ticketUrl={event.ticketUrl}
                  eventTitle={event.title}
                  eventSlug={event.slug}
                  price={event.price}
                  className="block"
                  lang={lang}
                >
                  <Button variant="primary" size="lg" className="w-full">
                    {ticketText(event.ticketUrl)}
                  </Button>
                </TicketLink>
              ) : (
                <Button variant="secondary" size="lg" className="w-full" disabled>
                  {isFree ? t.ticketsFree : t.ticketsSoon}
                </Button>
              )}
              </div>

              <Link href={contactHref} className="block mt-3">
                <Button variant="ghost" size="md" className="w-full">{t.askQuestion}</Button>
              </Link>
            </div>
          </aside>

          <div className="pt-8 border-t border-[var(--pepe-line)]">
            <div className="max-w-xl">
              <h3 className="text-xl font-bold text-[var(--pepe-white)] mb-4">{t.stayInformed}</h3>
              <p className="text-[var(--pepe-t64)] mb-4">{t.stayInformedText}</p>
              <SignupForm variant="simple" lang={lang} source="event-detail" />
            </div>
          </div>
        </div>

        {similarEvents.length > 0 && (
          <section className="mt-16 pt-12 border-t border-[var(--pepe-line)]">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold text-[var(--pepe-white)]">{t.similar}</h2>
              <Link href={eventsHref}><Button variant="ghost" size="sm">{t.allEvents}</Button></Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {similarEvents.map((e) => (
                <EventCard
                  key={e.id}
                  title={e.title}
                  description={e.description}
                  date={formatEventDateRange(e, dateLocale)}
                  time={e.time}
                  category={e.category}
                  image={e.imageUrl || undefined}
                  price={e.price}
                  freeEntryLabel={dict.events.freeBadge}
                  soldOut={e.soldOut}
                  soldOutLabel={dict.events.soldOutBadge}
                  trailer={{
                    url: e.trailerUrl,
                    labels: dict.events.trailer,
                    privacyHref,
                  }}
                  href={`${eventsHref}/${e.slug}`}
                />
              ))}
            </div>
          </section>
        )}

        {recentArticles.length > 0 && (
          <section className="mt-16 pt-12 border-t border-[var(--pepe-line)]">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold text-[var(--pepe-white)]">{t.latestNews}</h2>
              <Link href={newsHref}><Button variant="ghost" size="sm">{t.allNews}</Button></Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {recentArticles.map((article) => (
                <NewsCard
                  key={article.id}
                  title={article.title}
                  excerpt={article.excerpt}
                  date={new Date(article.publishedAt).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })}
                  author={article.author}
                  category={article.category}
                  image={article.imageUrl || undefined}
                  href={`${newsHref}/${article.slug}`}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
