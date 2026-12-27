# SPEC: Eigene Kursbuchung statt Eversports

Stand 27.12.2026. Grundlage ist der Master-Prompt von Chris (voller Umfang, so entschieden). Diese Spec teilt ihn in Stufen, die einzeln nutzbar sind, und streicht nur, was durch die Antworten im Interview wegfällt.

## Kern

Kurse im Pepe Dome werden auf der eigenen Website gebucht und bezahlt, und die Trainer haken Anwesenheit am Handy ab. Woran man es merkt: Eversports ist gekündigt, und die monatliche Gebühr fällt weg, ohne dass ein neues Abo bei einem anderen Dienst dazukommt.

## Ausgangslage

| Befund | Quelle |
|---|---|
| Verkauft werden Schnupperstunden, Einzelstunden, Mehrfachkarten und Workshops, bisher keine Abos | Eversports-Exporte, Zahlen liegen nur lokal |
| Offen sind zwei Fünferkarten | Angabe Chris |
| Kurse, Wochenzeiten und Admin-Pflege gibt es schon (`Course`, `CourseSlot`), aber keine einzelnen Termine und keine Plätze | `prisma/schema.prisma` |
| Resend mit Webhook, Cron mit `CRON_SECRET`, Clerk-Admin mit Rollen und PDF-Erzeugung sind vorhanden | Repo |
| Alle Tabellen in Produktion haben Row Level Security eingeschaltet. Das steht aber in keiner Migration | Datenbankkatalog, 27.12.2026 |
| Ein eigenes Stripe-Konto ist nicht eingerichtet | Angabe Chris |
| Urban Sports Club hat noch nichts geschickt, womit sich Teilnahmen bestätigen lassen | Angabe Chris |

## Entscheidungen

| Thema | Entscheidung | Von |
|---|---|---|
| Umfang | Voller Master-Prompt, in Stufen | Chris |
| Abos | Drei: Kinderkurse, Akrobatik, Capoeira | Chris |
| Aircrobatics | Bleibt beim Partner, bei uns steht nur der Link | Chris |
| Kinder | Elternteil bucht, erfasst werden Vorname und Geburtsjahr des Kindes und eine Notfallnummer | Chris |
| Storno | Kostenlos bis 24 Stunden vorher. Nichterscheinen kostet keine Karteneinheit. Im Admin änderbar | Chris |
| Bestand | Die zwei Fünferkarten legt das Team von Hand an | Chris |
| Kunden-Login | Supabase Auth, Code per Mail über Resend, kein Passwort | Claude |
| Team-Login | Bleibt bei Clerk, neue Rolle `trainer` | Claude |
| Zahlung | Stripe Checkout, Abos mit Stripe Billing | Master-Prompt |
| Warteschlange | Tabelle in Postgres und ein Vercel-Cron, kein zusätzlicher Dienst | Claude |

**Warum zwei Logins:** Clerk bewacht heute den Admin. Kundschaft im selben Nutzerbestand würde jeden Fehler in einer Rollenprüfung zum möglichen Admin-Zugang machen. Supabase ist ohnehin bezahlt.

## Nicht-Ziele

- **Importwerkzeug mit Spaltenzuordnung, Testlauf und Rückabwicklung.** Es geht um zwei Karten.
- **Aktivierung von Bestandskonten.** Wer bucht, bekommt beim ersten Mal per Mail-Code ein Konto.
- **Übernahme von Zahlungsmandaten.** In den Exporten gibt es keine Abos.
- **Verkauf der Aircrobatics-Kurse.** Fremdes Geld auf eigenem Konto bräuchte Abrechnung und Steuerklärung.
- **Gesundheitsangaben zu Kindern.** Besonders geschützte Daten, für die Buchung nicht nötig.
- **Eigene Rechnungsnummern-Logik.** Belege kommen von Stripe. Ob das reicht, klärt die Steuerberatung.
- **17 Dokumentationsdateien.** Zwei reichen: diese Spec und `docs/kursbuchung.md` mit Betrieb, Trainer-Anleitung und Wiederherstellung.
- **Native App.** Die Seiten sind für das Handy gebaut.

