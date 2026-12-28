/**
 * Datenschutz Page — localized wrapper.
 *
 * Der juristische Inhalt bleibt deutsch (rechtsverbindliche Fassung).
 * Auf /en/datenschutz erscheint zusätzlich ein Hinweis-Banner, der das klarstellt.
 */
/* eslint-disable react/no-unescaped-entities */

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import HeroSection from '@/components/custom/HeroSection'
import LegalEnNotice from '@/components/layout/LegalEnNotice'
import { isLocale, type Locale } from '@/i18n/config'
import { getDictionary } from '@/i18n/get-dictionary'
import { pageMetadata } from '@/lib/seo'
import { gutscheineAktiv } from '@/lib/gutscheine/konto'
import { DatenschutzGutscheine } from '@/components/gutscheine/RechtstexteGutscheine'
import { DatenschutzKursbuchung } from '@/components/legal/RechtstexteBuchung'
import { buchungAktiv } from '@/lib/buchung/schalter'

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang)) return {}
  const dict = await getDictionary(rawLang)
  return pageMetadata({
    lang: rawLang,
    path: '/datenschutz',
    title: dict.legal.datenschutz.meta.title,
    description: dict.legal.datenschutz.meta.description,
  })
}

export default async function DatenschutzPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang)) notFound()
  const lang: Locale = rawLang
  const dict = await getDictionary(lang)
  const buchung = buchungAktiv()

  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      {/* Hero Section */}
      <HeroSection
        title="Datenschutzerklärung"
        subtitle="Informationen zum Umgang mit Ihren personenbezogenen Daten"
        size="sm"
      />

      <div className="pt-8">
        <LegalEnNotice lang={lang} message={dict.legal.enDisclaimer} />
      </div>

      {/* Content */}
      <section className="py-20 md:py-32">
        <div className="stage-container">
          <div className="max-w-4xl mx-auto space-y-12">
            
            {/* 1. Verantwortlicher */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                1. Verantwortlicher
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Verantwortlich für die Datenverarbeitung auf dieser Website ist:
                </p>
                <div className="bg-[var(--pepe-black)]/50 border border-[var(--pepe-line)] rounded-lg p-6">
                  <p className="text-[var(--pepe-white)] font-semibold mb-2">Circus Akademie München e.V. (Zirkusakademie München e.V.)</p>
                  <p>Ranhazweg 18, 85521 Ottobrunn, Deutschland</p>
                  <p>E-Mail: <a href="mailto:info@pepe-dome.de" className="text-[var(--pepe-accent-text)] hover:underline">info@pepe-dome.de</a></p>
                </div>
                <p>
                  Einen Datenschutzbeauftragten haben wir nicht bestellt, da keine gesetzliche Pflicht besteht.
                </p>
              </div>
            </div>

            {/* 2. Allgemeine Hinweise zur Datenverarbeitung */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                2. Allgemeine Hinweise zur Datenverarbeitung
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Wir verarbeiten personenbezogene Daten, wenn du unsere Website nutzt, uns kontaktierst, Tickets/Angebote buchst oder unseren Newsletter abonnierst. Personenbezogene Daten sind z.B. Name, E-Mail-Adresse, Telefonnummer, IP-Adresse.
                </p>
                <div>
                  <h3 className="text-lg font-semibold text-[var(--pepe-white)] mb-3">Rechtsgrundlagen (Auswahl):</h3>
                  <ul className="list-disc pl-6 space-y-2">
                    <li>Art. 6 Abs. 1 lit. b DSGVO (Vertrag / vorvertragliche Maßnahmen)</li>
                    <li>Art. 6 Abs. 1 lit. a DSGVO (Einwilligung, z.B. Newsletter, Cookies/Tracking)</li>
                    <li>Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse, z.B. sichere Bereitstellung der Website)</li>
                    <li>Art. 6 Abs. 1 lit. c DSGVO (rechtliche Verpflichtung, z.B. Aufbewahrungsfristen)</li>
                  </ul>
                </div>
              </div>
            </div>

            {/* 3. Hosting (Vercel) und Server-Logfiles */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                3. Hosting (Vercel) und Server-Logfiles
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Unsere Website wird bei Vercel gehostet. Beim Aufruf der Website werden durch den Hosting-Anbieter und/oder durch uns technisch notwendige Daten verarbeitet (sog. Server-Logfiles), z.B.:
                </p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>IP-Adresse</li>
                  <li>Datum und Uhrzeit des Zugriffs</li>
                  <li>aufgerufene Seite/URL</li>
                  <li>Referrer-URL</li>
                  <li>Browser/Device/ Betriebssystem</li>
                  <li>Statuscodes / Datenmenge</li>
                </ul>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Zweck:</strong> Auslieferung der Website, Stabilität, Sicherheit, Fehleranalyse.<br />
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an sicherem Betrieb).
                </p>
                <p>
                  Dabei kann es zu Datenübermittlungen in Drittstaaten (insb. USA) kommen. Details dazu siehe Abschnitt „Drittlandübermittlung".
                </p>
              </div>
            </div>

            {/* 4. Cookies, Consent-Management */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                4. Cookies, Consent-Management
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Wir verwenden Cookies und ähnliche Technologien. Einige sind technisch notwendig, andere dienen Statistik/Marketing (z.B. Google Analytics, Meta Pixel).
                </p>
                <p>
                  Für nicht notwendige Cookies/Tools holen wir deine Einwilligung über unser eigenes Cookie-Banner ein. Wir setzen dafür keinen externen Consent-Anbieter ein: Deine Entscheidung wird ausschließlich lokal in deinem Browser gespeichert und an keinen Dritten übermittelt. Ohne deine Einwilligung werden Google Analytics und das Meta Pixel gar nicht erst geladen.<br />
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. a DSGVO (Einwilligung), § 25 Abs. 1 TDDDG (Einwilligung für Speicherung/Auslesen von Informationen).<br />
                  Technisch notwendige Cookies: Art. 6 Abs. 1 lit. f DSGVO und § 25 Abs. 2 TDDDG.
                </p>
                <p>
                  Du kannst deine Einwilligung jederzeit widerrufen oder ändern: über den Link „Cookie-Einstellungen“ ganz unten auf jeder Seite.
                </p>
              </div>
            </div>

            {/* 5. Schriften */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                5. Schriften
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Die Schriften dieser Website liegen auf unserem eigenen Webspace und werden von dort geladen. Beim Aufruf der Seiten wird dafür keine Verbindung zu Google aufgebaut.
                </p>
              </div>
            </div>

            {/* 6. Kontaktaufnahme */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                6. Kontaktaufnahme (Kontaktformular / E-Mail)
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Wenn du uns per Formular kontaktierst, verarbeiten wir die von dir eingegebenen Daten:
                </p>
                <ul className="list-disc pl-6 space-y-2">
                  <li>Name</li>
                  <li>E-Mail-Adresse</li>
                  <li>Telefonnummer</li>
                  <li>Nachricht</li>
                </ul>
                <p>
                  Die Übermittlung erfolgt per E-Mail. Zum Spam-Schutz nutzen wir einen Honeypot.
                </p>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Zweck:</strong> Bearbeitung deiner Anfrage.<br />
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. b DSGVO (vorvertraglich/vertraglich) oder Art. 6 Abs. 1 lit. f DSGVO (allgemeine Anfragen).<br />
                  <strong className="text-[var(--pepe-accent-text)]">Speicherdauer:</strong> 6 Monate (danach Löschung, sofern keine gesetzlichen Pflichten entgegenstehen).
                </p>
              </div>
            </div>

            {/* 7. Newsletter (Resend) */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                7. Newsletter (Resend)
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Den Newsletter verschicken wir über den Dienstleister Resend (Plus Five Five, Inc., USA). Die Anmeldung erfolgt per Double-Opt-In. Dabei verarbeiten wir deine E-Mail-Adresse, Anmelde- und Bestätigungszeitpunkte als Nachweis und, wenn du sie freiwillig angibst, deinen Namen und deine Interessen. Gespeichert werden die Daten in unserer Datenbank beim Dienstleister Supabase.
                </p>
                <p>
                  Außerdem messen wir, ob eine Ausgabe geöffnet und welche Links darin angeklickt werden (Erfolgsmessung).
                </p>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. a DSGVO (Einwilligung).<br />
                  Du kannst den Newsletter jederzeit über den Abmeldelink in jeder Ausgabe abbestellen. Zur Übermittlung in die USA siehe Abschnitt 17.
                </p>
              </div>
            </div>

            {/* 8. Tickets über "rausgegangen", Kurse über Eversports */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                8. Tickets über „rausgegangen“{!buchung && ' und Kurse über Eversports'}
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Für Ticketkäufe nutzen wir den Dienstleister rausgegangen. Dabei werden die für die Buchung erforderlichen Daten (z.B. Kontaktdaten, Ticketdaten, ggf. Zahlungsabwicklung über deren Systeme) verarbeitet.
                </p>
                {!buchung && (
                  <p>
                    Unsere eigenen Kurse buchst du über den Dienstleister Eversports. Dessen Buchungskalender ist auf unserer Trainingsseite eingebunden. Beim Aufruf dieser Seite wird deshalb eine Verbindung zu Eversports aufgebaut, dabei wird u.a. deine IP-Adresse übertragen. Buchst du einen Kurs, verarbeitet Eversports die dafür nötigen Daten und gibt sie an uns weiter.
                  </p>
                )}
                <p>
                  Die Luftakrobatik-Kurse von Aircrobatic Studios buchst du direkt auf der Website des Partners. Von uns aus führt nur ein Link dorthin. Für die Buchung gilt die Datenschutzerklärung des Partners.
                </p>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. b DSGVO (Vertragserfüllung).<br />
                  <strong className="text-[var(--pepe-accent-text)]">Speicherdauer:</strong> Rechnungen und andere Buchungsbelege 8 Jahre (gesetzliche Aufbewahrung).
                </p>
              </div>
            </div>

            {/* 9. Zahlungsabwicklung */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                9. Zahlungsabwicklung
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <div>
                  <h3 className="text-lg font-semibold text-[var(--pepe-white)] mb-3">Online-Zahlungen (je nach Buchungsweg):</h3>
                  <ul className="list-disc pl-6 space-y-2">
                    <li>PayPal</li>
                    <li>Stripe{buchung ? ' (Karte, Apple Pay, Google Pay, PayPal)' : ' (ohne Apple Pay/Google Pay)'}</li>
                  </ul>
                  <p className="mt-3">
                    Bei einer Zahlung werden die für die Zahlungsabwicklung erforderlichen Daten an den jeweiligen Zahlungsdienstleister übermittelt.<br />
                    <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. b DSGVO.
                  </p>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-[var(--pepe-white)] mb-3">Vor-Ort-Zahlungen:</h3>
                  <ul className="list-disc pl-6 space-y-2">
                    <li>EC-Karte über Zettle</li>
                  </ul>
                  <p className="mt-3">
                    Auch hier werden Zahlungsdaten zur Abwicklung verarbeitet.<br />
                    <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. b DSGVO.
                  </p>
                </div>
              </div>
            </div>

            {gutscheineAktiv() && <DatenschutzGutscheine />}
            {buchung && <DatenschutzKursbuchung />}

            {/* 10. Google Workspace */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                10. Google Workspace (Rechnungen/Organisation)
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Rechnungen und organisatorische Dokumente werden im Google Workspace gespeichert; für Fotos/Videos wird Google Drive genutzt (siehe auch Abschnitt Fotos/Videos).
                </p>
                <p>
                  Dabei kann es zu Drittlandübermittlungen (USA) kommen.<br />
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlagen:</strong> Art. 6 Abs. 1 lit. b DSGVO (Vertrag), Art. 6 Abs. 1 lit. c DSGVO (Aufbewahrung), Art. 6 Abs. 1 lit. f DSGVO (Organisation).
                </p>
              </div>
            </div>

            {/* 11. Webanalyse: Google Analytics */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                11. Webanalyse: Google Analytics
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Wir nutzen Google Analytics zur statistischen Auswertung der Website-Nutzung (z.B. Seitenaufrufe, Verweildauer, Interaktionen). Dabei werden u.a. Cookies/IDs eingesetzt, die eine Wiedererkennung ermöglichen können.
                </p>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. a DSGVO (Einwilligung über Cookie-Banner) und § 25 Abs. 1 TDDDG.<br />
                  Daten können in die USA übertragen werden. Details dazu siehe „Drittlandübermittlung".
                </p>
              </div>
            </div>

            {/* 12. Marketing: Meta Pixel */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                12. Marketing: Meta Pixel (Facebook/Instagram)
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Wir verwenden das Meta Pixel, um die Wirksamkeit von Werbemaßnahmen zu messen und Zielgruppen zu bilden (z.B. Conversion-Tracking, Remarketing).
                </p>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. a DSGVO (Einwilligung über Cookie-Banner) und § 25 Abs. 1 TDDDG.<br />
                  Dabei kann eine Datenübermittlung in die USA stattfinden.
                </p>
              </div>
            </div>

            {/* 13. Eingebettete Inhalte: YouTube und Google Maps */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                13. Eingebettete Inhalte: YouTube und Google Maps
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Auf unserer Website sind Inhalte von Drittanbietern eingebettet:
                </p>
                <div className="space-y-4">
                  <div>
                    <p className="font-semibold text-[var(--pepe-white)] mb-2">YouTube und Vimeo (Event-Trailer):</p>
                    <p>Trailer zu einzelnen Veranstaltungen liegen teilweise bei YouTube oder Vimeo. Diese Videos werden nicht automatisch geladen: Sie sehen zuerst nur ein Vorschaubild mit Startknopf. Erst wenn Sie den Trailer selbst starten, wird die Verbindung zum Anbieter aufgebaut und es können Daten (z.B. IP-Adresse, Nutzungsdaten) an YouTube/Google bzw. Vimeo übertragen werden. Videos, die auf unserem eigenen Server liegen, übertragen keine Daten an Dritte.</p>
                  </div>
                  <div>
                    <p className="font-semibold text-[var(--pepe-white)] mb-2">Google Maps:</p>
                    <p>Auf den Seiten „Kontakt“ und „Über uns“ ist eine Karte von Google eingebunden. Sie wird geladen, sobald sie in den sichtbaren Bereich kommt. Dabei wird deine IP-Adresse an Google übertragen.</p>
                  </div>
                </div>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Videos: Art. 6 Abs. 1 lit. a DSGVO (deine Einwilligung durch den Start des Videos). Karte: Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse, dass du uns im Park leicht findest).
                </p>
              </div>
            </div>

            {/* 14. Social Media Links */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                14. Social Media Links
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Im Footer verlinken wir auf unsere Social-Media-Profile. Es handelt sich um reine Links (keine automatisch ladenden Feeds/Plugins). Beim Laden unserer Website werden dadurch nicht automatisch Daten an die Plattformen übertragen, sondern erst beim Anklicken des Links.
                </p>
              </div>
            </div>

            {/* 15. Foto- und Videoaufnahmen */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                15. Foto- und Videoaufnahmen bei Veranstaltungen/Workshops
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Bei Veranstaltungen/Workshops werden Fotos/Videos nur erstellt, wenn wir vorher um Einverständnis bitten. Personen, die nicht aufgenommen werden möchten, werden nicht abgelichtet. Für eine Veröffentlichung (Website/Social Media) fragen wir zusätzlich gesondert.
                </p>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. a DSGVO (Einwilligung).<br />
                  <strong className="text-[var(--pepe-accent-text)]">Speicherung:</strong> Google Drive.<br />
                  <strong className="text-[var(--pepe-accent-text)]">Zugriff:</strong> Team sowie der jeweilige Fotograf; Fotografen erhalten Zugriff nur auf den jeweiligen Ordner.
                </p>
              </div>
            </div>

            {/* 16. Admin-Bereich */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                16. Admin-Bereich (Artikel/Newsletter)
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Es gibt einen internen Admin-Bereich zur Pflege von Artikeln und Newsletter-Inhalten. Dabei werden Zugangsdaten und Nutzungsdaten im Rahmen der Administration verarbeitet.
                </p>
                <p>
                  <strong className="text-[var(--pepe-accent-text)]">Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. f DSGVO (sicherer Betrieb/Administration) sowie ggf. Art. 6 Abs. 1 lit. b DSGVO (vertragliche/organisatorische Erfordernisse).
                </p>
              </div>
            </div>

            {/* 17. Drittlandübermittlung */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                17. Drittlandübermittlung (insb. USA)
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Einige eingesetzte Dienstleister können Daten in Drittländer (insbesondere USA) übermitteln oder dort verarbeiten (z.B. Vercel, Supabase, Resend, Stripe, Google/YouTube/Maps, Google Analytics, Meta, Google Workspace/Drive).
                </p>
                <p>
                  Supabase speichert unsere Datenbank, darin auch Newsletter-Anmeldungen und Bestellungen. Resend verschickt unsere E-Mails. Stripe wickelt Online-Zahlungen ab, unser Vertragspartner ist dort Stripe Payments Europe, Limited in Irland, eine Übermittlung in die USA ist möglich.
                </p>
                <p>
                  Soweit erforderlich, erfolgen Übermittlungen auf Grundlage geeigneter Garantien (z.B. EU-Standardvertragsklauseln) und ggf. zusätzlicher Schutzmaßnahmen, sofern der Anbieter diese bereitstellt.
                </p>
              </div>
            </div>

            {/* 18. Speicherdauer */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                18. Speicherdauer
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <ul className="list-disc pl-6 space-y-3">
                  <li><strong className="text-[var(--pepe-accent-text)]">Kontaktanfragen:</strong> 6 Monate</li>
                  <li><strong className="text-[var(--pepe-accent-text)]">Rechnungen und andere Buchungsbelege:</strong> 8 Jahre (gesetzliche Aufbewahrung)</li>
                  {buchung && (
                    <li><strong className="text-[var(--pepe-accent-text)]">Kundenkonto, Kündigungen und Widerrufe:</strong> 3 Jahre ab Jahresende, siehe Abschnitt 9b</li>
                  )}
                  <li><strong className="text-[var(--pepe-accent-text)]">Newsletterdaten:</strong> bis zum Widerruf der Einwilligung / Abmeldung (Nachweisdaten können länger gespeichert werden, soweit erforderlich)</li>
                </ul>
              </div>
            </div>

            {/* 19. Deine Rechte */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                19. Deine Rechte
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Du hast nach DSGVO insbesondere folgende Rechte:
                </p>
                <ul className="list-disc pl-6 space-y-3">
                  <li>Auskunft (Art. 15 DSGVO)</li>
                  <li>Berichtigung (Art. 16 DSGVO)</li>
                  <li>Löschung (Art. 17 DSGVO)</li>
                  <li>Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
                  <li>Datenübertragbarkeit (Art. 20 DSGVO)</li>
                  <li>Widerspruch gegen Verarbeitung auf Basis berechtigter Interessen (Art. 21 DSGVO)</li>
                  <li>Widerruf von Einwilligungen jederzeit (Art. 7 Abs. 3 DSGVO)</li>
                </ul>
                <p className="mt-6 pt-6 border-t border-[var(--pepe-line)]">
                  Außerdem hast du das Recht, dich bei einer Datenschutzaufsichtsbehörde zu beschweren (Art. 77 DSGVO).
                </p>
              </div>
            </div>

            {/* 20. Datensicherheit */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                20. Datensicherheit
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Wir treffen angemessene technische und organisatorische Maßnahmen, um deine Daten zu schützen (z.B. Zugriffsbeschränkungen, Rollen/Rechte).
                </p>
              </div>
            </div>

            {/* 21. Änderungen dieser Datenschutzerklärung */}
            <div className="bg-[var(--pepe-ink)] border border-[var(--pepe-line)] rounded-2xl p-8 md:p-12 shadow-xl">
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--pepe-white)] mb-8">
                21. Änderungen dieser Datenschutzerklärung
              </h2>
              
              <div className="space-y-6 text-[var(--pepe-t80)] leading-relaxed">
                <p>
                  Wir passen diese Datenschutzerklärung an, wenn sich die Website, eingesetzte Dienste oder rechtliche Anforderungen ändern.
                </p>
              </div>
            </div>

          </div>
        </div>
      </section>
    </div>
  )
}
