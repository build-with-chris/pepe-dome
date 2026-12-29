# Kursbuchung: Einrichten, Bedienen, Betreiben

Eigene Buchung statt Eversports. Warum sie so gebaut ist, steht in [specs/kursbuchung.md](specs/kursbuchung.md).

## Stand

| Teil | Zustand |
|---|---|
| Kursplan, Buchung, Konto, Warteliste, Mails | gebaut, lokal geprüft, am 27.12.2026 auch die Kundenanmeldung mit Code |
| Trainerbereich, Verwaltung im Admin | gebaut, lokal geprüft |
| Zahlung, Karten und Abos über Stripe | gebaut, am 27.12.2026 in der Stripe-Sandbox des Vereins geprüft: Kauf, abgelehnte Karte, Abbruch, Erstattung, Abo, Kündigung, Pause, gescheiterte Folgezahlung. Noch nicht mit echtem Geld |
| Urban Sports Club, Wellpass | nur Eintrag von Hand. Es gibt keine Verbindung zu den Anbietern |
| Workshops | eigener Bereich mit eigenem Preis, gebucht für sich selbst oder ein Kind |
| Produktion | seit dem 27.12.2026 eingeschaltet. Rechtstexte noch nicht geprüft |
| Eversports | Mehrfachkarten, Abos und Kinder-Akrobatik laufen dort weiter, bis Laufzeiten feststehen. Die Links dahin hängen an `src/lib/eversports.ts` |

## Einschalten

In dieser Reihenfolge. Bis zum letzten Schritt sieht niemand etwas davon.

1. **Datenbank sichern** und dann die Migration `20261227180000_add_kursbuchung` mit `npx prisma migrate deploy` einspielen. Nie `migrate dev` gegen die Produktion. Die Migration legt nur neue Tabellen an.
2. **Rechtstexte prüfen lassen:** AGB Abschnitt 8a und 10b, Datenschutz Abschnitt 9b (`src/components/legal/RechtstexteBuchung.tsx`). Sie sind Entwürfe. Kursregeln und Widerrufsbelehrung stehen nur einmal, in `src/lib/buchung/rechtstexte.ts`. Website und Mails lesen beide von dort.
3. **Stripe** (kann später kommen, bis dahin gibt es nur "vor Ort bezahlen"):
   - Eigenes Konto für den Trägerverein anlegen und zuerst im Testmodus arbeiten.
   - In Vercel `STRIPE_SECRET_KEY` eintragen.
   - Webhook auf `https://<Domain>/api/webhooks/stripe` anlegen, mit diesen Ereignissen: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, `invoice.payment_failed`, `charge.refunded`. Als API-Version `2026-12-16.endive` wählen, dieselbe nutzt unser Stripe-Paket.
   - Dessen Geheimnis als `STRIPE_WEBHOOK_SECRET` eintragen.
   - Das Kundenportal in Stripe einschalten, damit man die Zahlungsart ändern kann. Kündigen dort abschalten, das läuft über unser Konto mit Mindestlaufzeit.
   - Mit Stripes Testkarten einmal kaufen, abbrechen, erstatten, ein Abo abschließen und kündigen.
4. **Schalter:** `BUCHUNG_AKTIV=true` in Vercel eintragen und neu ausliefern. Zurück geht es genauso.
5. **Daten übernehmen:** `scripts/eversports-uebernahme.ts` legt Trainer:innen, Kursangebote und Preise an. Ohne `--schreiben` zeigt es nur, was es täte. Preise bleiben unsichtbar, bis sie jemand im Admin prüft und aktiv schaltet. Offenes meldet es, etwa Kurse ohne Platzzahl. Den Rest im Admin ergänzen und die Regeln ansehen.
6. **Offene Karten** aus Eversports (dort unter Produkte, Analyse) unter Kunden von Hand ausstellen, Art "Übernahme".
7. **Probelauf** mit einem Kurs und einer Trainerin oder einem Trainer, erst danach alle Kurse.

### Umgebungsvariablen

