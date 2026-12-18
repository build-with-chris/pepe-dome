/**
 * Newsletter Signup Form Component
 * Task 7.1.2: Create base SignupForm component
 * Task 7.1.3: Add returning subscriber detection
 */

'use client'

import { useState, FormEvent, useEffect } from 'react'
import { Honeypot, useBotSchutz } from '@/components/newsletter/Honeypot'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import { trackLead } from '@/lib/tracking'
import { hasConsent } from '@/lib/consent'

interface SignupFormProps {
  /** Form variant - simple (email only) or extended (with name and interests) */
  variant?: 'simple' | 'extended'
  /** Callback on successful signup */
  onSuccess?: () => void
  /** Custom class name */
  className?: string
  /** Contextual message to display above form */
  contextMessage?: string
  /**
   * Herkunft der Anmeldung für die Auswertung, etwa "footer". Ohne Angabe
   * benennt die Variante die Herkunft.
   */
  source?: string
  /** Sprache der Formulartexte. Ohne Angabe Deutsch. */
  lang?: SignupLang
}

type SignupLang = 'de' | 'en'

/**
 * Die Texte standen fest auf Deutsch im Formular. Im Footer von /en war damit
 * alles englisch, nur das Anmeldeformular nicht. Der englische Wortlaut ist
 * derselbe wie in components/custom/SignupForm, damit beide Formulare gleich
 * klingen.
 */
const TEXTE = {
  de: {
    cardTitle: 'Newsletter abonnieren',
    cardDescription: 'Erhalte monatlich Updates zu Events, Shows und Workshops direkt in dein Postfach.',
    emailLabel: 'E-Mail-Adresse',
    emailPlaceholder: 'deine@email.com',
    firstNameLabel: 'Vorname (optional)',
    firstNamePlaceholder: 'Max',
    interestsLabel: 'Interessen (optional)',
    submitSimple: 'Newsletter abonnieren',
    submitExtended: 'Jetzt abonnieren',
    loading: 'Wird gesendet...',
    errorEmail: 'Bitte gib eine gültige E-Mail-Adresse ein.',
    errorGeneric: 'Ein Fehler ist aufgetreten.',
    privacyNoteSimple: 'Wir respektieren deine Privatsphäre. Abmeldung jederzeit möglich.',
    privacyNoteExtended:
      'Wir respektieren deine Privatsphäre und versenden nur qualitativ hochwertige Inhalte. Abmeldung jederzeit möglich.',
    returningTitle: 'Danke, du bist schon dabei!',
    returningText: 'Du hast unseren Newsletter bereits abonniert.',
    returningCta: 'Trotzdem anmelden',
    successTitle: 'Danke für deine Anmeldung!',
    successText: 'Schau in dein Postfach und bestätige deine E-Mail-Adresse.',
  },
  en: {
    cardTitle: 'Subscribe to our newsletter',
    cardDescription: 'Get monthly updates on events, shows and workshops straight to your inbox.',
    emailLabel: 'E-mail address',
    emailPlaceholder: 'you@email.com',
    firstNameLabel: 'First name (optional)',
    firstNamePlaceholder: 'Alex',
    interestsLabel: 'Interests (optional)',
    submitSimple: 'Subscribe to newsletter',
    submitExtended: 'Subscribe now',
    loading: 'Sending...',
    errorEmail: 'Please enter a valid e-mail address.',
    errorGeneric: 'Something went wrong.',
    privacyNoteSimple: 'We respect your privacy. Unsubscribe anytime.',
    privacyNoteExtended:
      'We respect your privacy and only send high-quality content. Unsubscribe anytime.',
    returningTitle: 'Thanks, you’re already in!',
    returningText: 'You’ve already subscribed to our newsletter.',
    returningCta: 'Subscribe again',
    successTitle: 'Thanks for subscribing!',
    successText: 'Check your inbox and confirm your e-mail address.',
  },
} satisfies Record<SignupLang, Record<string, string>>

const INTEREST_OPTIONS = [
  { id: 'shows-events', label: 'Shows & Events' },
  { id: 'workshops', label: 'Workshops & Community' },
]

