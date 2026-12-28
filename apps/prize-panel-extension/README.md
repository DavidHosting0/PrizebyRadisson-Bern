# PrizeBern Panel — Chrome Extension

Einklappbares Sidepanel für PrizeBern Housekeeping, aktiv auf allen Websites.

## Features

- Rechts andockendes Panel mit PrizeBern-Design
- Login mit denselben Zugangsdaten wie die Webapp
- Team-Chat und private Chats (Umschalter «Team | Privat»), To-Do-/Schichtübergabe, Schichtnotizen, Beschwerden, Leihartikel
- EMMA: BernTicket-Codes und Zimmervorschläge in Reservierung, Check-in-Liste und Zimmerstatus. Bei HRS-Buchungen steht unten links neben dem BernTicket die Rechnungsadresse aus der Bemerkung (ein Klick kopiert sie). Im Folio Management die Knöpfe „Parking“ und „Frühstück“, die Charges auf Folio 1 buchen. Was davon erscheint und wie gross (80–160 %), stellt man im Panel ein: Profilbild → „Anzeige in EMMA“. Standard: alles an, 100 %; gilt pro Browser.
- admin.booking.com: Knopf «Antwort vorschlagen» unter dem Antwortfeld einer Gästebewertung. Nur auf Klick schickt die Extension die Bewertung an die API, dazu die Punktzahl des Gastes, wenn sie auf der Karte gefunden wird (hilft beim Ton; die Statuszeile zeigt sie an); die KI-Antwort kommt ins Feld (nie automatisch gesendet), die englische Übersetzung darunter. Stil und Hotel-Fakten: Admin → Booking-Antworten (`/a/booking-antworten`).

## Entwicklung

```bash
# Im Monorepo-Root
npm install
npm run build -w @housekeeping/shared
npm run dev -w @housekeeping/prize-panel-extension
```

Nach Änderungen in Chrome: `chrome://extensions` → Entwicklermodus → **Aktualisieren** (oder Extension neu laden).

**Ordner laden:** `apps/prize-panel-extension/dist`

**Download-ZIP für Nutzer:** `apps/web/public/downloads/prize-panel-extension.zip` (wird mit `npm run build:extension` erzeugt)

## Lokale API

Standard-Produktion: `https://prizebern.com/api/v1`

Für lokale Entwicklung im Panel **Einstellungen** (Zahnrad) öffnen und setzen:

```
http://localhost:3001/api/v1
```

Oder beim Build:

```bash
VITE_API_URL=http://localhost:3001/api/v1 npm run build -w @housekeeping/prize-panel-extension
```

## Production Build

```bash
npm run build:extension
```

Lädt `dist/` — in Chrome als entpackte Erweiterung installieren.

## Chrome Web Store (Auto-Update)

```bash
npm run build:extension:store
```

Upload: `apps/prize-panel-extension/chrome-web-store.zip`  
Promo tiles: `apps/prize-panel-extension/store-assets/`  
Guide: [CHROME-WEB-STORE.md](./CHROME-WEB-STORE.md)  
Privacy policy (for the listing): `https://prizebern.com/extension-privacy`

## Berechtigungen

Benutzer brauchen die jeweiligen Permissions (z. B. `SHIFT_HANDOVER_READ`, Chat, …), um Kategorien zu sehen.
Den Booking-Antwortknopf sehen Admins und Benutzer mit `REVIEW_REPLY_DRAFT` („Suggest Booking replies“).

## Architektur

- **Content Script** (`src/content/inject.ts`): injiziert Panel-Host + iframe auf http(s)
- **Booking-Antworten** (`src/content/booking-review-reply.ts`, `src/background/review-reply.ts`): Knopf auf admin.booking.com; Rechte-Abfrage und API-Aufruf laufen über den Hintergrund, damit die API keinen CORS-Eintrag für Booking braucht
- **EMMA** (`src/content/emma-*.ts`): Einblendungen in EMMA; Schalter und Grösse pro Stelle in `src/lib/emma-display.ts`
- **Panel** (`src/panel/`): React-App im iframe
- **Private Chats** (`src/components/private-chat/`, `src/lib/direct-chats.ts`): ohne Live-Verbindung, das Panel fragt nach, solange es zu sehen ist (`src/lib/panel-seen.ts`). Nur dann gilt eine Nachricht als gelesen. Der Hinweis unten links nennt nur den Namen, nie den Text; Panel und Content Script sprechen darüber mit `chrome.runtime`/`chrome.tabs` (`src/lib/direct-messages.ts`), damit die Seite nichts mitbekommt
- **Auth**: JWT in `chrome.storage.local` (getrennt von Website-`localStorage`)
