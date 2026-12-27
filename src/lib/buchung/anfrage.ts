/** Aufrufe der Buchungsrouten aus dem Browser. */

export class AnfrageFehler extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message)
  }
}

// Die Verbindung kann auch nach dem Speichern abreißen. Deshalb behauptet der
// Text nicht, es sei nichts passiert.
const OFFLINE = {
  de: 'Keine Verbindung. Wir wissen nicht, ob es gespeichert wurde. Bitte lade die Seite neu und sieh nach.',
  en: 'No connection. We do not know whether it was saved. Please reload the page and check.',
}
const OFFLINE_LADEN = {
  de: 'Keine Verbindung. Bitte versuch es gleich noch einmal.',
  en: 'No connection. Please try again in a moment.',
}
const UNKLAR = {
  de: 'Da ist etwas schiefgelaufen. Bitte versuch es noch einmal.',
  en: 'Something went wrong. Please try again.',
}

/**
 * Wirft AnfrageFehler mit einem Text, den man direkt anzeigen kann. Erfolg
 * gibt es erst, wenn der Server geantwortet hat.
 */
export async function anfrage<T>(
  url: string,
  o: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; sprache?: 'de' | 'en' } = {}
): Promise<T> {
  const sprache = o.sprache ?? 'de'
  const method = o.method ?? (o.body === undefined ? 'GET' : 'POST')
  let antwort: Response
  try {
    antwort = await fetch(url, {
      method,
      headers: { 'x-sprache': sprache, ...(o.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
      cache: 'no-store',
    })
  } catch {
    throw new AnfrageFehler((method === 'GET' ? OFFLINE_LADEN : OFFLINE)[sprache], 'OFFLINE')
  }
  const inhalt = await antwort.json().catch(() => null)
  if (!antwort.ok) {
    const e = inhalt?.error
    const text = typeof e === 'string' ? e : e?.message
    throw new AnfrageFehler(text || UNKLAR[sprache], e?.code ?? 'UNBEKANNT')
  }
  return inhalt?.data as T
}
