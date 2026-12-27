'use client'

import { useRef, useState } from 'react'
import { AnfrageFehler } from '@/lib/buchung/anfrage'

/**
 * Eine Anfrage zur Zeit. Die Sperre liegt in einem Ref, weil ein zweiter Klick
 * kommen kann, bevor React den Knopf gesperrt hat.
 */
export function useSenden() {
  const laeuft = useRef(false)
  const [sendet, setSendet] = useState(false)
  const [fehler, setFehler] = useState<string | null>(null)

  /** Gibt den Fehlercode zurück, oder null, wenn alles geklappt hat. */
  async function sende(aktion: () => Promise<unknown>): Promise<string | null> {
    if (laeuft.current) return 'LAEUFT'
    laeuft.current = true
    setSendet(true)
    setFehler(null)
    try {
      await aktion()
      return null
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e))
      return e instanceof AnfrageFehler ? e.code : 'UNBEKANNT'
    } finally {
      laeuft.current = false
      setSendet(false)
    }
  }

  return { sendet, fehler, setFehler, sende }
}

/**
 * Zur Bezahlseite. Der Knopf bleibt gesperrt, bis die neue Seite da ist. Nach
 * ein paar Sekunden geht er wieder auf, falls jemand mit „Zurück“ zurückkommt.
 */
export async function leiteWeiter(url: string): Promise<void> {
  window.location.assign(url)
  await new Promise((fertig) => setTimeout(fertig, 8000))
}
