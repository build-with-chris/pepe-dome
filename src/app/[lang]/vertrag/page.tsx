/** Kündigung und Widerruf ohne Anmeldung. */
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import VertragFormular from '@/components/buchung/VertragFormular'
import HeroSection from '@/components/custom/HeroSection'
import { isLocale } from '@/i18n/config'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { pageMetadata } from '@/lib/seo'

export const dynamic = 'force-dynamic'

const content = {
  de: {
    title: 'Kündigung und Widerruf',
    description: 'Hier kannst du ein Abo kündigen oder einen Kauf widerrufen. Eine Anmeldung brauchst du dafür nicht.',
  },
  en: {
    title: 'Cancellation and withdrawal',
    description: 'Here you can cancel a membership or withdraw from a purchase. You do not need to sign in.',
  },
}

type Props = {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ art?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang) || !buchungAktiv()) return {}
  const c = content[lang]
  return pageMetadata({ lang, path: '/vertrag', title: c.title, description: c.description, noindex: true })
}

export default async function Vertrag({ params, searchParams }: Props) {
  const { lang } = await params
  if (!isLocale(lang) || !buchungAktiv()) notFound()
  const art = (await searchParams).art === 'widerruf' ? 'WIDERRUF' : 'KUENDIGUNG'
  const c = content[lang]
  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      <HeroSection title={c.title} subtitle={c.description} size="sm" compact />
      <section className="pt-10 pb-16 md:pb-24">
        <div className="stage-container">
          <div className="mx-auto max-w-[40rem]">
            {/* Der Schlüssel setzt das Formular neu auf, wenn man in der Fußzeile den anderen Link nimmt. */}
            <VertragFormular key={art} lang={lang} start={art} />
          </div>
        </div>
      </section>
    </div>
  )
}
