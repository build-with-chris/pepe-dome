# Tests

## Wichtig: Die Testsuite löscht Tabellen

`tests/setup.ts` räumt vor und nach **jedem** Test alle Tabellen per `deleteMany`
leer, damit Tests isoliert laufen. Gegen eine echte Datenbank löscht das die
echten Daten.

Deshalb gibt es eine Schutzschranke (`tests/db-guard.ts`): Zeigt `DATABASE_URL`
auf einen gehosteten Anbieter (Supabase, Neon, RDS …), **bricht der komplette
Lauf sofort ab**, bevor ein einziger Test läuft. Gehostete Anbieter sind auch
mit Override gesperrt.

## Wie man Tests ausführt

| Befehl | Was passiert |
|--------|--------------|
| `npm test` | Unit-Tests ohne Datenbank (`DATABASE_URL=` → Prisma-Mock). Schnell, kann nichts löschen. Standard. |
| `npm run test:watch` | Dasselbe im Watch-Modus. |
| `npm run test:db` | Voller Lauf inklusive DB-Tests. Braucht eine **Wegwerf-Test-DB** in `DATABASE_URL`. |

Für `npm run test:db` eine eigene Datenbank setzen, deren Name `test` enthält
oder die auf `localhost` läuft, z. B.:

```bash
DATABASE_URL="postgresql://postgres:pw@localhost:5432/pepe_test" npm run test:db
```

Lokale Docker-DB mit anderem Namen? Dann bewusst freischalten:

```bash
ALLOW_DESTRUCTIVE_DB_TESTS=true DATABASE_URL="postgresql://…@localhost:5432/dev" npm run test:db
```

**Niemals** die Produktions-`DATABASE_URL` aus `.env` für `test:db` verwenden.
Die Schranke fängt es ab, aber der richtige Weg ist eine getrennte Test-DB.

## Admin lokal ansehen, ohne Clerk

Wer unter `/admin` etwas ändert, muss es im Browser ansehen können, auch wenn
die Anmeldung über Clerk gerade nicht klappt. Dafür gibt es den lokalen
Testzugang: Auf `/admin/sign-in` steht dann statt des Clerk-Formulars eine
Rollenwahl (Super Admin, Editor, Viewer). Ein Klick, und man ist als feste
Testperson im Panel. „Testzugang beenden“ in der Seitenleiste führt zurück zur
Rollenwahl.

Start:

```bash
docker start pepe-vertraege-test   # Wegwerf-Postgres auf Port 54329, siehe unten
npm run dev:testzugang
```

Das Skript schaltet Clerk ab, zeigt auf die lokale Wegwerf-Datenbank, setzt
einen ungültigen Resend-Schlüssel (es geht keine Mail hinaus) und bindet den
Server an 127.0.0.1, damit ihn niemand im selben WLAN erreicht.

Die Wegwerf-Datenbank einmalig anlegen:

```bash
docker run -d --name pepe-vertraege-test -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=pepe_test -p 54329:5432 postgres:16
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/pepe_test DIRECT_DATABASE_URL=postgresql://postgres:postgres@localhost:54329/pepe_test npx prisma migrate deploy
```

Prisma nennt in der Ausgabe das Ziel. Dort muss `localhost:54329` stehen.

Der Testzugang greift nur, wenn alles davon gilt:

- Entwicklungsserver (`next dev`). In jedem Build, also auch auf Vercel, ist er aus.
- `NEXT_PUBLIC_DISABLE_CLERK_IN_DEV=true`
- `DATABASE_URL` ist leer oder zeigt auf `localhost`.

Mit der Produktions-`DATABASE_URL` aus der `.env` bleibt der Admin zu. Die
Anmeldeseite nennt dann den Grund. Diese Sperre nicht lockern: Ohne sie stünde
ein Panel ohne Login vor den echten Daten. Die Regeln stehen in
`src/lib/lokaler-testzugang.ts`, die Tests dazu in
`tests/lib/lokaler-testzugang.test.ts`.
