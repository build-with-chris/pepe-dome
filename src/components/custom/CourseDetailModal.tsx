'use client'

/**
 * CourseDetailModal
 * Zeigt die Details eines Kurses. Gebucht wird im Buchungsbereich (#buchung)
 * der Trainings-Seite: über den eigenen Kursplan, wenn BUCHUNG_AKTIV gesetzt
 * ist, sonst über Eversports. Kurse von Partnern führen direkt zu deren Anmeldung.
 */

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { weekdayName, zeitspanne, type Kurs } from '@/lib/course-types'
import { nurAnSchultagen, partnerLink } from '@/lib/partner-kurse'

type CopyState = 'idle' | 'copied'

const TEXTE = {
  de: {
    linkKopieren: 'Link zu diesem Kurs kopieren',
    linkTeilen: 'Link teilen',
    kopiert: 'Kopiert',
    kopierHinweis: 'URL zum Kopieren:',
    schliessen: 'Schließen',
    bild: (i: number, n: number) => `Bild ${i} von ${n} anzeigen`,
    mit: 'mit',
    inhalte: 'Inhalte',
    fuerWen: 'Für wen',
    perMail: 'Per E-Mail anmelden',
    beimAnbieter: 'Direkt beim Anbieter buchen',
    anbieterHinweis: 'Diesen Kurs buchst du direkt beim Anbieter:',
    anmeldenFuer: (tag: string) => `Für ${tag} anmelden`,
    direktBuchen: 'Direkt buchen',
    ferien: 'Nicht in den bayerischen Schulferien.',
    bereit: 'Bereit zum Mitmachen?',
    eigenHinweis: 'Such dir im Kursplan einen Termin aus und buch deinen Platz direkt hier.',
    eversportsHinweis:
      'Buche diesen Kurs direkt über Eversports: Schnupperstunde, Einzelstunde oder Karte.',
    zurBuchung: 'Zur Buchung',
  },
  en: {
    linkKopieren: 'Copy link to this class',
    linkTeilen: 'Share link',
    kopiert: 'Copied',
    kopierHinweis: 'URL to copy:',
    schliessen: 'Close',
    bild: (i: number, n: number) => `Show image ${i} of ${n}`,
    mit: 'with',
    inhalte: 'What you do',
    fuerWen: 'Who it is for',
    perMail: 'Sign up by email',
    beimAnbieter: 'Book directly with the provider',
    anbieterHinweis: 'You book this class directly with the provider:',
    anmeldenFuer: (tag: string) => `Book for ${tag}`,
    direktBuchen: 'Book directly',
    ferien: 'Not during the Bavarian school holidays.',
    bereit: 'Ready to join?',
    eigenHinweis: 'Pick a date in the class schedule and book your spot right here.',
    eversportsHinweis: 'Book this class through Eversports: trial class, single class or class pass.',
    zurBuchung: 'Go to booking',
  },
}

