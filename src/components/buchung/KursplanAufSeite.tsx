'use client'

/**
 * Kursplan auf einer zwischengespeicherten Seite, etwa /training. Heutiges
 * Datum und freie Plätze kommen erst im Browser dazu, sonst zeigte die Seite
 * den Stand von vor einer Stunde.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { localizedHref, type Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { berlinTag, type Tag } from '@/lib/buchung/zeit'
import type { PartnerTermin } from '@/lib/partner-kurse'
import { Fehler, KNOPF } from './bausteine'
import Kursplan from './Kursplan'
import type { Termin } from './typen'

export default function KursplanAufSeite({
  lang,
  wochenVoraus,
  partner,
}: {
  lang: Locale
  wochenVoraus: number
  partner: PartnerTermin[]
}) {
  const [stand, setStand] = useState<{ heute: Tag; termine: Termin[] } | null>(null)
  const [fehler, setFehler] = useState<string | null>(null)
  const en = lang === 'en'

  useEffect(() => {
    let weg = false
    const heute = berlinTag(new Date())
    anfrage<Termin[]>(`/api/buchung/termine?von=${heute}&tage=7`, { sprache: lang })
      .then((termine) => !weg && setStand({ heute, termine }))
      .catch((e: Error) => !weg && setFehler(e.message))
    return () => {
      weg = true
    }
  }, [lang])

  if (stand) {
    return (
      <Kursplan
        lang={lang}
        heute={stand.heute}
        ersteWoche={stand.termine}
        wochenVoraus={wochenVoraus}
        startTermin={null}
        partner={partner}
      />
    )
  }
  return (
    <div className="grid min-h-80 content-center justify-items-center gap-4 text-center">
      {fehler ? <Fehler text={fehler} /> : <p role="status">{en ? 'Loading the schedule…' : 'Der Kursplan wird geladen…'}</p>}
      <Link href={localizedHref(lang, '/kursplan')} className={KNOPF}>
        {en ? 'Open the class schedule' : 'Kursplan öffnen'}
      </Link>
    </div>
  )
}
