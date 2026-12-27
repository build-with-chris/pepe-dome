'use client'

/** Das Konto nach der Anmeldung: Buchungen, Warteliste, Karten, Abos, Verlauf, Profil. */

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { localizedHref, type Locale } from '@/i18n/config'
import { anfrage } from '@/lib/buchung/anfrage'
import { datumText, terminText } from '@/lib/buchung/zeit'
import { euro } from '@/lib/gutscheine/pakete'
import { kursText } from '@/lib/kurse-en'
import Angebote from './Angebote'
import { Fehler, KASTEN, KNOPF, KNOPF_TEXT, KNOPF_ZWEIT, LINK } from './bausteine'
import { Rueckfrage } from './Fenster'
import { KindFormular } from './KindWahl'
import { konten } from './konto-texte'
import Profil from './Profil'
import { BEREICHE, type Konto } from './typen'
import { leiteWeiter, useSenden } from './useSenden'

type Buchung = Konto['kommend'][number]

/** Was gerade bestätigt werden soll. */
interface Frage {
  titel: string
  text: string
  knopf: string
  aktion: () => Promise<string>
}

function Abschnitt({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-2xl font-bold text-[var(--pepe-white)]">{titel}</h2>
      {children}
    </section>
  )
}

export default function KontoInhalt({
  lang,
  konto,
  onNeu,
}: {
  lang: Locale
  konto: Konto
  onNeu: () => Promise<void>
}) {
  const t = konten[lang]
  const [frage, setFrage] = useState<Frage | null>(null)
  const [neuesKind, setNeuesKind] = useState(false)
  const { sendet, fehler, sende } = useSenden()
  const jetzt = new Date()
  const wann = (iso: string) => terminText(new Date(iso), lang)
  const tag = (iso: string) => datumText(new Date(iso), lang)
  const fuer = (kind: string | null) => (kind ? `, ${t.fuer} ${kind}` : '')
  const kursplan = localizedHref(lang, '/kursplan')

  function bezahlung(b: Buchung): string {
    if (b.zahlung === 'ERSTATTET') return t.erstattet
    if (b.tarif === 'VOR_ORT') {
      const preis = euro(b.priceCent ?? 0, lang)
      return b.zahlung === 'BEZAHLT' ? t.vorOrtBezahlt(preis) : t.vorOrtOffen(preis)
    }
    return t.tarif[b.tarif]
  }

  function fragStorno(b: Buchung) {
    const frist = new Date(b.kostenlosBis)
    const kostenlos = new Date() <= frist
    const online = b.tarif === 'ONLINE' && b.zahlung === 'BEZAHLT'
    const folge =
      b.tarif === 'KARTE' ? t.einheitFrei : online ? (kostenlos ? t.geldZurueck : t.keinGeld) : ''
    setFrage({
      titel: t.stornoTitel,
      text: `${kursText(b.kurs, lang)}, ${wann(b.beginn)}${fuer(b.kind)}. ${
        kostenlos ? t.nochKostenlos(terminText(frist, lang)) : t.fristVorbei(terminText(frist, lang))
      } ${folge}`,
      knopf: t.stornoKnopf,
      aktion: async () => {
        const { zuSpaet } = await anfrage<{ zuSpaet: boolean }>(`/api/buchung/buchungen/${b.id}/stornieren`, {
          method: 'POST',
          sprache: lang,
        })
        return online && zuSpaet ? `${t.storniert} ${t.keinGeld}` : t.storniert
      },
    })
  }

  return (
    <>
      <Abschnitt titel={t.kommend}>
        {konto.kommend.length === 0 && <p className="mb-4">{t.nichtsGebucht}</p>}
        <ul className="grid gap-3">
          {konto.kommend.map((b) => (
            <li key={b.id} className={`${KASTEN} grid gap-3`}>
              <div className="grid gap-0.5">
                <h3 className="text-lg font-bold break-words text-[var(--pepe-white)]">{kursText(b.kurs, lang)}</h3>
                <p className="text-[var(--pepe-white)]">
                  {wann(b.beginn)}
                  {fuer(b.kind)}
                </p>
                <p>
                  {t.mit} {b.trainer}
                </p>
                <p>{bezahlung(b)}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <a href={`/api/buchung/buchungen/${b.id}/kalender`} className={KNOPF_ZWEIT}>
                  {t.kalender}
                </a>
                {new Date(b.beginn) > jetzt && (
                  <button type="button" onClick={() => fragStorno(b)} className={KNOPF_ZWEIT}>
                    {t.stornieren}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <Link href={kursplan} className={`${KNOPF} mt-4`}>
          {t.zumKursplan}
        </Link>
      </Abschnitt>

      {konto.warteliste.length > 0 && (
        <Abschnitt titel={t.warteliste}>
          <ul className="grid gap-3">
            {konto.warteliste.map((w) => {
              const angebot = w.angebotBis && new Date(w.angebotBis) > jetzt ? w.angebotBis : null
              return (
                <li key={w.id} className={`${KASTEN} grid gap-3`}>
                  <div className="grid gap-0.5">
                    <h3 className="text-lg font-bold break-words text-[var(--pepe-white)]">{kursText(w.kurs, lang)}</h3>
                    <p className="text-[var(--pepe-white)]">
                      {wann(w.beginn)}
                      {fuer(w.kind)}
                    </p>
                    <p>{angebot ? t.angebot(wann(angebot)) : w.platz ? t.platz(w.platz) : t.angebotVorbei}</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {angebot && (
                      <Link href={`${kursplan}?termin=${w.sessionId}`} className={KNOPF}>
                        {t.jetztBuchen}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setFrage({
                          titel: t.vonListe,
                          text: `${kursText(w.kurs, lang)}, ${wann(w.beginn)}. ${t.vonListeText}`,
                          knopf: t.vonListe,
                          aktion: async () => {
                            await anfrage(`/api/buchung/warteliste/${w.id}`, { method: 'DELETE', sprache: lang })
                            return t.vonListeFertig
                          },
                        })
                      }
                      className={KNOPF_ZWEIT}
                    >
                      {t.vonListe}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </Abschnitt>
      )}

      {konto.karten.length > 0 && (
        <Abschnitt titel={t.karten}>
          <ul className="grid gap-3 sm:grid-cols-2">
            {konto.karten.map((k) => (
              <li key={k.id} className={KASTEN}>
                <h3 className="font-bold break-words text-[var(--pepe-white)]">{k.name}</h3>
                <p>{k.area ? BEREICHE[lang][k.area] : t.alleKurse}</p>
                <dl className="my-3 grid grid-cols-3 gap-2 text-sm">
                  {(
                    [
                      [t.guthaben, k.guthaben],
                      [t.zurueckgelegt, k.zurueckgelegt],
                      [t.frei, k.frei],
                    ] as const
                  ).map(([name, zahl]) => (
                    <div key={name} className="flex flex-col-reverse justify-end">
                      <dt>{name}</dt>
                      <dd className="text-2xl font-bold text-[var(--pepe-white)]">{zahl}</dd>
                    </div>
                  ))}
                </dl>
                <p className="text-sm">{k.abgelaufen ? t.abgelaufen(tag(k.gueltigBis)) : t.gueltig(tag(k.gueltigBis))}</p>
                {k.geldZurueckCent !== null && k.frei > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setFrage({
                        titel: t.geldZurueckTitel,
                        text: t.geldZurueckFrage(euro(k.geldZurueckCent!, lang)),
                        knopf: t.geldZurueckKnopf,
                        aktion: async () => {
                          await anfrage(`/api/konto/gutschrift/${k.id}/auszahlen`, { method: 'POST', sprache: lang })
                          return t.geldZurueckFertig
                        },
                      })
                    }
                    className={`${KNOPF_ZWEIT} mt-3`}
                  >
                    {t.geldZurueckKnopf}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Abschnitt>
      )}

      {konto.abos.length > 0 && (
        <Abschnitt titel={t.abos}>
          <ul className="grid gap-3">
            {konto.abos.map((a) => (
              <li key={a.id} className={`${KASTEN} grid gap-3`}>
                <div className="grid gap-0.5">
                  <h3 className="text-lg font-bold break-words text-[var(--pepe-white)]">
                    {a.name}
                    {fuer(a.kind)}
                  </h3>
                  <p>{t.imMonat(euro(a.priceCent, lang))}</p>
                  <p>{a.endet && a.status !== 'BEENDET' ? t.gekuendigtZum(tag(a.endet)) : t.aboStatus[a.status]}</p>
                  {a.status === 'AKTIV' && !a.endet && a.bezahltBis && <p>{t.bezahltBis(tag(a.bezahltBis))}</p>}
                </div>
                {a.kuendbarZum && (
                  <button
                    type="button"
                    onClick={() =>
                      setFrage({
                        titel: t.aboKuendigen,
                        text: `${a.name}${fuer(a.kind)}. ${t.aboEnde(tag(a.kuendbarZum!))}`,
                        knopf: t.jetztKuendigen,
                        aktion: async () => {
                          const { endet } = await anfrage<{ endet: string }>(`/api/konto/abo/${a.id}/kuendigen`, {
                            method: 'POST',
                            sprache: lang,
                          })
                          return t.gekuendigtZum(tag(endet))
                        },
                      })
                    }
                    className={`${KNOPF_ZWEIT} justify-self-start`}
                  >
                    {t.aboKuendigen}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Abschnitt>
      )}

      {(!konto.onlineZahlung || konto.produkte.length > 0) && (
        <Abschnitt titel={t.kaufen}>
          <Angebote lang={lang} konto={konto} onNeu={onNeu} />
        </Abschnitt>
      )}

      {konto.portal && (
        <Abschnitt titel={t.zahlungsart}>
          <p className="mb-4">{t.portalText}</p>
          <button
            type="button"
            disabled={sendet}
            onClick={() =>
              sende(async () => {
                const { weiter } = await anfrage<{ weiter: string }>('/api/konto/portal', {
                  method: 'POST',
                  sprache: lang,
                })
                await leiteWeiter(weiter)
              })
            }
            className={KNOPF_ZWEIT}
          >
            {t.portal}
          </button>
        </Abschnitt>
      )}

      <Abschnitt titel={t.verlauf}>
        <div className="grid gap-3">
          <Klappe titel={t.vergangen} leer={t.keineVergangenen} anzahl={konto.vergangen.length}>
            {konto.vergangen.map((b) => (
              <li key={b.id} className="py-3">
                <p className="font-medium text-[var(--pepe-white)]">
                  {kursText(b.kurs, lang)}
                  {fuer(b.kind)}
                </p>
                <p className="text-sm">
                  {wann(b.beginn)}, {b.status === 'STORNIERT' ? t.storniertKurz : t.anwesenheit[b.anwesenheit]}
                </p>
              </li>
            ))}
          </Klappe>
          <Klappe titel={t.zahlungen} leer={t.keineZahlungen} anzahl={konto.zahlungen.length}>
            {konto.zahlungen.map((z) => (
              <li key={z.id} className="flex flex-wrap justify-between gap-x-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium break-words text-[var(--pepe-white)]">{z.name}</p>
                  <p className="text-sm">
                    {z.paidAt && tag(z.paidAt)}
                    {z.refundedCent > 0 && `, ${t.davonErstattet(euro(z.refundedCent, lang))}`}
                  </p>
                </div>
                <p className="text-[var(--pepe-white)]">{euro(z.amountCent, lang)}</p>
              </li>
            ))}
          </Klappe>
        </div>
      </Abschnitt>

      <Abschnitt titel={t.kinder}>
        <ul className="mb-3 grid gap-2">
          {konto.kinder.map((k) => (
            <li key={k.id} className={`${KASTEN} flex flex-wrap items-center justify-between gap-3 py-3`}>
              <span className="min-w-0 break-words text-[var(--pepe-white)]">
                {k.firstName} ({k.birthYear})
              </span>
              <button
                type="button"
                aria-label={`${t.entfernen}: ${k.firstName}`}
                onClick={() =>
                  setFrage({
                    titel: t.kindEntfernen(k.firstName),
                    text: t.kindEntfernenText,
                    knopf: t.entfernen,
                    aktion: async () => {
                      await anfrage(`/api/konto/kinder/${k.id}`, { method: 'DELETE', sprache: lang })
                      return t.kindEntfernt
                    },
                  })
                }
                className={KNOPF_TEXT}
              >
                {t.entfernen}
              </button>
            </li>
          ))}
        </ul>
        {neuesKind ? (
          <div className={KASTEN}>
            <KindFormular
              lang={lang}
              notfall={konto.kunde.emergencyPhone}
              onAngelegt={async () => {
                await onNeu()
                setNeuesKind(false)
              }}
            />
          </div>
        ) : (
          <button type="button" onClick={() => setNeuesKind(true)} className={KNOPF_ZWEIT}>
            {t.kindAnlegen}
          </button>
        )}
      </Abschnitt>

      <Abschnitt titel={t.profil}>
        <div className={KASTEN}>
          {/* Eine neue Notfallnummer kommt auch über das Kinderformular, dann neu aufsetzen. */}
          <Profil
            key={`${konto.kunde.emergencyPhone}:${konto.kinder.length > 0}`}
            lang={lang}
            konto={konto}
            onNeu={onNeu}
          />
        </div>
      </Abschnitt>

      <Abschnitt titel={t.datenUndKonto}>
        <Fehler text={fehler} />
        <div className="mt-3 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={sendet}
            onClick={() =>
              sende(async () => {
                await anfrage('/api/konto/abmelden', { method: 'POST', sprache: lang })
                await onNeu()
              })
            }
            className={KNOPF_ZWEIT}
          >
            {t.abmelden}
          </button>
          <a href="/api/konto/export" download className={KNOPF_ZWEIT}>
            {t.export}
          </a>
          <button
            type="button"
            onClick={() =>
              setFrage({
                titel: t.loeschen,
                text: t.loeschenText,
                knopf: t.loeschenKnopf,
                aktion: async () => {
                  await anfrage('/api/konto', { method: 'DELETE', sprache: lang })
                  return t.geloescht
                },
              })
            }
            className={KNOPF_ZWEIT}
          >
            {t.loeschen}
          </button>
        </div>
        <p className="mt-6 text-sm">
          {t.vertragText}{' '}
          <Link href={localizedHref(lang, '/vertrag')} className={LINK}>
            {t.vertragLink}
          </Link>
        </p>
      </Abschnitt>

      {frage && (
        <Rueckfrage
          lang={lang}
          titel={frage.titel}
          knopf={frage.knopf}
          aktion={frage.aktion}
          onClose={() => {
            setFrage(null)
            void onNeu()
          }}
        >
          <p>{frage.text}</p>
        </Rueckfrage>
      )}
    </>
  )
}

function Klappe({
  titel,
  anzahl,
  leer,
  children,
}: {
  titel: string
  anzahl: number
  leer: string
  children: ReactNode
}) {
  return (
    <details className={`${KASTEN} py-2`}>
      <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-[var(--pepe-white)]">
        {titel} ({anzahl})
      </summary>
      {anzahl === 0 ? <p className="py-2">{leer}</p> : <ul className="divide-y divide-[var(--pepe-line)]">{children}</ul>}
    </details>
  )
}