export default function CourseDetailModal({
  kurs,
  lang = 'de',
  eigeneBuchung = false,
  onClose,
}: {
  /** Trägt seine Wochentermine selbst, siehe src/lib/course-types.ts. */
  kurs: Kurs | null
  lang?: 'de' | 'en'
  eigeneBuchung?: boolean
  onClose: () => void
}) {
  const t = TEXTE[lang]
  const schliessenRef = useRef<HTMLButtonElement>(null)
  const [copyState, setCopyState] = useState<CopyState>('idle')
  /** Index des groß gezeigten Bildes in der Galerie. */
  const [bildIndex, setBildIndex] = useState(0)

  // ESC schließt das Modal
  useEffect(() => {
    if (!kurs) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handler)

    // Body-Scroll sperren solange Modal offen ist
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handler)
      document.body.style.overflow = originalOverflow
    }
  }, [kurs, onClose])

  // Fokus ins Fenster holen und beim Schließen zurückgeben. Sonst tippt sich,
  // wer die Tastatur oder einen Screenreader nutzt, weiter durch die Seite dahinter.
  const offen = kurs !== null
  useEffect(() => {
    if (!offen) return
    const vorher = document.activeElement as HTMLElement | null
    schliessenRef.current?.focus({ preventScroll: true })
    return () => vorher?.focus?.({ preventScroll: true })
  }, [offen])

  // Reset State, wenn Modal neu geöffnet wird
  useEffect(() => {
    if (kurs) {
      setCopyState('idle')
      // Sonst zeigt der naechste Kurs das dritte Bild des vorherigen.
      setBildIndex(0)
    }
  }, [kurs])

  if (!kurs) return null

  // Shareable URL für diesen Kurs (nutzt window.location.origin)
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/${lang}/training?kurs=${kurs.slug}#kursprogramm`
      : ''

  async function handleCopyLink() {
    if (!kurs) return
    const url = `${window.location.origin}/${lang}/training?kurs=${kurs.slug}#kursprogramm`
    try {
      await navigator.clipboard.writeText(url)
      setCopyState('copied')
      setTimeout(() => setCopyState('idle'), 2000)
    } catch {
      // Fallback: Prompt mit der URL zum manuellen Kopieren
      window.prompt(t.kopierHinweis, url)
    }
  }

  // Läuft der Kurs an mehreren Tagen und hat der Partner je Tag eine eigene
  // Anmeldeseite, bekommt jeder Tag seinen Knopf.
  const mail = kurs.bookingUrl?.startsWith('mailto:') ?? false
  const tagesLinks = kurs.bookingUrl
    ? [...new Set(kurs.slots.map((s) => s.weekday))].map((weekday) => ({
        weekday,
        url: partnerLink(kurs.bookingUrl!, weekday),
      }))
    : []
  const jeTag = new Set(tagesLinks.map((l) => l.url)).size > 1
  const partnerKnoepfe = jeTag
    ? tagesLinks.map(({ weekday, url }) => ({
        url,
        text: t.anmeldenFuer(weekdayName(weekday, lang)),
      }))
    : [{ url: tagesLinks[0]?.url ?? kurs.bookingUrl ?? '', text: kurs.bookingLabel ?? t.direktBuchen }]

  // Modal schließen und zum Buchungsbereich scrollen
  function handleBookingClick() {
    onClose()
    // Kurzer Timeout, damit das Modal erst sauber zu ist bevor wir scrollen
    setTimeout(() => {
      const target = document.getElementById('buchung')
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="course-modal-title"
      onClick={onClose}
    >
      <div
        // Feste Breite statt max-w-2xl: tokens.css setzt --container-2xl auf
        // 1536px, die Tailwind-Klasse begrenzt hier also praktisch nichts. Ohne
        // Bild fiel das kaum auf, mit Galerie wurde das Fenster bildschirmbreit.
        className="relative bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl max-w-[42rem] w-full max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-Right Buttons: Link teilen + Schließen */}
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="h-10 px-3.5 rounded-full bg-[var(--pepe-surface)] hover:bg-[var(--pepe-line)] flex items-center gap-2 text-[var(--pepe-t80)] hover:text-[var(--pepe-white)] text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--pepe-gold)]"
            aria-label={t.linkKopieren}
            title={shareUrl}
          >
            {copyState === 'copied' ? (
              <>
                <span aria-hidden="true">✓</span>
                <span>{t.kopiert}</span>
              </>
            ) : (
              <>
                <svg
                  width="14" height="14" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round"
                  strokeLinejoin="round" aria-hidden="true"
                >
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                <span>{t.linkTeilen}</span>
              </>
            )}
          </button>

          <button
            ref={schliessenRef}
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-[var(--pepe-surface)] hover:bg-[var(--pepe-line)] flex items-center justify-center text-[var(--pepe-white)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--pepe-gold)]"
            aria-label={t.schliessen}
          >
            <span className="text-xl leading-none" aria-hidden="true">×</span>
          </button>
        </div>

        {/* Galerie. Ein Bild wird gross gezeigt, die uebrigen als Streifen
            darunter zum Wechseln. Bei nur einem Bild entfaellt der Streifen,
            bei keinem die ganze Galerie. */}
        {kurs.bilder.length > 0 && (
          <div>
            {/* 16:9 statt 16:10: bei 16:10 stand der Kurstitel auf dem Handy
                erst unterhalb des sichtbaren Bereichs. */}
            <div className="relative w-full aspect-[16/9] bg-[var(--pepe-surface)]">
              <Image
                src={kurs.bilder[bildIndex]?.url ?? kurs.bilder[0].url}
                alt={kurs.bilder[bildIndex]?.alt ?? kurs.bilder[0].alt}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 672px"
                priority
              />
            </div>

            {kurs.bilder.length > 1 && (
              <div className="flex gap-2 p-3 bg-[var(--pepe-ink)]">
                {kurs.bilder.map((bild, i) => (
                  <button
                    key={bild.url}
                    type="button"
                    onClick={() => setBildIndex(i)}
                    aria-label={t.bild(i + 1, kurs.bilder.length)}
                    aria-current={i === bildIndex}
                    // Nicht gewaehlte Bilder brauchen genug Deckkraft und einen
                    // eigenen Rand: bei 55 Prozent auf dunklen Fotos war nicht
                    // zu erkennen, dass da ueberhaupt weitere Bilder stehen.
                    className={`relative h-16 w-24 flex-shrink-0 rounded-lg overflow-hidden transition-all focus:outline-none focus:ring-2 focus:ring-[var(--pepe-gold)] cursor-pointer ${
                      i === bildIndex
                        ? 'ring-2 ring-[var(--pepe-gold)] opacity-100'
                        : 'ring-1 ring-[var(--pepe-line-light)] opacity-80 hover:opacity-100'
                    }`}
                  >
                    <Image
                      src={bild.url}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="96px"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Kurs-Details */}
        <div className="p-6 md:p-8 border-b border-[var(--pepe-line)]">
          <span className="text-[var(--pepe-t48)] text-xs">{t.mit} {kurs.trainer}</span>
          <h2
            id="course-modal-title"
            className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mt-2 mb-4"
          >
            {kurs.title}
          </h2>

          {/* Termine dieses Kurses. Läuft er mehrmals pro Woche, stehen hier
              alle Slots, nicht nur der angeklickte. */}
          <div className="flex flex-wrap gap-2 mb-5">
            {kurs.slots.map((slot, i) => (
              <span
                key={i}
                className="inline-flex items-baseline gap-2 px-3 py-1.5 rounded-lg bg-[var(--pepe-surface)] border border-[var(--pepe-line)] text-sm"
              >
                <span className="text-[var(--pepe-accent-text)] font-bold">
                  {weekdayName(slot.weekday, lang)}
                </span>
                <span className="text-[var(--pepe-t80)] tabular-nums">
                  {zeitspanne(slot, lang)}
                </span>
              </span>
            ))}
          </div>

          <p className="text-[var(--pepe-t80)] leading-relaxed mb-6">{kurs.description}</p>

          <div className="grid sm:grid-cols-2 gap-5">
            <div>
              <p className="text-[var(--pepe-accent-text)] text-xs font-semibold uppercase tracking-widest mb-2">
                {t.inhalte}
              </p>
              <ul className="space-y-1.5 text-[var(--pepe-t80)] text-sm">
                {kurs.inhalte.map((inhalt) => (
                  <li key={inhalt} className="flex items-start gap-2">
                    <span className="text-[var(--pepe-accent-text)] mt-0.5">·</span>
                    <span>{inhalt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[var(--pepe-accent-text)] text-xs font-semibold uppercase tracking-widest mb-2">
                {t.fuerWen}
              </p>
              <p className="text-[var(--pepe-t80)] text-sm leading-relaxed">{kurs.fuerWen}</p>
            </div>
          </div>

        </div>

        {/* Buchungs-CTA — entweder externer Buchungs-Link (mailto/https)
            oder Standard: zum Buchungsbereich der Seite scrollen. */}
        <div className="p-6 md:p-8 bg-gradient-to-br from-[var(--pepe-gold)]/10 to-transparent">
          {kurs.bookingUrl ? (
            // ─── Externer Buchungs-Flow (z.B. Aircrobatics, Holi Poldini) ───
            <div className="flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
              <div className="flex-1">
                <h3 className="text-lg font-bold text-[var(--pepe-white)] mb-1">
                  {mail ? t.perMail : t.beimAnbieter}
                </h3>
                <p className="text-[var(--pepe-t64)] text-sm">
                  {kurs.bookingNote ?? t.anbieterHinweis}
                </p>
                {nurAnSchultagen(kurs.bookingUrl) && (
                  <p className="text-[var(--pepe-t80)] text-sm mt-1">
                    {t.ferien}
                  </p>
                )}
                <p className="text-[var(--pepe-accent-text)] text-sm font-mono mt-1 break-all">
                  {kurs.bookingUrl.replace(/^mailto:/, '').replace(/^https?:\/\//, '')}
                </p>
              </div>
              <div className="flex flex-col gap-3">
                {partnerKnoepfe.map((knopf) => (
                  <a
                    key={knopf.url}
                    href={knopf.url}
                    target={mail ? undefined : '_blank'}
                    rel={mail ? undefined : 'noopener noreferrer'}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-[var(--pepe-gold)] text-white rounded-full font-bold hover:bg-[var(--pepe-gold-hover)] active:scale-95 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--pepe-gold)] focus:ring-offset-2 focus:ring-offset-[var(--pepe-ink)] whitespace-nowrap"
                  >
                    <span aria-hidden="true">{mail ? '✉️' : '↗'}</span>
                    <span>{knopf.text}</span>
                  </a>
                ))}
              </div>
            </div>
          ) : (
            // ─── Standard: Buchungsbereich der Seite (alle anderen Kurse) ───
            <div className="flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
              <div className="flex-1">
                <h3 className="text-lg font-bold text-[var(--pepe-white)] mb-1">
                  {t.bereit}
                </h3>
                <p className="text-[var(--pepe-t64)] text-sm">
                  {eigeneBuchung ? t.eigenHinweis : t.eversportsHinweis}
                </p>
              </div>
              <button
                type="button"
                onClick={handleBookingClick}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-[var(--pepe-gold)] text-white rounded-full font-bold hover:bg-[var(--pepe-gold-hover)] active:scale-95 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--pepe-gold)] focus:ring-offset-2 focus:ring-offset-[var(--pepe-ink)] whitespace-nowrap"
              >
                <span aria-hidden="true">🎟</span>
                <span>{t.zurBuchung}</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
