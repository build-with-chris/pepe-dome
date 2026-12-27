/** Kundenkonto. Alle Daten lädt der Browser über /api/konto, hier steht nur der Rahmen. */
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import KontoSeite from '@/components/buchung/KontoSeite'
import HeroSection from '@/components/custom/HeroSection'
import { isLocale } from '@/i18n/config'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { pageMetadata } from '@/lib/seo'

export const dynamic = 'force-dynamic'

const content = {
  de: { title: 'Mein Konto', description: 'Deine Kurse, Karten und Abos im Pepe Dome.' },
  en: { title: 'My account', description: 'Your classes, passes and memberships at the Pepe Dome.' },
}

type Props = {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ kauf?: string | string[]; abo?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang) || !buchungAktiv()) return {}
  const c = content[lang]
  return pageMetadata({ lang, path: '/konto', title: c.title, description: c.description, noindex: true })
}

export default async function Konto({ params, searchParams }: Props) {
  const { lang } = await params
  if (!isLocale(lang) || !buchungAktiv()) notFound()
  const { kauf, abo } = await searchParams
  const c = content[lang]
  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      <HeroSection title={c.title} subtitle={c.description} size="sm" compact />
      <section className="pt-10 pb-16 md:pb-24">
        <div className="stage-container">
          <div className="mx-auto max-w-[52rem]">
            <KontoSeite
              lang={lang}
              kauf={typeof kauf === 'string' ? kauf : null}
              abo={typeof abo === 'string' ? abo : null}
            />
          </div>
        </div>
      </section>
    </div>
  )
}