## Architektur

- **Zugriff nur über den Server.** Der Browser spricht nie direkt mit der Datenbank. Supabase liefert nur die Identität. Jede neue Tabelle bekommt in ihrer Migration `ENABLE ROW LEVEL SECURITY` ohne Regel. Prisma verbindet sich als `postgres` und umgeht RLS, deshalb prüft jede Route selbst, wem ein Datensatz gehört.
- **Plätze.** Eine Buchung sperrt die Terminzeile (`SELECT … FOR UPDATE`) und zählt dann feste Buchungen und laufende Reservierungen. Eindeutiger Index auf Termin und teilnehmende Person gegen Doppelbuchung.
- **Karten.** Journal, das nur wächst: Kauf, Reservierung, Freigabe, Entwertung, Korrektur, Ablauf. Der Stand ist die Summe. Ein eindeutiger Index verhindert die zweite Entwertung derselben Buchung.
- **Zahlung.** Gebucht gilt erst nach dem signierten Webhook, nie nach der Rückkehr von der Stripe-Seite. Die Ereignis-ID ist eindeutig gespeichert. Der Platz ist bis zum Ablauf der Checkout-Sitzung reserviert. Kommt Geld danach an und der Platz ist weg, gibt es automatisch eine Erstattung und eine Mail.
- **Drei getrennte Zustände** je Buchung: Buchung, Zahlung, Anwesenheit. Bei Partnern kommt der externe Check-in als vierter dazu.
- **Zeit.** Gespeichert in UTC, gerechnet in Europe/Berlin. Dienstag 17:30 bleibt über die Zeitumstellung 17:30.
- **Mails.** Eine Zeile je Mail mit eindeutigem Schlüssel, der Cron verschickt. Vor jeder Erinnerung prüft er, ob Buchung und Termin noch gelten. Keine Buchung meldet jemanden zum Newsletter an.

Neue Tabellen (18 statt der 45 im Master-Prompt): `trainers`, `course_offers`, `course_sessions`, `customers`, `participants`, `bookings`, `products`, `purchases`, `passes`, `pass_entries`, `memberships`, `contract_requests`, `waitlist_entries`, `mail_jobs`, `stripe_events`, `audit_entries`, `booking_settings`, `login_attempts`. Der Check-in beim Partner steht an der Buchung, die Zustimmung zu den AGB mit Zeitpunkt an Buchung und Kauf.

## Betroffene Dateien und Schnittstellen

**Bestehend, wird geändert**

- `prisma/schema.prisma`: neue Modelle. `Course` bekommt Plätze, Bereich (Kinder, Akrobatik, Capoeira) und Buchungsart. Nur Ergänzungen.
- `src/lib/roles.ts` und das serverseitige Gegenstück daneben: Rolle `trainer`. **Achtung:** `hasAdminAccess` lässt heute jede Rolle außer `none` in den Admin. Das muss sich ändern, bevor es die Rolle gibt.
- `src/lib/admin-routes.ts` und `src/middleware.ts`: `/trainer` und `/api/trainer` schützen. Die CSP erlaubt nur `form-action 'self'`, deshalb geht der Weg zu Stripe über `location.assign` und nicht über ein Formular mit Weiterleitung.
- `src/i18n/config.ts`: neue Pfade in `LOCALIZED_PATHS`.
- `src/components/custom/CourseDetailModal.tsx`, `src/components/custom/CourseScheduleGrid.tsx`, `src/app/[lang]/training/page.tsx`: eigene Buchung statt Eversports. `EversportsWidget.tsx` entfällt am Ende.
- `src/app/api/webhooks/resend/route.ts`: Zustellstatus der Buchungsmails.
- `src/app/[lang]/agb/page.tsx`, `src/app/[lang]/datenschutz/page.tsx`: Buchung, Karten, Abo, Widerruf, Kündigung. Entwürfe bis zur Freigabe.
- `src/dictionaries/de.json`, `src/dictionaries/en.json`, `vercel.json` (Cron alle 15 Minuten), `.env.example`.