export default function SignupForm({
  variant = 'simple',
  onSuccess,
  className = '',
  contextMessage,
  source,
  lang = 'de',
}: SignupFormProps) {
  const texte = TEXTE[lang]
  const herkunft = source ?? (variant === 'extended' ? 'newsletter-page' : 'inline-form')
  const [email, setEmail] = useState('')
  const { honeypotProps, botFelder } = useBotSchutz()
  const [firstName, setFirstName] = useState('')
  const [interests, setInterests] = useState<string[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [validationError, setValidationError] = useState('')
  const [isReturningSubscriber, setIsReturningSubscriber] = useState(false)
  const [showFormAnyway, setShowFormAnyway] = useState(false)

  // Check for returning subscriber on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const subscribed = localStorage.getItem('newsletter_subscribed')
      setIsReturningSubscriber(subscribed === 'true')
    }
  }, [])

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email)
  }

  const handleInterestToggle = (interestId: string) => {
    setInterests((prev) =>
      prev.includes(interestId)
        ? prev.filter((id) => id !== interestId)
        : [...prev, interestId]
    )
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setValidationError('')
    setErrorMessage('')

    // Validate email
    if (!validateEmail(email)) {
      setValidationError(texte.errorEmail)
      return
    }

    setStatus('loading')

    try {
      const payload: any = {
        email,
        source: herkunft,
        // Die Einwilligung reist mit, weil sie beim Klick auf den
        // Bestätigungslink nicht mehr erreichbar ist. Siehe trackingVermerk in
        // src/app/api/subscribers/route.ts.
        trackingConsent: hasConsent('marketing'),
      }

      if (variant === 'extended') {
        if (firstName.trim()) {
          payload.firstName = firstName.trim()
        }
        if (interests.length > 0) {
          payload.interests = interests
        }
      }

      const response = await fetch('/api/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, ...botFelder() }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error?.message || texte.errorGeneric)
      }

      // Conversion melden, bevor die Felder geleert werden.
      // Das ist der rohe Lead. Bestätigt wird er erst mit dem Double Opt-in,
      // dort feuert CompleteRegistration.
      trackLead({ leadType: 'newsletter', email, source: herkunft })

      // Success
      setStatus('success')
      setEmail('')
      setFirstName('')
      setInterests([])

      // Set localStorage flag
      if (typeof window !== 'undefined') {
        localStorage.setItem('newsletter_subscribed', 'true')
      }

      // Call onSuccess callback
      if (onSuccess) {
        onSuccess()
      }

      /**
       * Kein Zurücksetzen nach fünf Sekunden.
       *
       * Vorher kam das leere Formular von selbst zurück. Wer kurz wegsah, hatte
       * danach keinen Hinweis mehr, dass die Anmeldung durch ist, und trug sich
       * ein zweites Mal ein. Die Bestätigung bleibt jetzt stehen.
       */
    } catch (error: any) {
      setStatus('error')
      setErrorMessage(error.message)
    }
  }

  // Returning subscriber message
  if (isReturningSubscriber && !showFormAnyway) {
    return (
      <div className={`card p-6 text-center ${className}`}>
        <div className="mb-4">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-pepe-gold/10 flex items-center justify-center">
            <span className="text-pepe-gold text-3xl">✓</span>
          </div>
          <h3 className="h4 mb-2">{texte.returningTitle}</h3>
          <p className="text-pepe-t64 text-sm mb-4">
            {texte.returningText}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowFormAnyway(true)}
        >
          {texte.returningCta}
        </Button>
      </div>
    )
  }

  // Success message
  if (status === 'success') {
    return (
      <div className={`card p-6 text-center ${className}`}>
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-pepe-gold/10 flex items-center justify-center">
          <span className="text-pepe-gold text-3xl">✓</span>
        </div>
        <h3 className="h4 mb-2">{texte.successTitle}</h3>
        <p className="text-pepe-t64 text-sm">
          {texte.successText}
        </p>
      </div>
    )
  }

  // Simple variant (email only)
  if (variant === 'simple') {
    return (
      <div className={className}>
        {contextMessage && (
          <p className="text-pepe-t64 text-sm mb-4">{contextMessage}</p>
        )}
        <form onSubmit={handleSubmit} className="space-y-3">
          <Honeypot {...honeypotProps} />
          <div>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={texte.emailPlaceholder}
              required
              disabled={status === 'loading'}
              className={validationError ? 'border-pepe-error' : ''}
              // Ohne autoComplete tippt jeder seine Adresse von Hand, und ohne
              // aria-label sagt ein Screenreader nur "Textfeld".
              autoComplete="email"
              aria-label={texte.emailLabel}
              aria-invalid={validationError ? true : undefined}
            />
            {validationError && (
              <p className="text-xs text-pepe-error mt-1">{validationError}</p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={status === 'loading'}
          >
            {status === 'loading' ? texte.loading : texte.submitSimple}
          </Button>

          {status === 'error' && (
            <p className="text-xs text-pepe-error">{errorMessage}</p>
          )}

          <p className="text-xs text-pepe-t48">
            {texte.privacyNoteSimple}
          </p>
        </form>
      </div>
    )
  }

  // Extended variant (email, name, interests)
  return (
    <div className={`card p-8 ${className}`}>
      <h3 className="h3 mb-2">{texte.cardTitle}</h3>
      <p className="text-pepe-t64 mb-6">
        {texte.cardDescription}
      </p>

      {contextMessage && (
        <p className="text-pepe-t64 text-sm mb-4">{contextMessage}</p>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Honeypot {...honeypotProps} />
        <div>
          <label htmlFor="email" className="form-label">
            {texte.emailLabel} *
          </label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={texte.emailPlaceholder}
            required
            disabled={status === 'loading'}
            className={validationError ? 'border-pepe-error' : ''}
          />
          {validationError && (
            <p className="text-xs text-pepe-error mt-1">{validationError}</p>
          )}
        </div>

        <div>
          <label htmlFor="firstName" className="form-label">
            {texte.firstNameLabel}
          </label>
          <Input
            id="firstName"
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder={texte.firstNamePlaceholder}
            disabled={status === 'loading'}
          />
        </div>

        <div>
          <label className="form-label mb-3 block">
            {texte.interestsLabel}
          </label>
          <div className="space-y-2">
            {INTEREST_OPTIONS.map((option) => (
              <label
                key={option.id}
                className="flex items-center gap-3 cursor-pointer group"
              >
                <input
                  type="checkbox"
                  checked={interests.includes(option.id)}
                  onChange={() => handleInterestToggle(option.id)}
                  disabled={status === 'loading'}
                  className="w-5 h-5 rounded border-pepe-line bg-transparent checked:bg-pepe-gold checked:border-pepe-gold cursor-pointer transition-colors"
                />
                <span className="text-sm text-pepe-t80 group-hover:text-pepe-white transition-colors">
                  {option.label}
                </span>
              </label>
            ))}
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={status === 'loading'}
          size="lg"
        >
          {status === 'loading' ? texte.loading : texte.submitExtended}
        </Button>

        {status === 'error' && (
          <p className="text-sm text-pepe-error">{errorMessage}</p>
        )}

        <p className="text-xs text-pepe-t48">
          {texte.privacyNoteExtended}
        </p>
      </form>
    </div>
  )
}
