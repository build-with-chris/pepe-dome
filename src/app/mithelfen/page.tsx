/**
 * /mithelfen: Helferinnen und Helfer finden über drei Fragen eine Aufgabe.
 *
 * Der Link ging im Newsletter raus. Weiterhin kein Menüpunkt, nicht in der
 * Sitemap (steht nicht in LOCALIZED_PATHS) und noindex.
 * Umfang und offene Punkte: lokal/projekte/pepe-dome-mithelfen/SPEC.md.
 */

import type { Metadata } from 'next'
import MithelfenClient from '@/components/mithelfen/MithelfenClient'

export const metadata: Metadata = {
  title: 'Mithelfen',
  description: 'Finde in drei Fragen eine Aufgabe, bei der du im Pepe Dome mithelfen kannst.',
  robots: { index: false, follow: false },
  alternates: { canonical: null },
}

export default function MithelfenPage() {
  return <MithelfenClient />
}
