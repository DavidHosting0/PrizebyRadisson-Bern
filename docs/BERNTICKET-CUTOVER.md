# BernTicket: Umzug von bernticket.com nach prizebern.com

BernTicket (Tickets auf Berns Puma-Plattform, api.bern.com) läuft danach als eigener Bereich in prizebern:

- **Rezeption → BernTicket**: Liste, neues Ticket, Bearbeiten, Annullieren, PDF, CSV-Export
- **Rezeption → BernTicket-Import**: Excel-Import und vergangene Imports
- **Admin → BernTicket**: Puma-Zugang, Verbindungsstatus und Status-Abgleich

Wer was darf, regeln die prizebern-Rechte `BERNTICKET_ACCESS` (sehen, PDF) und `BERNTICKET_WRITE` (erstellen, ändern, annullieren, importieren). **Reception Full** hat beide. Die Abläufe bleiben dieselben wie im Gateway.

Der Puzzel-/Meldungen-Teil des alten Gateways wird **nicht** übernommen.

## 0. Vorher prüfen (altes Gateway)

In der `.env` des alten Gateways (`BernTicket/backend/.env`) nachsehen, welche Werte gesetzt sind:

| Variable | Bedeutung |
|---|---|
| `BERN_TICKET_API_TOKEN` | Wenn gesetzt, ist kein Login und kein 2FA nötig (empfohlen) |
| `BERN_TICKET_USER` / `BERN_TICKET_PASSWORD` | Puma-Login (ohne Token; kann 2FA per E-Mail auslösen) |
| `BERN_TICKET_HOST_ID` | Hotel-ID auf Puma (sonst aus dem Login ermittelt) |
| `BERN_TICKET_BASE_URL` | Standard `https://api.bern.com` |
| `BERN_TICKET_USE_CYCLETLS` | `true`, falls Cloudflare normale Anfragen blockiert hat |

Diese Werte entweder später unter **Admin → BernTicket** eintragen, oder dieselben Zeilen in `apps/api/.env` von prizebern übernehmen. Die Admin-Seite hat Vorrang, die `.env` dient als Rückfall.

Falls `BERN_TICKET_USE_CYCLETLS=true` gesetzt war, muss das Paket `cycletls` als Abhängigkeit ins Repo (nicht direkt auf dem Server installieren, sonst stört es den nächsten `git pull`). Ohne das Paket fällt der Client auf normales `fetch` zurück und schreibt einen Hinweis ins Log.

## 1. prizebern deployen

Wie gewohnt (siehe `SERVER-RUNBOOK.md`):

```bash
cd /var/www/PrizeByRadissonBern
git pull
npm ci
cd apps/api && npx prisma migrate deploy && cd ../..
npm run build -w @housekeeping/shared
npm run build -w @housekeeping/api
npm run build -w @housekeeping/web
pm2 restart ecosystem.config.cjs
```

Die Migration `20261212150000_bernticket` legt die Tabellen `BernTicket` und `BernTicketImport` an und ergänzt die beiden Rechte. Beim Start übernimmt **Reception Full** die Rechte automatisch.

Gleich danach **Admin → BernTicket** öffnen, den Puma-Zugang eintragen (falls nicht über `.env`) und **Verbindung testen** klicken. Mit API-Token steht dort „API-Token (kein 2FA nötig)“.

## 2. Daten übernehmen (Umstiegstag)

Am besten in einer ruhigen Zeit, damit in der Zwischenzeit niemand im alten Gateway Tickets anlegt.

1. Altes Gateway stoppen, damit nichts mehr hineingeschrieben wird und sein eigener 30-Minuten-Abgleich nicht parallel läuft:

   ```bash
   pm2 list            # Namen des BernTicket-Backends finden
   pm2 stop <bernticket-backend>
   ```

2. Die SQLite-Datei sichern (Pfad steht in `DATABASE_URL` der Gateway-`.env`, meist `backend/prisma/dev.db`):

   ```bash
   cp /pfad/zu/BernTicket/backend/prisma/dev.db ~/bernticket-dev-$(date +%F).db
   ```

3. Probelauf. Er schreibt nichts und zeigt nur Zahlen und Ersteller ohne prizebern-Konto:

   ```bash
   cd /var/www/PrizeByRadissonBern/apps/api
   npx ts-node prisma/migrate-bernticket-from-sqlite.ts --sqlite ~/bernticket-dev-JJJJ-MM-TT.db
   ```

   Ersteller werden per **E-Mail** einem prizebern-Konto zugeordnet. Ohne passendes Konto bleiben Name und E-Mail am Ticket stehen; das Ticket wird trotzdem übernommen.

4. Übernehmen:

   ```bash
   npx ts-node prisma/migrate-bernticket-from-sqlite.ts --sqlite ~/bernticket-dev-JJJJ-MM-TT.db --apply
   ```

   Die Ticket-IDs bleiben gleich, alte Verweise aus dem Anreise-Check bleiben also gültig. Das Skript lässt vorhandene IDs aus und kann deshalb gefahrlos erneut laufen. Es braucht Node ≥ 22.5 (eingebautes `node:sqlite`).

5. In **Rezeption → BernTicket** prüfen, dass Anzahl und Status-Zähler zum Probelauf passen.

## 3. Panel-Extension

Version **1.1.38** spricht BernTicket über prizebern mit der normalen Panel-Anmeldung an. Den separaten bernticket.com-Login gibt es dort nicht mehr. Ältere Versionen funktionieren nur, solange das alte Gateway läuft. Nach dem Stopp zeigen sie Fehler, also die neue Version verteilen (`/extension-install`).

## 4. Aufräumen

- Den Text der Anleitung „BernTicket“ unter **Anleitungen** anpassen (er beschreibt noch bernticket.com).
- Optional `bernticket.com` per Nginx auf `https://prizebern.com/r/bernticket` umleiten.
- Das alte Gateway erst endgültig entfernen, wenn alles ein paar Tage läuft. Bis dahin ist die SQLite-Datei die Rückfallebene.

## Zurück, falls nötig

Die SQLite-Datei wird nur gelesen. Ein Neustart des alten Gateways (`pm2 start <bernticket-backend>`) stellt den alten Zustand wieder her. Tickets, die in der Zwischenzeit in prizebern erstellt wurden, gibt es dort nicht. Auf Puma existieren sie trotzdem.
