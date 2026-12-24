# SPEC: Wochenbild für den WhatsApp-Kanal

## Kern

Einmal pro Woche ein fertiges Hochformat-Bild mit den Terminen der nächsten 14 Tage und ein passender Text. Im Admin öffnen, Bild laden, Text kopieren, im Kanal posten. Ziel: unter zwei Minuten.

## Nicht-Ziele

- **Automatisches Posten.** Kein offizieller Weg für WhatsApp-Kanäle gefunden.
- **Bildeditor.** Welche Termine drauf sind, reicht als Eingriff.
- **Englische Fassung.** Der Kanal startet auf Deutsch.
- **Archiv.** Das Bild entsteht bei jedem Aufruf neu aus den Terminen.
- **Versand an einzelne Nummern.** Braucht eigene Einwilligungen und kostet pro Nachricht.

## Betroffene Dateien

- `src/lib/wochenbild/termine.ts` (neu): Zeitraum, Auswahl, Text
- `src/lib/wochenbild/bild.tsx` (neu): das Bild, 1080 x 1920
- `src/app/api/admin/wochenbild/route.ts` und `bild/route.ts` (neu)
- `src/app/admin/(dashboard)/wochenbild/page.tsx` (neu)
- `src/components/admin/AdminShell.tsx`: Menüpunkt
- `next.config.ts`: Schriften, Logo und Ersatzfoto für Vercel

Keine Migration, keine neue Tabelle.

## Akzeptanzkriterien

1. Ohne Eingabe stehen die Termine von heute bis in 13 Tagen da, das Startdatum ist änderbar.
2. Nur veröffentlichte Termine, nie `BUSINESS`. Laufende mehrtägige Termine zählen mit.
3. Abgewählte Termine fehlen in Bild und Text.
4. Foto vom ersten gewählten Termin mit Bild, sonst ein Dome-Foto.
5. Höchstens 8 Termine im Bild, der Rest als Hinweis. Im Text stehen alle.
6. Der Link trägt `utm_source=whatsapp`.

## End-to-End-Prüfschritt

Admin öffnen, Wochenbild, einen Termin abwählen, Bild herunterladen, Text kopieren. Der abgewählte Termin fehlt in beidem.
