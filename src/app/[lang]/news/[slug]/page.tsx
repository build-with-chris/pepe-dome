/**
 * News Article Detail Page — localized (DE / EN)
 *
 * Artikel-Daten kommen aus der DB (zur Zeit nur Deutsch). UI-Chrome
 * (Breadcrumbs, Sidebar-Labels, Newsletter-Block, Related-Sektion)
 * ist lokalisiert.
 */

import { cache } from 'react'
import { notFound } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getArticleBySlug, getRecentArticles, getUpcomingEvents, ohneErsatzdaten } from '@/lib/db-data'
import { Button } from '@/components/ui/Button'
import EventCard from '@/components/custom/EventCard'
import NewsCard from '@/components/custom/NewsCard'
import ArticleContent from '@/components/custom/ArticleContent'
import SignupForm from '@/components/custom/SignupForm'
import ShareButtons from '@/components/custom/ShareButtons'
import { ArticleJsonLd, BreadcrumbJsonLd } from '@/components/seo/JsonLd'
import { isLocale, localizedHref, type Locale } from '@/i18n/config'
import { getDictionary } from '@/i18n/get-dictionary'
import { metaDescription, pageMetadata } from '@/lib/seo'
import { formatEventDateRange } from '@/lib/event-window'
import { ohneBildzeilen } from '@/lib/artikel-bild'

const BASE_URL = 'https://www.pepe-dome.de'

function getReadingTime(content: string): number {
  const wordsPerMinute = 200
  const wordCount = ohneBildzeilen(content).split(/\s+/).length
  return Math.ceil(wordCount / wordsPerMinute)
}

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

/** Eine Abfrage für Metadaten und Seite, ohne Ersatzdaten. Siehe events/[slug]. */
const ladeArtikel = cache((slug: string, lang: Locale) =>
  ohneErsatzdaten(() => getArticleBySlug(slug, lang))
)

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>
}): Promise<Metadata> {
  const { lang: rawLang, slug } = await params
  if (!isLocale(rawLang)) return {}
  const article = await ladeArtikel(slug, rawLang)
  const dict = await getDictionary(rawLang)

  if (!article) {
    return { title: dict.news.detail.notFound }
  }

  return pageMetadata({
    lang: rawLang,
    path: `/news/${article.slug}`,
    title: article.title,
    description: metaDescription(article.excerpt),
    // Ohne englische Fassung zeigt /en/news/x den deutschen Text. Dann gilt
    // nur die deutsche URL, siehe sourceLocale in pageMetadata.
    ...(article.availableLocales.includes('en') ? {} : { sourceLocale: 'de' as const }),
    keywords: [article.category, 'Pepe Dome', 'München', ...(article.tags || [])],
    article: { publishedTime: article.publishedAt, authors: [article.author] },
    images: article.imageUrl
      ? [{ url: article.imageUrl, width: 1200, height: 630, alt: article.title }]
      : undefined,
  })
}

