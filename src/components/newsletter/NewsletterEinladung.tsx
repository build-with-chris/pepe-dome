'use client'

/**
 * Einladung zum Newsletter mit 5 € Gutschein, für Leute, die neu hier sind.
 *
 * Sie erscheint erst, wenn die Cookie-Frage beantwortet ist und jemand sich
 * umgesehen hat: nach 15 Sekunden oder nach zwei Bildschirmhöhen. Sie verdeckt
 * die Seite nicht, sperrt nichts und kommt nach dem Schließen nicht wieder.
 * Beim Buchen und Bezahlen hat sie nichts verloren, deshalb die feste Liste.
 */

import { useCallback, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import SignupForm from '@/components/newsletter/SignupForm'
import type { Locale } from '@/i18n/config'
import { onConsentChange, readConsent } from '@/lib/consent'

const GESCHLOSSEN = 'pepe_newsletter_einladung'
const SEITEN = /^\/(de|en)(\/(events|news|about|galerie)(\/.*)?)?$/

const TEXTE = {
  de: {
    titel: '5 € für deine erste Show',
    text: 'Melde dich zum Newsletter an, dann schicken wir dir einen Gutschein.',
    regeln: 'Für ein Ticket ab 15 € an der Abendkasse, 6 Monate gültig. Einmal pro Person bei der ersten Anmeldung.',
    schliessen: 'Einladung schließen',
  },
  en: {
    titel: '€5 off your first show',
    text: 'Subscribe to our newsletter and we will send you a voucher.',
    regeln: 'For one ticket from €15 at the box office, valid for 6 months. Once per person, for first-time subscribers.',
    schliessen: 'Close invitation',
  },
}

function merke() {
  try {
    localStorage.setItem(GESCHLOSSEN, '1')
  } catch {
    // Ohne Speicher erscheint sie beim nächsten Besuch eben noch einmal.
  }
}

/** Ohne Zugriff auf den Speicher lieber nicht fragen als bei jedem Aufruf. */
function schonErledigt(): boolean {
  try {
    return (
      localStorage.getItem(GESCHLOSSEN) !== null || localStorage.getItem('newsletter_subscribed') === 'true'
    )
  } catch {
    return true
  }
}

export default function NewsletterEinladung({ lang }: { lang: Locale }) {
  const t = TEXTE[lang]
  const passt = SEITEN.test(usePathname() ?? '')
  const [bereit, setBereit] = useState(false)
  const [offen, setOffen] = useState(false)

  useEffect(() => {
    setBereit(readConsent() !== null)
    return onConsentChange((stand) => setBereit(stand !== null))
  }, [])

  useEffect(() => {
    if (!bereit || !passt || offen || schonErledigt()) return
    const zeige = () => !schonErledigt() && setOffen(true)
    const uhr = setTimeout(zeige, 15_000)
    const start = window.scrollY
    const rollen = () => window.scrollY - start > window.innerHeight * 2 && zeige()
    window.addEventListener('scroll', rollen, { passive: true })
    return () => {
      clearTimeout(uhr)
      window.removeEventListener('scroll', rollen)
    }
  }, [bereit, passt, offen])

  const schliesse = useCallback(() => {
    merke()
    setOffen(false)
  }, [])

  if (!offen || !passt) return null

  return (
    <aside
      aria-labelledby="newsletter-einladung"
      className="fixed inset-x-3 bottom-3 z-[90] max-h-[calc(100dvh-6.5rem)] overflow-y-auto rounded-2xl bg-[#0b1b2b] text-white shadow-[0_20px_60px_rgba(0,0,0,0.6)] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[24rem]"
    >
      <div className="flex items-start justify-between gap-3 bg-[#f7cf78] py-4 pr-2 pl-5 text-[#0b1b2b]">
        <h2 id="newsletter-einladung" className="m-0 pt-1.5 text-2xl leading-tight font-extrabold text-[#0b1b2b]">
          {t.titel}
        </h2>
        <button
          type="button"
          onClick={schliesse}
          aria-label={t.schliessen}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl hover:bg-black/10"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="p-5">
        <p className="mt-0 mb-4">{t.text}</p>
        <SignupForm variant="simple" source="willkommen" lang={lang} onSuccess={merke} />
        <p className="mt-3 mb-0 text-sm text-white/75">{t.regeln}</p>
      </div>
    </aside>
  )
}
