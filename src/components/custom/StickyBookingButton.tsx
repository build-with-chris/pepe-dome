'use client'

/**
 * Floating „Jetzt buchen"-Button für die Trainings-Seite.
 *
 * - Erscheint erst unterhalb des Buchungsbereichs (#buchung). Darüber steht
 *   derselbe Weg schon als Knopf im Seitenkopf
 * - Versteckt sich wieder, wenn der Buchungsbereich im Viewport ist
 * - Bleibt auch über dem Seitenfuß weg, sonst liegt er dort auf Links
 * - Scrollt smooth zurück zum Buchungsbereich
 * - Mobile- und Desktop-tauglich (bottom-right, mit safe-area-Padding)
 */

import { useEffect, useState } from 'react'

interface StickyBookingButtonProps {
  /** ID des Buchungsbereichs (ohne #) — Default: 'buchung' */
  targetId?: string
  lang?: 'de' | 'en'
}

export default function StickyBookingButton({ targetId = 'buchung', lang = 'de' }: StickyBookingButtonProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const target = document.getElementById(targetId)
    if (!target) return

    const imBild = new Set<Element>()
    let vorbei = false
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) imBild.add(entry.target)
          else imBild.delete(entry.target)
          if (entry.target === target) vorbei = entry.boundingClientRect.bottom < window.innerHeight / 2
        }
        // Sichtbar machen, wenn der Buchungsbereich hinter uns liegt und weder er noch der Seitenfuß im Viewport ist
        setVisible(vorbei && imBild.size === 0)
      },
      {
        // Beginnt nicht sofort beim ersten Pixel — erst wenn deutlich vorbei gescrollt
        rootMargin: '-80px 0px -80px 0px',
        threshold: 0,
      }
    )

    observer.observe(target)
    const fuss = document.querySelector('footer')
    if (fuss) observer.observe(fuss)
    return () => observer.disconnect()
  }, [targetId])

  const scrollToBooking = (e: React.MouseEvent) => {
    e.preventDefault()
    const target = document.getElementById(targetId)
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <a
      href={`#${targetId}`}
      onClick={scrollToBooking}
      aria-hidden={!visible}
      tabIndex={visible ? undefined : -1}
      className={`
        fixed bottom-6 right-6 md:bottom-8 md:right-8 z-50
        inline-flex items-center gap-2 px-5 py-3 md:px-6 md:py-3.5
        rounded-full font-bold text-sm md:text-base
        bg-[var(--pepe-gold)] text-white
        shadow-[0_8px_24px_rgba(0,0,0,0.5),0_0_16px_var(--pepe-gold-glow)]
        hover:bg-[var(--pepe-gold-hover)]
        hover:scale-105 active:scale-95
        transition-all duration-300 ease-out
        ${visible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-4 pointer-events-none'}
      `}
      style={{
        // Auf iOS Safari die safe-area beachten
        bottom: 'max(1.5rem, env(safe-area-inset-bottom))',
      }}
    >
      <span>{lang === 'en' ? 'Book now' : 'Jetzt buchen'}</span>
    </a>
  )
}
