/**
 * Kursplan mit Buchung. Die Seite gibt es nur bei eingeschaltetem Schalter
 * (`BUCHUNG_AKTIV`, siehe src/lib/buchung/schalter.ts). Sonst 404.
 */
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Kursplan from '@/components/buchung/Kursplan'
import type { Termin } from '@/components/buchung/typen'
import HeroSection from '@/components/custom/HeroSection'
import { isLocale, localizedHref, type Locale } from '@/i18n/config'
import { db } from '@/lib/buchung/db'
import { ladeKursplan } from '@/lib/buchung/kursplan'
import { ladeRegeln } from '@/lib/buchung/regeln'
import { buchungAktiv } from '@/lib/buchung/schalter'
import { berlinTag, berlinZuUtc, plusTage } from '@/lib/buchung/zeit'
import { getKursprogramm } from '@/lib/db-courses'
import { partnerTermine } from '@/lib/partner-kurse'
import { pageMetadata } from '@/lib/seo'

export const dynamic = 'force-dynamic'

const content: Record<Locale, Record<'title' | 'metaTitle' | 'description' | 'subtitle' | 'partner' | 'partnerLink', string>> = {
  de: {
    title: 'Kursplan',
    metaTitle: 'Kursplan und Buchung',
    description: 'Kurse im Pepe Dome im Ostpark München: Termine, freie Plätze und Buchung für Akrobatik, Capoeira und Kinderkurse.',
    subtitle: 'Such dir einen Termin aus und buch deinen Platz direkt hier.',
    partner: 'Die Luftakrobatik-Kurse von Aircrobatic Studios sind mit einem gestrichelten Rand markiert. Ein Klick führt dich direkt zur Anmeldung beim Partner.',
    partnerLink: 'Mehr dazu auf der Trainingsseite',
  },
  en: {
    title: 'Class schedule',
    metaTitle: 'Class schedule and booking',
    description: 'Classes at the Pepe Dome in Ostpark, Munich: dates, available places and booking for acrobatics, capoeira and children’s classes.',
    subtitle: 'Choose a class and book your place right here.',
    partner: 'The aerial classes by Aircrobatic Studios have a dashed border. A click takes you straight to our partner’s booking page.',
    partnerLink: 'More on the training page',
  },
}

type Props = {
  params: Promise<{ lang: string }>
  searchParams: Promise<{ termin?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang) || !buchungAktiv()) return {}
  const c = content[lang]
  return pageMetadata({ lang, path: '/kursplan', title: c.metaTitle, description: c.description })
}

export default async function KursplanSeite({ params, searchParams }: Props) {
  const { lang } = await params
  if (!isLocale(lang) || !buchungAktiv()) notFound()
  const c = content[lang]
  const { termin } = await searchParams

  const heute = berlinTag(new Date())
  const [termine, regeln, programm] = await Promise.all([
    ladeKursplan(berlinZuUtc(heute, '00:00'), berlinZuUtc(plusTage(heute, 7), '00:00')),
    ladeRegeln(db),
    getKursprogramm(),
  ])
  // Gleiche Form wie aus der Route, mit der die weiteren Wochen kommen.
  const ersteWoche = JSON.parse(JSON.stringify(termine)) as Termin[]

  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      <HeroSection title={c.title} subtitle={c.subtitle} size="sm" compact />
      <section className="pt-10 pb-16 md:pb-24">
        <div className="stage-container">
          <Kursplan
            lang={lang}
            heute={heute}
            ersteWoche={ersteWoche}
            wochenVoraus={regeln.wochenVoraus}
            startTermin={typeof termin === 'string' ? termin : null}
            partner={partnerTermine(programm)}
          />
          <p className="mt-10 max-w-[44rem] text-[var(--pepe-t80)]">
            {c.partner}{' '}
            <Link
              href={`${localizedHref(lang, '/training')}#buchung`}
              className="text-[var(--pepe-accent-text)] underline"
            >
              {c.partnerLink}
            </Link>
          </p>
        </div>
      </section>
    </div>
  )
}
