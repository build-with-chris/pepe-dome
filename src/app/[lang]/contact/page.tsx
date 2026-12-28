/**
 * Contact Page — localized (DE / EN)
 * Server-Wrapper: lädt Dictionary + Site-Daten, gibt sie an Client.
 */

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getSiteContent } from '@/lib/data'
import { isLocale, type Locale } from '@/i18n/config'
import { getDictionary } from '@/i18n/get-dictionary'
import { pageMetadata } from '@/lib/seo'
import { spielpauseAktiv } from '@/lib/spielpause'
import ContactPageClient from '@/components/custom/ContactPageClient'

// Die Öffnungszeiten hängen am Datum der Spielpause, siehe cafe/page.tsx.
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
    path: '/contact',
    title: dict.contact.meta.title,
    description: dict.contact.meta.description,
  })
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang)) notFound()
  const lang: Locale = rawLang
  const dict = await getDictionary(lang)
  const site = getSiteContent()

  return (
    <ContactPageClient
      lang={lang}
      dict={dict}
      hours={spielpauseAktiv() ? dict.spielpause.contactHours : dict.contact.cards.hours.content}
      email={site.email}
      whatsapp={site.whatsapp}
      social={site.social}
    />
  )
}