| Name | Wofür |
|---|---|
| `BUCHUNG_AKTIV` | Schalter, nur `true` schaltet ein |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | nur zusammen wirksam |
| `BUCHUNG_TEAM_AN` | Antwortadresse der Mails und Ziel für Kündigungen, sonst info@pepe-dome.de |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CRON_SECRET` | schon vorhanden |
| `SUPABASE_ANON_KEY` | freiwillig, sonst nutzt der Server den Service-Schlüssel |

## Für Trainer:innen

1. Unter `/trainer` mit der eigenen Mailadresse anmelden. Dieselbe Adresse muss im Admin unter Termine bei den Trainer:innen stehen und aktiv sein. Dann gibt es die Rolle "Trainer:in" beim ersten Anmelden von selbst, ohne Freigabe.
2. Kurs antippen, bei jeder Person "Da" oder "Nicht da" wählen. Erst wenn "Gespeichert." darunter steht, ist es gespeichert. Zweimal tippen bucht nichts doppelt ab.
3. **Karte:** "Da" entwertet eine Einheit. "Nicht da" kostet nichts. Falsch getippt? Einfach umstellen, die Einheit kommt zurück.
4. **Vor Ort bezahlen:** Geld annehmen und "Bezahlt" tippen. Vertippt? "Zahlung zurücknehmen". Den Kassenbeleg ersetzt das nicht.
5. **Urban Sports und Wellpass:** Gast nachtragen, falls er nicht in der Liste steht. Ist der Kurs voll, kann das nur das Team. Der Gast muss selbst in seiner App einchecken, sonst zahlt der Anbieter nicht. Bestätigung zeigen lassen und "Check-in-Bildschirm gesehen" tippen.
6. **Nachricht schreiben:** Geht als Mail an alle oder an ausgewählte Teilnehmende, bei Kindern an das Elternteil. Mailadressen siehst du nicht, Antworten gehen an das Team. Möglich bis 14 Tage nach dem Kurs.
7. **Ändern:** Tag, Uhrzeit, Hinweis und Vertretung für diesen einen Termin. Bei neuer Anfangszeit oder Vertretung bekommen alle eine Mail. Wer den Kurs abgibt, sieht ihn danach nicht mehr. Mehr Plätze gibt nur das Team frei.
8. **Absagen:** Löst alle Buchungen und schickt allen eine Mail, auf Wunsch mit Grund. Lässt sich nicht zurücknehmen. Das Team erfährt von jeder Absage und Änderung per Mail.
9. **Kein Netz:** Es erscheint ein gelber Balken. Dann auf Papier abhaken, später die Seite neu laden und nachtragen.

## Für das Team

| Seite im Admin | Wofür |
|---|---|
| Termine | Woche ansehen, Termine ändern, absagen oder zusätzlich anlegen. Darunter: welche Kurse buchbar sind und wer unterrichtet |
| Kunden | Person suchen oder anlegen, für sie buchen, stornieren, Kind anlegen, Karte ausstellen |
| Produkte | Schnupperstunde, Einzelstunde, Karten und Abos mit Preis |
| Buchungen | "Zu erledigen", Kennzahlen, Export, Regeln, Protokoll |

**Editor** darf Termine pflegen, für Personen buchen, stornieren und Karten ausstellen. **Nur Super Admin:** Preise, Regeln, Guthaben korrigieren, Geld erstatten, Kulanz nach der Frist, Trainer:innen anlegen, Export, Auskunft und Konto löschen.

- **Termine:** entstehen aus den Wochenzeiten des Kurses, acht Wochen im Voraus. Wer die Wochenzeiten ändert, verschiebt nur Termine ohne Buchung. Gebuchte Termine einzeln verlegen oder absagen, dann bekommen alle eine Mail.
- **Workshops:** Ein Kurs ohne Wochenzeiten mit Bereich "Workshops". Er steht nur im Buchungsplan, nicht im Kursprogramm. Karten und Abos für alle Kurse gelten dort nicht, der Preis braucht den Bereich "Workshops". Beispiel: `scripts/workshop-salto.ts`. Als Ticketlink am Event dient `https://www.pepe-dome.de/kursplan?termin=<Id>`.
- **Doppelte Plätze vermeiden:** Solange Eversports läuft, zählt jedes System seine Plätze für sich. Wer dort mit einer Karte bucht, steht hier nicht in der Liste.
- **Karten:** Der Stand ist die Summe eines Journals, das sich nur ergänzen lässt. Fehler werden mit einer Gegenbuchung und Grund korrigiert.
- **Erstattungen:** Rechtzeitig stornierte Online-Zahlungen gehen von selbst zurück. Klappt es nicht, versucht es das System alle 15 Minuten wieder und zeigt es unter "Zu erledigen".
- **Kündigung und Widerruf** über das öffentliche Formular landen unter "Zu erledigen". Sie werden nicht von selbst wirksam, weil sich dort jede Person mit jedem Namen eintragen kann.
- **Konto löschen** geht erst, wenn kein Abo, kein künftiger Termin und kein Guthaben mehr offen ist.
- **Umsatz im Admin** ist eine Übersicht, kein Kassenbuch und kein Steuerbeleg.

## Betrieb