**Neu**

- `src/lib/buchung/`: `termine.ts`, `plaetze.ts`, `karten.ts`, `abo.ts`, `berechtigung.ts`, `storno.ts`, `mails.ts`, `stripe.ts`, `kunden-auth.ts`, `partner/`
- `src/app/[lang]/kursplan/`, `src/app/[lang]/konto/`, `src/app/trainer/`
- `src/app/admin/(dashboard)/`: `termine`, `kunden`, `produkte`, `buchungen`
- `src/app/api/`: `buchung/`, `konto/`, `trainer/`, `webhooks/stripe/`, `cron/buchung/`
- Abhängigkeiten: `stripe`, `@supabase/ssr`

Alles bleibt hinter dem Schalter `BUCHUNG_AKTIV`, nach dem Muster von `GUTSCHEINE_AKTIV`.

## Akzeptanzkriterien

Die Zeiten sind grobe Schätzungen für die Umsetzung durch Claude einschließlich Tests und Prüfung im Browser. Wartezeiten auf andere stehen darunter.

| # | Kriterium | Schätzung |
|---|---|---|
| | **Stufe 1: Buchen und Abhaken** | |
| 1 | Aus den Wochenzeiten entstehen Termine für die nächsten 8 Wochen. Einen Termin absagen, verlegen oder vertreten lassen ändert keinen anderen | 20 min |
| 2 | `/de/kursplan` zeigt Tag, Woche und Liste mit Filtern, freien Plätzen und Status, bedienbar ab 375 px Breite | 25 min |
| 3 | Eine neue Person bucht mit Mail-Code einen Kurs, auf Wunsch für ein Kind, und bekommt eine Bestätigung | 30 min |
| 4 | Zwei gleichzeitige Buchungen auf den letzten Platz: genau eine klappt (Test gegen echtes Postgres) | 10 min |
| 5 | `/trainer` zeigt nur eigene Kurse. Anwesend ist ein Tipp, Erfolg erscheint erst nach Antwort des Servers. Wer nur Trainer ist, kommt nicht in den Admin | 25 min |
| 6 | Unter `/konto` sieht man nur eigene Buchungen und storniert bis 24 Stunden vorher. Fremde IDs ergeben 404 | 20 min |
| | **Stufe 2: Bezahlen und Karten** | |
| 7 | Schnupperstunde, Einzelstunde und Mehrfachkarte sind über Stripe kaufbar, Preise kommen immer vom Server | 25 min |
| 8 | Doppelte Webhooks ändern nichts, falsche Signaturen werden abgelehnt, abgebrochene Zahlungen geben den Platz frei | 15 min |
| 9 | Fünferkarte mit drei Buchungen zeigt 5 übrig, 3 reserviert, 2 frei. Erst "anwesend" entwertet, auch bei zweimal Tippen nur einmal | 20 min |
| 10 | Das Team legt eine Karte von Hand an und korrigiert Guthaben mit Begründung. Beides steht im Protokoll | 10 min |
| | **Stufe 3: Abos** | |
| 11 | Drei Abos mit eigenem Bereich. Ein Capoeira-Abo bucht keinen Akrobatikkurs | 20 min |
| 12 | Fehlgeschlagene Abbuchung sperrt neue Buchungen und schickt eine Mail. Kündigen geht online ohne Anmeldung, mit Bestätigung per Mail | 25 min |
| | **Stufe 4: Betrieb** | |
| 13 | Warteliste mit befristetem Platzangebot, das weitergereicht wird | 20 min |
| 14 | Erinnerung 24 Stunden vorher an Teilnehmende und Trainer, nie nach Storno, nie doppelt | 15 min |
| 15 | Admin mit Kundensuche, Buchungen, Preisen, Erstattung, Auslastung, Umsatz, CSV-Export und Liste fehlgeschlagener Mails und Zahlungen | 45 min |
| 16 | Auskunft und Löschung auf Anfrage, mit Rücksicht auf Aufbewahrungspflichten | 15 min |
| | **Stufe 5: Partner** | |
| 17 | USC- und Wellpass-Gäste stehen in derselben Liste, belegen denselben Platzvorrat und zeigen "anwesend" getrennt von "Check-in beim Partner bestätigt" | 20 min |
| 18 | USC-Anbindung an die offizielle API, sobald Vertrag und Zugang da sind | erst nach Zugang schätzbar |

