/**
 * Gutscheine: Ticket-Pakete zum Verschenken, bezahlt per Überweisung.
 *
 * Die Seite gibt es nur, solange der Verkauf eingeschaltet ist
 * (`GUTSCHEINE_AKTIV`, siehe src/lib/gutscheine/konto.ts). Sonst 404.
 */
import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import HeroSection from '@/components/custom/HeroSection'
import GutscheinBestellung from '@/components/gutscheine/GutscheinBestellung'
import { isLocale, type Locale } from '@/i18n/config'
import { gutscheineAktiv } from '@/lib/gutscheine/konto'
import { PAKETE, REGULAER_CENT, datumKurz, euro, gueltigBis, vorteil } from '@/lib/gutscheine/pakete'

// Der Schalter wird bei jedem Aufruf gelesen, nicht beim Build.
export const dynamic = 'force-dynamic'

type Content = {
  meta: { title: string; description: string }
  hero: { title: string; subtitle: string }
  stepsTitle: string
  steps: string[]
  factsTitle: string
  facts: (bis: string) => string[]
  musterAlt: string
  musterCaption: string
  faqTitle: string
  faq: { frage: string; antwort: string }[]
}

/**
 * „Im Paket mit 2 Tickets zahlst du 30,00 € statt 36,00 €, also 15,00 € pro
 * Ticket.“ Aus den Zahlen in pakete.ts gerechnet, damit Text und Preis nie
 * auseinanderlaufen.
 */
function preisSaetze(lang: Locale): string {
  return PAKETE.map((paket) => {
    const { regulaerCent, proTicketCent } = vorteil(paket)
    const [preis, statt, einzeln] = [paket.preisCent, regulaerCent, proTicketCent].map((cent) =>
      euro(cent, lang)
    )
    return lang === 'en'
      ? `With the package of ${paket.tickets} tickets you pay ${preis} instead of ${statt}, that is ${einzeln} per ticket.`
      : `Im Paket mit ${paket.tickets} Tickets zahlst du ${preis} statt ${statt}, also ${einzeln} pro Ticket.`
  }).join(' ')
}

const content: Record<Locale, Content> = {
  de: {
    meta: {
      title: 'Gutscheine · Pepe Dome München',
      description:
        'Zirkus verschenken: Gutschein für 2 oder 4 Tickets im Pepe Dome im Ostpark München. Mit persönlicher Widmung als PDF.',
    },
    hero: {
      title: 'Gutscheine',
      subtitle: 'Einen Abend im Pepe Dome verschenken: Tickets für eine Show nach Wahl.',
    },
    stepsTitle: 'So läuft es ab',
    steps: [
      'Paket wählen, Widmung eintragen und bestellen.',
      'Den Betrag überweisen. Die Bankdaten bekommst du sofort und zusätzlich per Mail.',
      'Sobald das Geld bei uns eingegangen ist, schicken wir dir den Gutschein als PDF.',
      'An der Abendkasse wird der Gutschein gegen Tickets getauscht.',
    ],
    factsTitle: 'Gut zu wissen',
    facts: (bis) => [
      'Der Gutschein gilt für alle Shows im Pepe Dome, solange es für den Abend noch Plätze gibt.',
      `Wer jetzt bestellt und bezahlt, kann den Gutschein bis ${bis} einlösen.`,
      'Eine Überweisung ist ein paar Tage unterwegs. Brauchst du den Gutschein zu einem bestimmten Tag, bestell rechtzeitig.',
    ],
    musterAlt:
      'Muster eines Gutscheins: Der beleuchtete Pepe Dome an einem Winterabend im Schnee, darüber der Schriftzug „Gutschein für 2 Tickets“, darunter Widmung und Gutscheinnummer.',
    musterCaption: 'So sieht der Gutschein aus. Name und Gruß trägst du selbst ein.',
    faqTitle: 'Häufige Fragen',
    faq: [
      {
        frage: 'Was spare ich mit einem Gutschein?',
        antwort: `Ein reguläres Ticket kostet ${euro(REGULAER_CENT, 'de')}. ${preisSaetze('de')}`,
      },
      {
        frage: 'Muss die Person, deren Name auf dem Gutschein steht, selbst kommen?',
        antwort:
          'Nein. Der Name ist eine Widmung, damit der Gutschein als Geschenk schöner aussieht. Die Tickets sind an keinen Namen gebunden. Einlösen kann den Gutschein, wer ihn an der Abendkasse vorzeigt.',
      },
      {
        frage: 'Ich verschenke 4 Tickets. Muss ich vier Namen angeben?',
        antwort:
          'Nein. Ein Name reicht, zum Beispiel „Für Familie Huber“, und auch der ist freiwillig. Wer am Abend mitkommt, entscheiden die Beschenkten selbst.',
      },
      {
        frage: 'Wann gibt es wieder Shows?',
        antwort:
          'Über den Winter bauen wir den Dome um. Shows spielen wir wieder ab April 2027. Die Termine stehen dann unter „Events“.',
      },
    ],
  },
  en: {
    meta: {
      title: 'Vouchers · Pepe Dome Munich',
      description:
        'Give circus as a gift: a voucher for 2 or 4 tickets at the Pepe Dome in Ostpark, Munich. With a personal dedication, as a PDF.',
    },
    hero: {
      title: 'Vouchers',
      subtitle: 'Give an evening at the Pepe Dome: tickets for a show of their choice.',
    },
    stepsTitle: 'How it works',
    steps: [
      'Choose a package, add a dedication and place your order.',
      'Transfer the amount. You get the bank details right away and by email.',
      'As soon as your payment has arrived, we send you the voucher as a PDF.',
      'The voucher is exchanged for tickets at the box office.',
    ],
    factsTitle: 'Good to know',
    facts: (bis) => [
      'The voucher is valid for all shows at the Pepe Dome, as long as seats are available that evening.',
      `If you order and pay now, the voucher can be redeemed until ${bis}.`,
      'A bank transfer takes a few days. If you need the voucher by a certain date, order in good time.',
    ],
    musterAlt:
      'Sample voucher: the illuminated Pepe Dome on a snowy winter evening, with the words "Gutschein für 2 Tickets" above and a dedication and voucher number below.',
    musterCaption: 'This is what the voucher looks like. You add the name and greeting yourself.',
    faqTitle: 'Frequently asked questions',
    faq: [
      {
        frage: 'How much do I save with a voucher?',
        antwort: `A regular ticket costs ${euro(REGULAER_CENT, 'en')}. ${preisSaetze('en')}`,
      },
      {
        frage: 'Does the person named on the voucher have to come in person?',
        antwort:
          'No. The name is a dedication that makes the voucher nicer as a gift. The tickets are not tied to any name. Whoever shows the voucher at the box office can redeem it.',
      },
      {
        frage: 'I am giving 4 tickets. Do I have to enter four names?',
        antwort:
          'No. One name is enough, for example "For the Huber family", and even that is optional. The people you give it to decide who comes along.',
      },
      {
        frage: 'When are the next shows?',
        antwort:
          'We are rebuilding the Dome over the winter. Shows start again in April 2027. You will find the dates under "Events".',
      },
    ],
  },
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>
}): Promise<Metadata> {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang) || !gutscheineAktiv()) return {}
  const c = content[rawLang]
  return {
    title: c.meta.title,
    description: c.meta.description,
    alternates: { canonical: `https://www.pepe-dome.de/${rawLang}/gutscheine` },
  }
}