Der Cron `/api/cron/buchung` läuft alle 15 Minuten (Vercel Pro) und erledigt: Termine anlegen, Platzangebote weiterreichen, Erstattungen, Abo-Abgleich, Ablauf von Karten, Erinnerungen, Mailversand, Aufräumen. Jede Aufgabe darf ausfallen oder doppelt laufen.

| Was klemmt | Wo nachsehen |
|---|---|
| Mail kam nicht an | Admin, Buchungen, "Zu erledigen". Sechs Versuche über gut acht Stunden, danach von Hand |
| Bezahlt, aber keine Buchung | Stripe, Entwickler, Webhooks: Ereignis erneut senden. Doppelt schadet nicht |
| Trainer:in sieht keine Kurse | Mailadresse im Admin und in Clerk vergleichen, Zuordnung am Kurs prüfen |
| Alles steht | Vercel-Log nach `[buchung]` durchsuchen. Notausgang: `BUCHUNG_AKTIV` leeren. Schon bezahlte Vorgänge verarbeitet der Webhook weiter |

### Sicherung und Wiederherstellung

Supabase sichert automatisch erst ab dem Pro-Tarif. Welcher Tarif läuft, ist nicht geprüft. Der Weg unten ist mit Demo-Daten geprobt, mit einer Sicherung aus der Produktion noch nicht. Beides gehört vor den Start.

Von Hand sichern, mit der direkten Verbindung aus dem Supabase-Dashboard und in einen Ordner außerhalb des Repos:

```bash
pg_dump "$DIREKTE_VERBINDUNG" --format=custom --no-owner --schema=public --file=pepe-sicherung.dump
```

Probe in eine leere lokale Datenbank:

```bash
pg_restore --no-owner --dbname=postgresql://postgres:postgres@localhost:54329/pepe_probe pepe-sicherung.dump
```

Die Meldung `schema "public" already exists` ist dabei normal. Danach in beiden Datenbanken die Zeilen von `bookings` und die Summe von `pass_entries.units` vergleichen.

## Entwickeln

- Die Logik liegt in `src/lib/buchung/`, die Routen darüber sind dünn. `route.ts` prüft Schalter, Herkunft und Fehler für alle.
- Sperren immer in der Reihenfolge Termin, Buchung, Abo, Karte. In einer Transaktion nie `db` benutzen, nur `tx`.
- DB-Tests nur gegen eine lokale Wegwerf-Datenbank:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/pepe_buchung_test DIRECT_DATABASE_URL=postgresql://postgres:postgres@localhost:54329/pepe_buchung_test npm run test:db -- tests/integration/buchung
```

- Beispieldaten: `scripts/buchung-demo.ts`, bricht bei nicht lokaler Datenbank ab.
- **Trainingsseite:** Mit Schalter ersetzt der eigene Kursplan (`KursplanAufSeite.tsx`) das Widget von Eversports. Ohne Schalter bleibt das Widget. `EversportsWidget.tsx` kann nach der Kündigung weg.
- **Luftakrobatik beim Partner:** `src/lib/partner-kurse.ts` leitet je Wochentag zur richtigen Anmeldung von Aircrobatic Studios. Ändert der Partner die Nummern in seinem Buchungssystem, nur dort anpassen.
- **Ausfall:** Wer online bezahlt hat, bekommt eine Gutschrift für einen Ersatztermin und kann sie im Konto gegen Geld tauschen.
- **Löschfristen:** Der Cron löscht ungenutzte Konten nach drei Jahren zum Jahresende (`loescheAlteKonten`).
- Ohne Mailversand steht der Anmeldecode im lokalen Testzugang im Terminal. Dafür muss Supabase Auth lokal laufen (`NEXT_PUBLIC_SUPABASE_URL` auf localhost), sonst bricht die Anmeldung mit Absicht ab.

## Offen

- **Von Chris:** Plätze für Cyr Wheel, Urban Acrobatics und Kinder-Capoeira, Mindestlaufzeit der Abos, Bestätigung der Preise.
- **Prüfen lassen:** Rechtstexte, Mehrwertsteuer (vor allem Kinderkurse), ob die Belege von Stripe reichen, Aufzeichnung der Barzahlungen.
- **Urban Sports Club:** QR-Code für den Standort, Zugang zum Partnerportal, Provider-ID und Location-ID. Für eine Schnittstelle: connect@urbansportsclub.com.
- **Wellpass:** Partnervertrag und die Frage, ob sie eine eigene Software anbinden.
- **Bewusst nicht gebaut:** Rechnungen mit eigener Nummer, Import der Kundendaten aus Eversports, SEPA-Lastschrift, Partnerkontingente, Familienrabatte.