**Summe: rund 6 Stunden** ohne Nummer 18, verteilt auf mehrere Sitzungen. **Referenzklasse:** der Gutscheinverkauf. Der Kern hatte 35 Dateien und rund 3.100 Zeilen, danach kamen bis 13.12.2026 noch drei Nachbesserungen. Die Buchung ist mehrfach so groß.

**Drumherum:** Migrationen, Testdatenbank, Rechtstexte im Entwurf, Betriebsanleitung und Rückbau von Eversports, zusammen etwa 1,5 Stunden.

**Was die Dauer wirklich bestimmt:** Freischaltung von Stripe, Prüfung der Rechtstexte, Antwort von USC und Wellpass, ein Probelauf mit Trainern. Dafür gibt es keine belastbaren Zeiten.

## Urban Sports Club und Wellpass

**Wahrscheinliche Ursache des USC-Problems.** Laut USC-Doku muss das Mitglied immer selbst den QR-Code des Standorts mit der USC-App scannen, damit die Vergütung stimmt. Ohne Drehkreuz prüft das Team nur den Bestätigungsbildschirm in der App. Eine Schnittstelle, mit der Trainer den Check-in ersetzen, steht auf den gelesenen Seiten nicht. Ohne QR-Code von USC fehlt also die Grundlage, egal in welcher Software.

**Jetzt bei USC anfordern:** QR-Code für den Standort, Zugang zum Partnerportal, Provider-ID und Location-ID, Auskunft über bisherige nicht bestätigte Besuche.

**API.** Weg laut Doku: Mail an connect@urbansportsclub.com, Gespräch, Vertrag, Testzugang, Prüfung, eine Woche Probelauf. USC fragt dabei, wie viele Partner die Software nutzen. Ob ein einzelnes Studio angenommen wird, steht auf den gelesenen Seiten nicht und ist offen.

**Wellpass.** Voraussetzung ist ein aktiver Partnervertrag. Das Mitglied checkt selbst in der App ein, vergütet wird ein Check-in pro Person und Tag. Für die Kursbuchung nennt Wellpass nur fertige Softwareanbieter, die Eigenentwicklung muss angefragt werden.

**Bis dahin:** Das Team trägt Partnergäste von Hand in die Liste ein und lässt sich den Bestätigungsbildschirm zeigen.