export default async function GutscheinePage({
  params,
}: {
  params: Promise<{ lang: string }>
}) {
  const { lang: rawLang } = await params
  if (!isLocale(rawLang) || !gutscheineAktiv()) notFound()
  const lang: Locale = rawLang
  const c = content[lang]
  const bis = datumKurz(gueltigBis(new Date()))

  return (
    <div className="min-h-screen bg-[var(--pepe-black)]">
      <HeroSection title={c.hero.title} subtitle={c.hero.subtitle} size="sm" />

      <section className="py-12 md:py-20">
        <div className="stage-container">
          <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
            <div className="space-y-8">
              <figure>
                <Image
                  src="/gutscheine/gutschein-muster.jpg"
                  alt={c.musterAlt}
                  width={900}
                  height={1273}
                  sizes="(min-width: 1024px) 400px, 90vw"
                  className="w-full max-w-sm rounded-xl border border-[var(--pepe-line)] shadow-xl"
                  priority
                />
                <figcaption className="mt-3 text-sm text-[var(--pepe-t64)]">
                  {c.musterCaption}
                </figcaption>
              </figure>

              <div>
                <h2 className="mb-3 text-xl font-bold text-[var(--pepe-white)]">{c.stepsTitle}</h2>
                <ol className="list-decimal space-y-2 pl-5 text-[var(--pepe-t80)]">
                  {c.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>

              <div>
                <h2 className="mb-3 text-xl font-bold text-[var(--pepe-white)]">{c.factsTitle}</h2>
                <ul className="list-disc space-y-2 pl-5 text-[var(--pepe-t80)]">
                  {c.facts(bis).map((fact) => (
                    <li key={fact}>{fact}</li>
                  ))}
                </ul>
              </div>
            </div>

            <GutscheinBestellung lang={lang} />
          </div>

          <div className="mx-auto mt-16 max-w-3xl">
            <h2 className="mb-5 text-2xl font-bold text-[var(--pepe-white)]">{c.faqTitle}</h2>
            <div className="space-y-3">
              {c.faq.map(({ frage, antwort }) => (
                <details
                  key={frage}
                  className="group rounded-xl border border-[var(--pepe-line)] bg-[var(--pepe-ink)] px-5 py-4"
                >
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-semibold text-[var(--pepe-white)] [&::-webkit-details-marker]:hidden">
                    {frage}
                    <span
                      aria-hidden="true"
                      className="mt-0.5 text-[var(--pepe-accent-text)] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-[var(--pepe-t80)]">{antwort}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
