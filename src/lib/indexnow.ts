/**
 * IndexNow: Suchmaschinen sofort sagen, dass sich eine Seite geändert hat
 *
 * Ohne Meldung findet eine Suchmaschine einen neuen Termin erst, wenn ihr
 * Crawler das nächste Mal vorbeikommt. Das kann Tage dauern, und ein Termin am
 * kommenden Wochenende ist dann womöglich schon vorbei. Über IndexNow meldet
 * die Seite jede Änderung selbst, gleich nach dem Speichern im Admin.
 *
 * Mitmachen tun Bing, Yandex, Seznam und Naver. Bing ist der wichtige Teil:
 * Die Suche in ChatGPT und Copilot greift auf den Bing-Index zurück. Wer dort
 * fragt, was am Wochenende in München los ist, bekommt einen neuen Termin erst
 * zu sehen, wenn Bing ihn kennt. Google nimmt an IndexNow nicht teil und liest
 * weiter die Sitemap.
 *
 * Der Schlüssel ist kein Geheimnis. Das Protokoll verlangt, dass er öffentlich
 * unter https://www.pepe-dome.de/<schlüssel>.txt liegt (public/), damit die
 * Suchmaschine prüfen kann, dass die Meldung von dieser Domain kommt. Mehr als
 * eine Bitte, Seiten von pepe-dome.de neu zu lesen, kann damit niemand
 * auslösen. Deshalb steht er hier im Code und nicht in einer Umgebungsvariable.
 * Wer ihn tauscht, muss die Datei in public/ mit umbenennen.
 *
 * Gemeldet wird nur aus der Produktion. Lokal, in Tests und aus
 * Vorschau-Deployments gäbe es sonst Meldungen für Seiten, deren Stand gar
 * nicht live ist.
 */

import { after } from 'next/server'
import { LOCALES } from '@/i18n/config'
import { SITE_URL } from '@/lib/seo'

export const INDEXNOW_KEY = '76058ade10e54b5271a0bef6d3bd3360'

/** Gemeinsamer Eingang, der an alle teilnehmenden Suchmaschinen weitergibt. */
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow'

export const INDEXNOW_KEY_LOCATION = `${SITE_URL}/${INDEXNOW_KEY}.txt`

/** Länger als fünf Sekunden soll eine Meldung die Funktion nicht offen halten. */
const TIMEOUT_MS = 5000

/** Nur Vercel-Produktion meldet. VERCEL_ENV setzt Vercel selbst. */
export function sollMelden(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VERCEL_ENV === 'production'
}

/**
 * Lohnt sich eine Meldung? Nur wenn die Seite öffentlich ist oder es bis eben
 * war. Ein Entwurf hat keine öffentliche Adresse, eine Meldung liefe ins
 * Leere. Wird ein veröffentlichter Termin archiviert oder gelöscht, gehört die
 * Meldung dagegen dazu: Dann holt die Suchmaschine die Seite ab, sieht die 404
 * und nimmt sie aus dem Index, statt sie weiter anzuzeigen.
 */
export function oeffentlichBetroffen(
  vorher: string | null | undefined,
  nachher: string | null | undefined
): boolean {
  return vorher === 'PUBLISHED' || nachher === 'PUBLISHED'
}

/**
 * Alle Seiten, auf denen ein Termin steht: seine eigene Seite, die Liste und
 * die Startseite mit den nächsten Terminen, jeweils in beiden Sprachen.
 * Termine gibt es immer in beiden Sprachen, siehe src/app/sitemap.ts.
 */
export function eventPfade(slug: string): string[] {
  return LOCALES.flatMap((lang) => [`/${lang}/events/${slug}`, `/${lang}/events`, `/${lang}`])
}

/**
 * Seiten eines Artikels. Die Artikelseite nur in den Sprachen, in denen er
 * übersetzt ist: Ohne englische Fassung verweist /en/news/x per canonical auf
 * /de/news/x, die englische Adresse steht auch nicht in der Sitemap.
 */
export function artikelPfade(slug: string, sprachen: readonly string[]): string[] {
  return [
    ...sprachen.map((lang) => `/${lang}/news/${slug}`),
    ...LOCALES.map((lang) => `/${lang}/news`),
  ]
}

/**
 * Schickt die Pfade an IndexNow. Wirft nie: Die Änderung ist zu diesem
 * Zeitpunkt gespeichert, und eine fehlgeschlagene Meldung ist kein Grund,
 * das Speichern scheitern zu lassen. Der nächste Crawl findet die Seite auch
 * so, nur später.
 *
 * Gibt zurück, ob IndexNow die Meldung angenommen hat (200 oder 202).
 */
export async function meldeUrls(
  pfade: readonly string[],
  fetchFn: typeof fetch = fetch
): Promise<boolean> {
  const urlList = [...new Set(pfade)].map((pfad) => `${SITE_URL}${pfad}`)
  if (urlList.length === 0) return false

  try {
    const response = await fetchFn(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: new URL(SITE_URL).host,
        key: INDEXNOW_KEY,
        keyLocation: INDEXNOW_KEY_LOCATION,
        urlList,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })

    if (!response.ok) {
      // 403: Schlüsseldatei nicht gefunden oder anderer Inhalt.
      // 422: Adressen gehören nicht zur Domain.
      // 429: zu viele Meldungen in kurzer Zeit.
      console.error(`IndexNow lehnt die Meldung ab: HTTP ${response.status}`, urlList)
      return false
    }

    console.info(`IndexNow: ${urlList.length} Adressen gemeldet`, urlList)
    return true
  } catch (error) {
    console.error('IndexNow nicht erreichbar:', error)
    return false
  }
}

/**
 * Meldet nach der Antwort an den Admin, damit das Speichern nicht auf
 * IndexNow wartet. `after()` hält die Funktion auf Vercel offen, bis die
 * Meldung durch ist; ein einfach abgesetztes Promise könnte mitten im
 * Versand eingefroren werden.
 *
 * Außerhalb einer Anfrage (Skript, Test) gibt es kein `after()`, dann läuft
 * die Meldung direkt los.
 */
export function meldeImHintergrund(
  pfade: readonly string[],
  env: NodeJS.ProcessEnv = process.env
): void {
  if (!sollMelden(env) || pfade.length === 0) return
  const aufgabe = () => meldeUrls(pfade)
  try {
    after(aufgabe)
  } catch {
    void aufgabe()
  }
}