Quellen: [USC Einführung](https://docs.urbansportsclub.io/documentation/introduction), [USC Check-in](https://docs.urbansportsclub.io/documentation/access-control-overview), [USC Standorte](https://docs.urbansportsclub.io/documentation/studio-onboarding), [Wellpass Schnittstellen](https://support.egym-wellpass.com/en/articles/10945437-partner-integrations-and-interfaces), [Wellpass Check-in](https://support.egym-wellpass.com/en/articles/10945303-visit-tracking-for-partners)

## Kosten

| Posten | Heute | Danach |
|---|---|---|
| Eversports | monatliche Gebühr | 0 € |
| Supabase, Vercel, Resend | schon bezahlt | unverändert, solange die Kontingente reichen |
| Stripe, Standardkarte aus dem EWR | Zahlungsgebühren bei Eversports nicht bekannt | 1,5 % + 0,25 €, bei einer Karte für 65 € also 1,23 € |
| Stripe, SEPA-Lastschrift | | 0,35 € |
| Stripe Billing für Abos | | zusätzlich 0,7 % |

Quelle: [Stripe-Preise](https://stripe.com/de/pricing), gelesen am 27.12.2026.

## Unterhalb der Schnittlinie (v2, bewusst verschoben)

- Installierbare Web-App
- Partnerkontingente je Kurs
- Automatisches Nachrücken von der Warteliste ohne Rückfrage
- Familienrabatte, Abopausen
- Englische Fassung der Mails

## Riskanteste Annahme

Dass der Trägerverein zügig ein eigenes Stripe-Konto bekommt und als Verkäufer der Kurse auftritt. Ohne das gehen Stufe 2 und 3 nicht live. **Billige Prüfung:** Konto jetzt beantragen, vor dem Bau von Stufe 2. **Ausweg:** Stufe 1 mit Zahlung vor Ort oder per Überweisung, wie beim Gutschein.

## End-to-End-Prüfschritt

Lokal mit Wegwerf-Postgres und Stripe-Testmodus, nie gegen die Produktions-DB:

1. Im Admin Capoeira Workout mit einem Platz anlegen. Die nächsten beiden Dienstage, 17:30, erscheinen im Kursplan.
2. Person A meldet sich mit Mail-Code an, kauft mit Stripes Testkarte eine Fünferkarte und bucht beide Dienstage. Das Konto zeigt 5 übrig, 2 reserviert, 3 frei.
3. Person B sieht beim zweiten Dienstag "ausgebucht" und geht auf die Warteliste.
4. Am ersten Dienstag tippt die Trainerin am Handy zweimal auf "anwesend". Das Konto von A zeigt 4 übrig, 1 reserviert, 3 frei.
5. A storniert den zweiten Dienstag mehr als 24 Stunden vorher. Das Konto zeigt 4 übrig, 0 reserviert, 4 frei. B bekommt das Platzangebot, A bekommt keine Erinnerung.

## Umstieg

1. Alle Eversports-Exporte sichern (Kunden, Buchungen, Rechnungen).
2. Kündigungsfrist im Eversports-Vertrag nachsehen.
3. Probelauf mit einem Kurs und einer Trainerin oder einem Trainer.
4. Die zwei Fünferkarten von Hand anlegen, Stand mit beiden Personen abgleichen.
5. Stichtag: Eversports-Buchung schließen, Schalter umlegen. Rückweg ist der Schalter.
6. Kündigen, wenn Stufe 2 zwei Wochen fehlerfrei lief. Das macht Chris.

## Offene Punkte

- **Stripe:** Konto auf den Trägerverein beantragen. Schlüssel trägt Chris selbst in Vercel ein.
- **Preise der drei Abos,** Laufzeit und Kündigungsfrist.
- **Preisliste:** Alle Preise vor dem Start bestätigen lassen. Gibt es eine Zehnerkarte?
- **Gültigkeit der Karten:** Die AGB sagen 3 Jahre ab Jahresende und übertragbar. So wird es gebaut, wenn nichts anderes kommt.
- **Plätze je Kurs.** Im Kursmodell gibt es dafür noch kein Feld.
- **Steuer:** Steuersätze klären, vor allem bei Kinderkursen. Steuerberatung.
- **Recht:** Kündigungsbutton, Widerruf bei Karten und Abos, Einwilligung und Aufbewahrung bei Kinderdaten. Alle Rechtstexte bleiben bis zur Prüfung Entwurf.
- **Tarife:** Der Cron alle 15 Minuten braucht Vercel Pro. Automatische Backups gibt es bei Supabase erst ab Pro. Vercel läuft auf Pro, der Supabase-Tarif ist noch nicht nachgesehen.
- **Trainer:** Mailadressen für die Zugänge.