export default async function NewsArticlePage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>
}) {
  const { lang: rawLang, slug } = await params
  if (!isLocale(rawLang)) notFound()
  const lang: Locale = rawLang
  const dict = await getDictionary(lang)
  const t = dict.news.detail
  const dateLocale = lang === 'en' ? 'en-US' : 'de-DE'

  const article = await ladeArtikel(slug, lang)
  if (!article) notFound()

  const [upcomingEvents, recentArticles] = await ohneErsatzdaten(() =>
    Promise.all([
      getUpcomingEvents(lang),
      getRecentArticles(4, lang),
    ])
  )

  const relatedArticles = recentArticles.filter((a) => a.id !== article.id).slice(0, 3)
  const relatedEvents = upcomingEvents.slice(0, 3)

  const readingTime = getReadingTime(article.content)
  const formattedDate = new Date(article.publishedAt).toLocaleDateString(dateLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const homeHref = localizedHref(lang, '/')
  const newsHref = localizedHref(lang, '/news')
  const eventsHref = localizedHref(lang, '/events')

  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      <ArticleJsonLd
        headline={article.title}
        description={article.excerpt}
        author={article.author}
        datePublished={article.publishedAt}
        image={article.imageUrl}
        url={`/${lang}/news/${article.slug}`}
        tags={article.tags}
      />
      <BreadcrumbJsonLd
        items={[
          { name: t.breadcrumbHome, url: `/${lang}` },
          { name: t.breadcrumbNews, url: `/${lang}/news` },
          { name: article.title, url: `/${lang}/news/${article.slug}` },
        ]}
      />

      {/* Hero Image mit Titel-Overlay */}
      <section className="relative h-[68vh] min-h-[460px] max-h-[780px] overflow-hidden">
        {article.imageUrl ? (
          <>
            <Image
              src={article.imageUrl}
              alt={article.title}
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
            <div className="inline-flex items-center gap-2 text-sm px-4 py-2 rounded-full bg-black/50 backdrop-blur-md border border-white/10 max-w-full">
              <Link href={homeHref} className="text-white/70 hover:text-white transition-colors">
                {t.breadcrumbHome}
              </Link>
              <span className="text-white/40" aria-hidden="true">/</span>
              <Link href={newsHref} className="text-white/70 hover:text-white transition-colors">
                {t.breadcrumbNews}
              </Link>
              <span className="text-white/40" aria-hidden="true">/</span>
              <span className="text-white font-medium truncate max-w-[200px]">{article.title}</span>
            </div>
          </div>
        </nav>

        <div className="absolute bottom-0 left-0 right-0 z-10 pb-10 pt-24 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
          <div className="stage-container">
            <div className="max-w-5xl">
              <div className="flex items-center gap-3 mb-4">
                <span className="px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide bg-[var(--pepe-gold)]/20 text-[var(--pepe-accent-text)] border border-[var(--pepe-gold)]/40 backdrop-blur-sm">
                  {article.category}
                </span>
                <span className="text-sm text-white/70 [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                  {readingTime} {t.readingTime}
                </span>
              </div>
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-[var(--pepe-white)] leading-[1.05] text-balance [text-shadow:0_2px_12px_rgba(0,0,0,0.8)]">
                {article.title}
              </h1>
              <div className="flex items-center gap-2 mt-5 text-sm text-white/80 [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
                <span>{t.by} <span className="font-semibold text-white">{article.author}</span></span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span>{formattedDate}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Eine Spalte wie im Heft. @container: daran messen sich die Bildbreiten im Text */}
      <div className="@container overflow-x-clip pt-14 md:pt-20">
        <article className="mx-auto max-w-[44.5rem] px-5">
          <p className="mb-12 text-[1.4rem] font-medium leading-[1.4] text-[var(--pepe-white)] [font-family:var(--font-display)] md:text-[1.75rem]">
            {article.excerpt}
          </p>

          <ArticleContent content={article.content} lang={lang} />

          <footer className="mt-16 border-t border-[var(--pepe-line)] pt-8">
            {article.tags && article.tags.length > 0 && (
              <div className="mb-8 flex flex-wrap gap-2">
                {article.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[var(--pepe-line)] bg-[var(--pepe-surface)] px-3 py-1 text-sm text-[var(--pepe-t64)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-sm font-semibold text-[var(--pepe-white)]">{t.share}</span>
              <ShareButtons title={article.title} />
            </div>
          </footer>

          <section className="mt-12 rounded-2xl border border-[var(--pepe-line)] bg-[var(--pepe-ink)] p-6 md:p-8">
            <h3 className="mb-3 text-xl font-bold text-[var(--pepe-white)]">{t.newsletterTitle}</h3>
            <p className="mb-5 text-[var(--pepe-t64)]">{t.newsletterText}</p>
            <SignupForm variant="simple" lang={lang} source="news-detail" />
          </section>
        </article>
      </div>

      <div className="stage-container pb-20 md:pb-28">
        {relatedArticles.length > 0 && (
          <section className="mt-20 border-t border-[var(--pepe-line)] pt-12">
            <div className="mb-8 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-[var(--pepe-white)]">{t.moreArticles}</h2>
              <Link href={newsHref}>
                <Button variant="ghost" size="sm">{t.allNews}</Button>
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
              {relatedArticles.map((a) => (
                <NewsCard
                  key={a.id}
                  title={a.title}
                  excerpt={a.excerpt}
                  date={new Date(a.publishedAt).toLocaleDateString(dateLocale, {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                  category={a.category}
                  image={a.imageUrl || undefined}
                  href={`${newsHref}/${a.slug}`}
                />
              ))}
            </div>
          </section>
        )}

        {relatedEvents.length > 0 && (
          <section className="mt-16 pt-12 border-t border-[var(--pepe-line)]">
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-bold text-[var(--pepe-white)]">
                {t.upcomingEvents}
              </h2>
              <Link href={eventsHref}>
                <Button variant="ghost" size="sm">{t.allEvents}</Button>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {relatedEvents.map((event) => (
                <EventCard
                  key={event.id}
                  title={event.title}
                  description={event.description}
                  date={formatEventDateRange(event, dateLocale)}
                  time={event.time}
                  category={event.category}
                  image={event.imageUrl || undefined}
                  href={`${eventsHref}/${event.slug}`}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
