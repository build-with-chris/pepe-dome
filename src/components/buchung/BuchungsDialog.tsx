'use client'

/**
 * Buchen ohne Seitenwechsel: ansehen, anmelden, Kind wählen, bezahlen.
 *
 * Welcher Schritt dran ist, ergibt sich aus der Antwort des Servers. Nach
 * jedem Fehler wird der Termin neu geladen, denn oft hat sich etwas geändert,
 * etwa weil der letzte Platz gerade weg ist.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { localizedHref, type Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import type { Tarif } from '@/lib/buchung/tarife'
import { berlinUhrzeit, datumText, terminText } from '@/lib/buchung/zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { kursText } from '@/lib/kurse-en'
import Anmeldung from './Anmeldung'
import { Erfolg, Fehler, KNOPF, KNOPF_ZWEIT } from './bausteine'
import BuchenFormular, { OhneEinzelpreis } from './BuchenFormular'
import { Fenster, schliesse } from './Fenster'
import { KindWahl } from './KindWahl'
import { LAGE_FARBE, lageText, type TerminAntwort } from './typen'
import { leiteWeiter, useSenden } from './useSenden'

const texte = {
  de: {
    titel: 'Kurs buchen',
    laedt: 'Der Termin wird geladen…',
    nochmal: 'Noch einmal versuchen',
    zeit: (tag: string, von: string, bis: string) => `${tag}, ${von} bis ${bis} Uhr`,
    mit: 'Mit',
    preise: 'Preise',
    abgesagt: 'Dieser Termin fällt aus.',
    geschlossen: 'Für diesen Termin kannst du nicht mehr buchen.',
    anmelden: 'Zum Buchen anmelden',
    anmeldenWarteliste: 'Für die Warteliste anmelden',
    eltern: 'Du buchst für dein Kind? Melde dich mit deiner eigenen E-Mail-Adresse an. Dein Kind trägst du danach ein.',
    schonGebucht: 'Dieser Termin ist schon gebucht.',
    zumKonto: 'Zu deinem Konto',
    angebot: (bis: string) => `Ein Platz ist für dich frei. Er bleibt bis ${bis} für dich reserviert.`,
    wartet: 'Du stehst auf der Warteliste. Wird ein Platz frei, schreiben wir dir eine Mail.',
    voll: 'Der Kurs ist ausgebucht. Auf der Warteliste bekommst du eine Mail, sobald ein Platz für dich frei ist. Gebucht ist erst, wenn du dann selbst buchst.',
    warteliste: 'Auf die Warteliste',
    moment: 'Einen Moment…',
    gebucht: 'Dein Platz ist gebucht',
    gebuchtText: 'Die Bestätigung kommt auch per Mail.',
    vorOrt: (preis: string) => `Bitte bezahl ${preis} vor Ort.`,
    kalender: 'Kalenderdatei laden',
    aufListe: 'Du stehst auf der Warteliste',
    aufListeText: 'Wird ein Platz frei, bekommst du eine Mail. In der Mail steht, bis wann du buchen kannst.',
    schliessen: 'Schließen',
  },
  en: {
    titel: 'Book a class',
    laedt: 'Loading the class…',
    nochmal: 'Try again',
    zeit: (tag: string, von: string, bis: string) => `${tag}, ${von} to ${bis}`,
    mit: 'With',
    preise: 'Prices',
    abgesagt: 'This class has been cancelled.',
    geschlossen: 'Booking for this class is closed.',
    anmelden: 'Sign in to book',
    anmeldenWarteliste: 'Sign in to join the waiting list',
    eltern: 'Booking for your child? Sign in with your own email address. You add your child afterwards.',
    schonGebucht: 'This class is already booked.',
    zumKonto: 'Go to your account',
    angebot: (bis: string) => `A place is available for you. It is reserved for you until ${bis}.`,
    wartet: 'You are on the waiting list. If a place becomes available, we will send you an email.',
    voll: 'This class is full. On the waiting list you get an email as soon as a place is available for you. Nothing is booked until you book it yourself.',
    warteliste: 'Join the waiting list',
    moment: 'One moment…',
    gebucht: 'Your place is booked',
    gebuchtText: 'We will also send you a confirmation by email.',
    vorOrt: (preis: string) => `Please pay ${preis} on site.`,
    kalender: 'Download calendar file',
    aufListe: 'You are on the waiting list',
    aufListeText: 'If a place becomes available, you get an email. It tells you how long you have to book.',
    schliessen: 'Close',
  },
}

type Ergebnis = { art: 'gebucht'; buchung: string; vorOrtCent: number } | { art: 'warteliste' }

export default function BuchungsDialog({
  lang,
  terminId,
  onClose,
}: {
  lang: Locale
  terminId: string
  onClose: () => void
}) {
  const t = texte[lang]
  const [stand, setStand] = useState<{ kind: string | null; antwort: TerminAntwort } | null>(null)
  // Nur bei Workshops: Der Platz ist für die angemeldete Person selbst.
  const [selbst, setSelbst] = useState(false)
  const [laedt, setLaedt] = useState(true)
  const [ladeFehler, setLadeFehler] = useState<string | null>(null)
  const [ergebnis, setErgebnis] = useState<Ergebnis | null>(null)
  const nummer = useRef(0)
  const { sendet, fehler, setFehler, sende } = useSenden()

  const lade = useCallback(
    async (wunsch: string | null, fuerMich = false) => {
      const meine = ++nummer.current
      const hole = (kind: string | null) =>
        anfrage<TerminAntwort>(
          `/api/buchung/termine/${encodeURIComponent(terminId)}${kind ? `?kind=${encodeURIComponent(kind)}` : ''}`,
          { sprache: lang }
        )
      setLaedt(true)
      setLadeFehler(null)
      try {
        let kind = wunsch
        let antwort = await hole(kind)
        // Bei nur einem Kind ist die Wahl klar. Die Bezahlarten hängen am Kind.
        const mitKind = antwort.termin.fuerKinder || (antwort.termin.auchKinder && !fuerMich)
        if (mitKind && !kind && antwort.kinder.length === 1) {
          kind = antwort.kinder[0].id
          antwort = await hole(kind)
        }
        if (meine === nummer.current) setStand({ kind, antwort })
      } catch (e) {
        if (meine === nummer.current) setLadeFehler((e as Error).message)
      } finally {
        if (meine === nummer.current) setLaedt(false)
      }
    },
    [terminId, lang]
  )
  useEffect(() => {
    void lade(null)
  }, [lade])

  const kind = stand?.kind ?? null

  async function schicke(aktion: () => Promise<void>) {
    const code = await sende(aktion)
    // Ohne Anmeldung kennt der Server das Kind nicht mehr.
    if (code && code !== 'LAEUFT') await lade(code === 'NICHT_ANGEMELDET' ? null : kind, selbst)
  }

  const buche = (tarif: Tarif) =>
    schicke(async () => {
      const { buchung, weiter } = await anfrage<{ buchung: string; weiter: string | null }>('/api/buchung/buchen', {
        sprache: lang,
        body: { sessionId: terminId, participantId: kind, tarif: { art: tarif.art, id: tarif.id }, agb: true },
      })
      if (weiter) await leiteWeiter(weiter)
      else setErgebnis({ art: 'gebucht', buchung, vorOrtCent: tarif.priceCent })
    })

  const warte = () =>
    schicke(async () => {
      await anfrage('/api/buchung/warteliste', {
        sprache: lang,
        body: { sessionId: terminId, participantId: kind },
      })
      setErgebnis({ art: 'warteliste' })
    })

  if (!stand) {
    return (
      <Fenster lang={lang} titel={t.titel} onClose={onClose}>
        {ladeFehler ? (
          <div className="grid gap-4">
            <Fehler text={ladeFehler} />
            <button type="button" disabled={laedt} onClick={() => void lade(null)} className={KNOPF_ZWEIT}>
              {t.nochmal}
            </button>
          </div>
        ) : (
          <p role="status">{t.laedt}</p>
        )}
      </Fenster>
    )
  }

  const { termin, angemeldet, name, kinder } = stand.antwort
  const angebotBis = termin.warteliste?.angebotBis ?? null
  const voll = termin.lage === 'AUSGEBUCHT' && !angebotBis
  const vorbei = termin.lage === 'ABGESAGT' || termin.lage === 'GESCHLOSSEN'

  const kontoLink = (
    <Link href={localizedHref(lang, '/konto')} className={KNOPF_ZWEIT}>
      {t.zumKonto}
    </Link>
  )
  const hinweisMitKonto = (text: string) => (
    <div className="grid gap-4">
      <p role="status">{text}</p>
      {kontoLink}
    </div>
  )

  function schritt(): ReactNode {
    if (ergebnis) {
      return (
        <div className="grid gap-4">
          {ergebnis.art === 'gebucht' ? (
            <Erfolg titel={t.gebucht}>
              <p>{t.gebuchtText}</p>
              {ergebnis.vorOrtCent > 0 && <p>{t.vorOrt(euro(ergebnis.vorOrtCent, lang))}</p>}
            </Erfolg>
          ) : (
            <Erfolg titel={t.aufListe}>
              <p>{t.aufListeText}</p>
            </Erfolg>
          )}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {ergebnis.art === 'gebucht' && (
              <a href={`/api/buchung/buchungen/${ergebnis.buchung}/kalender`} className={KNOPF_ZWEIT}>
                {t.kalender}
              </a>
            )}
            {kontoLink}
            <button type="button" onClick={schliesse} className={KNOPF_ZWEIT}>
              {t.schliessen}
            </button>
          </div>
        </div>
      )
    }
    // Erst die Person, dann alles Weitere. Die Auswahl steht darüber.
    if (name && !kind && (termin.fuerKinder || (termin.auchKinder && !selbst))) return null
    if (termin.gebucht) return hinweisMitKonto(t.schonGebucht)
    if (vorbei) return <p>{termin.lage === 'ABGESAGT' ? t.abgesagt : t.geschlossen}</p>
    // Dafür soll sich niemand erst anmelden müssen.
    if (!angemeldet && termin.tarife.length === 0) return <OhneEinzelpreis lang={lang} termin={termin} />
    if (!angemeldet || !name) {
      return (
        <div className="grid gap-3">
          <h3 className="text-lg font-bold text-[var(--pepe-white)]">{voll ? t.anmeldenWarteliste : t.anmelden}</h3>
          {termin.auchKinder && <p>{t.eltern}</p>}
          <Anmeldung lang={lang} start={angemeldet ? 'name' : 'mail'} onFertig={() => lade(null)} />
        </div>
      )
    }
    if (voll && termin.warteliste) return hinweisMitKonto(t.wartet)
    if (voll) {
      return (
        <div className="grid gap-4">
          <p>{t.voll}</p>
          <button type="button" disabled={sendet || laedt} onClick={() => void warte()} className={KNOPF}>
            {sendet ? t.moment : t.warteliste}
          </button>
        </div>
      )
    }
    return (
      <div className="grid gap-4">
        {angebotBis && (
          <p className="font-semibold text-[var(--pepe-white)]">
            {t.angebot(terminText(new Date(angebotBis), lang))}
          </p>
        )}
        <BuchenFormular
          key={kind ?? 'ich'}
          lang={lang}
          termin={termin}
          sendet={sendet || laedt}
          onBuche={(tarif) => void buche(tarif)}
        />
      </div>
    )
  }

  const beginn = new Date(termin.beginn)
  return (
    <Fenster lang={lang} titel={kursText(termin.kurs, lang)} onClose={onClose}>
      <div className="grid gap-5">
        <div className="grid gap-1">
          <p className="font-semibold text-[var(--pepe-white)]">
            {t.zeit(datumText(beginn, lang, true), berlinUhrzeit(beginn), berlinUhrzeit(new Date(termin.ende)))}
          </p>
          <p>
            {t.mit} {termin.trainer}
            {termin.alter && `, ${kursText(termin.alter, lang)}`}
          </p>
          {!ergebnis && !angebotBis && (
            <p className={`font-semibold ${LAGE_FARBE[termin.lage]}`}>
              {lageText(lang, termin.lage, termin.freiePlaetze)}
            </p>
          )}
          {termin.hinweis && <p className="text-[var(--pepe-warning)]">{kursText(termin.hinweis, lang)}</p>}
        </div>

        {!angemeldet && (
          <>
            <p className="text-sm whitespace-pre-line">{kursText(termin.beschreibung, lang)}</p>
            {!vorbei && <Preise lang={lang} titel={t.preise} tarife={termin.tarife} />}
          </>
        )}

        {!ergebnis && !vorbei && name && (termin.fuerKinder || termin.auchKinder) && (
          <KindWahl
            lang={lang}
            kinder={kinder}
            kind={kind}
            gesperrt={laedt || sendet}
            auchIch={termin.auchKinder}
            selbst={selbst}
            onNeu={() => {
              setFehler(null)
              setSelbst(false)
              setStand((s) => s && { ...s, kind: null })
            }}
            onWahl={(id) => {
              setFehler(null)
              setSelbst(id === null)
              return lade(id, id === null)
            }}
          />
        )}
        {schritt()}
        <Fehler text={fehler} />
        <Fehler text={ladeFehler} />
      </div>
    </Fenster>
  )
}

/** Dasselbe Angebot steht je Bezahlart einmal in der Liste, der Preis ist gleich. */
function Preise({ lang, titel, tarife }: { lang: Locale; titel: string; tarife: Tarif[] }) {
  const einzeln = tarife.filter((x, i) => tarife.findIndex((y) => y.id === x.id) === i)
  if (einzeln.length === 0) return null
  return (
    <div>
      <h3 className="mb-1 text-lg font-bold text-[var(--pepe-white)]">{titel}</h3>
      <ul className="text-sm">
        {einzeln.map((x) => (
          <li key={x.id} className="flex justify-between gap-4 py-1">
            <span className="min-w-0 break-words">{kursText(x.name, lang)}</span>
            <span className="shrink-0 text-[var(--pepe-white)]">{euro(x.priceCent, lang)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
