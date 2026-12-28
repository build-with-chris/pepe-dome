/**
 * Footer component matching PEPE Shows design
 * 3-column layout: Brand | Navigation columns | Contact
 */
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { InstagramIcon } from '@/components/icons/InstagramIcon'
import { useTranslation } from 'react-i18next'
import SignupForm from '@/components/newsletter/SignupForm'
import SupporterLogos from '@/components/custom/SupporterLogos'
import SiteCredit from '@/components/layout/SiteCredit'
import { openConsentSettings } from '@/lib/consent'
import { LOCALES, localizedHref, type Locale } from '@/i18n/config'

function localeFromPathname(pathname: string | null): Locale {
  const seg = pathname?.split('/')[1] ?? ''
  return (LOCALES as readonly string[]).includes(seg) ? (seg as Locale) : 'de'
}

/** `mitBuchung` kommt vom Server-Geruest, siehe Navbar.tsx. */
export default function Footer({
  mitBuchung = false,
  mitGutschein = false,
}: {
  mitBuchung?: boolean
  /** Neue Abonnent:innen bekommen 5 € für eine Show. */
  mitGutschein?: boolean
}) {
  const { i18n } = useTranslation()
  const pathname = usePathname()
  const lang = localeFromPathname(pathname)
  // Sprache aus dem Pfad, nicht aus dem Browser: sonst kommt /en mit
  // deutscher Fusszeile aus dem Server. Siehe usePageT in Navbar.tsx.
  const t = i18n.getFixedT(lang)
  const href = (p: string) => localizedHref(lang, p)
  return (
    <footer className="footer">
      <div className="stage-container">
        <div className="footer-content">
          {/* Brand Section */}
          <div className="footer-brand">
            <img
              src="/PEPE_logos_dome.svg"
              alt="Pepe Dome Logo"
              style={{ height: '96px', width: 'auto', marginBottom: '1.5rem' }}
            />

            {/* Instagram */}
            <div className="mb-8">
              <a
                href="https://www.instagram.com/pepe_arts/"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-social-link inline-flex"
                style={{
                  gap: '0.5rem',
                  alignItems: 'baseline'
                }}
              >
                <InstagramIcon
                  style={{
                    width: '0.875rem',
                    height: '0.875rem',
                    color: '#016dca',
                    flexShrink: 0
                  }}
                />
                <span>@pepe_arts</span>
              </a>
            </div>

            {/* Newsletter */}
            <div className="footer-newsletter">
              <h2 className="footer-newsletter-title">{t('footer.newsletter', 'Newsletter')}</h2>
              <SignupForm
                variant="simple"
                source="footer"
                lang={lang}
                contextMessage={
                  mitGutschein
                    ? lang === 'en'
                      ? 'New here? You will get €5 off your first show: for a ticket from €15 at the box office, valid for 6 months.'
                      : 'Neu dabei? Dann bekommst du 5 € für deine erste Show: für ein Ticket ab 15 € an der Abendkasse, 6 Monate gültig.'
                    : t(
                        'footer.newsletterContext',
                        'Bleib auf dem Laufenden mit News zu Events, Shows und Workshops.'
                      )
                }
              />
            </div>
          </div>

          {/* Main Links */}
          <div className="footer-links">
            <div className="footer-group">
              <h2 className="footer-title">{t('footer.navigation', 'Navigation')}</h2>
              <div className="footer-link-group">
                <Link href={href('/events')} className="footer-link">{t('navigation.events', 'Events')}</Link>
                {/* Training und Café fehlten hier, obwohl beide eigene Seiten
                    haben und in der Kopfzeile stehen. Wer unten sucht, kam nicht
                    hin. */}
                <Link href={href('/training')} className="footer-link">{t('navigation.training', 'Training')}</Link>
                <Link href={href('/cafe')} className="footer-link">{t('navigation.cafe', 'Café')}</Link>
                <Link href={href('/galerie')} className="footer-link">{t('navigation.gallery', 'Galerie')}</Link>
                <Link href={href('/news')} className="footer-link">{t('navigation.news', 'News')}</Link>
                <Link href={href('/newsletter')} className="footer-link">{t('footer.newsletter', 'Newsletter')}</Link>
                <Link href={href('/about')} className="footer-link">{t('navigation.about', 'Über uns')}</Link>
              </div>
            </div>

            <div className="footer-group">
              <h2 className="footer-title">{t('footer.ecosystem', 'PEPE Ecosystem')}</h2>
              <div className="footer-link-group">
                <a href="https://pepeshows.de" target="_blank" rel="noopener noreferrer" className="footer-link">
                  PEPE Shows
                </a>
                <a href="https://pepearts.de" target="_blank" rel="noopener noreferrer" className="footer-link">
                  PEPE Arts
                </a>
                <Link href={href('/contact')} className="footer-link">{t('navigation.contact', 'Kontakt')}</Link>
              </div>
            </div>
          </div>

          {/* Contact Info */}
          <div className="footer-group">
            <h2 className="footer-title">{t('navigation.contact', 'Kontakt')}</h2>
            <div className="footer-link-group">
              <a href="mailto:info@pepe-dome.de" className="footer-link">
                info@pepe-dome.de
              </a>
              <a href="tel:+491796990707" className="footer-link">
                +49 179 699 0707
              </a>
              <div className="footer-link">
                PEPE Arts
              </div>
              <div className="footer-link">
                Ostpark
              </div>
              <div className="footer-link">
                {t('footer.city', '81735 München')}
              </div>
            </div>
          </div>
        </div>

        {/* Förderer. Stehen auf jeder Seite, nicht nur unter „Über uns“: wer
            wissen will, wer hinter dem Dome steht, schaut zuerst nach unten. */}
        <div className="border-t border-[var(--pepe-line)] pt-8 pb-2 mt-4">
          <p className="mb-5 text-center text-xs font-semibold uppercase tracking-widest text-[var(--pepe-t64)]">
            {t('footer.supporters', 'Unterstützt von')}
          </p>
          <SupporterLogos variant="footer" lang={lang} />
        </div>

        {/* Footer Bottom */}
        <div className="footer-bottom">
          <p className="footer-copyright">
            &copy; {new Date().getFullYear()} PEPE Dome. {t('footer.rights', 'Alle Rechte vorbehalten.')}
          </p>
          <div className="footer-legal">
            <Link href={href('/impressum')} className="footer-legal-link">{t('footer.legal.imprint', 'Impressum')}</Link>
            <Link href={href('/datenschutz')} className="footer-legal-link">{t('footer.legal.privacy', 'Datenschutz')}</Link>
            <Link href={href('/agb')} className="footer-legal-link">{t('footer.legal.terms', 'AGB')}</Link>
            {/* Kuendigen muss ohne Anmeldung von jeder Seite aus erreichbar sein. */}
            {mitBuchung && (
              <>
                <Link href={href('/vertrag')} className="footer-legal-link">
                  {lang === 'en' ? 'Cancel contracts here' : 'Verträge hier kündigen'}
                </Link>
                <Link href={`${href('/vertrag')}?art=widerruf`} className="footer-legal-link">
                  {lang === 'en' ? 'Withdraw from contract' : 'Vertrag widerrufen'}
                </Link>
              </>
            )}
            {/* Widerruf muss so leicht erreichbar sein wie die Einwilligung selbst. */}
            <button
              type="button"
              onClick={openConsentSettings}
              className="footer-legal-link"
            >
              {t('footer.legal.cookies', 'Cookie-Einstellungen')}
            </button>
            <Link href="/admin/sign-in" className="footer-legal-link">{t('footer.legal.login', 'Login')}</Link>
          </div>
        </div>

        {/* Wer die Seite gebaut hat. Eigene Zeile unter den Pflichtlinks,
            damit der Hinweis nicht zwischen Impressum und Login untergeht. */}
        <div className="footer-credit">
          <SiteCredit onDark lang={lang} />
        </div>
      </div>
    </footer>
  )
}
