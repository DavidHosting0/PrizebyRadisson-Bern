# Housekeeping Operations Platform

**Git:** Initialize and push from **this folder** (the monorepo root with `apps/` and `package.json`). If GitHub only shows `.gitattributes`, see **[GITHUB-FIX.md](GITHUB-FIX.md)**.

Single-hotel housekeeping stack: **NestJS** API (REST + Socket.IO), **Next.js** web app, **PostgreSQL**, **S3-compatible** uploads.

## Prerequisites

- Node.js 20+
- PostgreSQL 16 (or use Docker when available)

## Setup

1. Copy environment files:

   - `apps/api/.env` from `.env.example` (repo root)
   - `apps/web/.env.local` from `apps/web/.env.local.example`

2. Install dependencies:

   ```bash
   npm install
   npm run build -w @housekeeping/shared
   ```

3. Create the database and apply migrations:

   ```bash
   cd apps/api
   npx prisma migrate deploy
   npx prisma db seed
   ```

   If you use Docker: `docker compose up -d postgres minio` then run migrations.

4. **MinIO / S3** (optional for local photo upload): start MinIO (`docker compose up -d minio`), create bucket `housekeeping`, and keep `S3_*` vars in `apps/api/.env`.

## Run (development)

```bash
npm run dev:api
npm run dev:web
```

## Production (PM2 on a shared server)

- **SSH + GitHub first-time deploy:** **[DEPLOY-SSH-GITHUB.md](DEPLOY-SSH-GITHUB.md)** (step-by-step from clone to Nginx). Example deploy directory on the server: **`/var/www/PrizeByRadissonBern`**.
- **Server with other PM2 apps:** **[SERVER-RUNBOOK.md](SERVER-RUNBOOK.md)** (ports, clone URL, env, PM2, Nginx, updates).
- **PM2 / env / updates:** **[DEPLOY-PM2.md](DEPLOY-PM2.md)** and **[ecosystem.config.cjs](ecosystem.config.cjs)**. Use free ports (e.g. 3100/3101), set `WEB_ORIGIN` and `NEXT_PUBLIC_API_URL` for your public URLs, put Nginx in front if you serve HTTPS.

- API: `http://localhost:3001/api/v1`
- Web: `http://localhost:3000`

## Demo users (after seed)

| Role        | Email                   | Password      |
| ----------- | ----------------------- | ------------- |
| Admin       | admin@demo.local        | Password123!  |
| Housekeeper | housekeeper@demo.local  | Password123!  |
| Supervisor  | supervisor@demo.local   | Password123!  |
| Reception   | reception@demo.local    | Password123!  |

## PWA

`apps/web/public/manifest.json` is registered in the root layout. Add icons and a service worker later for installability.

**Web push (optional):** configure VAPID keys in the API, register a service worker on the web app, and subscribe with the Notifications API; wire urgent `service_request` Socket.IO events to `registration.showNotification` when the page is in the background.

## Webhooks / realtime

Socket.IO namespace `/operations` broadcasts `room.status_updated`, `service_request.*`, and checklist events. The reception floor view subscribes and refreshes room data.

## AI (Claude)

All AI features call Claude through `apps/api/src/ai/claude.service.ts` (`@anthropic-ai/sdk`). OpenAI is no longer used.

- **One API key per module**, pasted under Admin → KI (`/a/ai`), stored AES-GCM-encrypted like the other credentials. A module without a key stays off. Separate keys show usage and cost per feature in the Claude Console.
- **Model per module**: `fast` = Claude Haiku 5.5, `balanced` = Claude Sonnet 5.5, `best` = Claude Opus 5.5. Defaults (changeable on the page): chat translation, review analysis, Monitor Map news, Event-Radar and arrival-check remarks → Haiku; Puzzel ticket analysis and Booking replies → Sonnet. Module list and defaults: `packages/shared/src/ai-modules.ts`.
- Answers come as JSON via structured outputs; schemas avoid union types (unknown = empty string). Sonnet/Opus calls opt into the server-side refusal fallback (`fallbacks: "default"`).
- **Prüfen** on the page reads the model info with the key (no tokens billed).
- Event-Radar: the estimate of visitors and hotel impact (`apps/api/src/event-radar/event-radar-ai.service.ts`, stored in `EventRadarEvent.aiAnalysis`) uses the `eventRadar` module; without its key the estimate is skipped and the radar works as before.

## Review Analyzer (Hotel Review Intelligence)

Permission-gated Reception module under `/r/review-analyzer/*`.

- **Permission:** `REVIEW_ANALYZER_READ` — **not** included in Reception Full. Grant via Admin → Roles/Users. Admins have all permissions automatically.
- **Settings** tab is **Admin-only**; other subpages require the permission.
- **Data:** Booking.com reviews scraped with Playwright (shared Chromium + mutex with Puzzel). First successful empty DB run imports the last **24 months**; then hourly incremental imports.
- **AI:** Claude module "Bewertungsanalyse" (Admin → KI, default Claude Haiku 5.5). Without a key a score-based guess is stored. A first import of ~2k–5k reviews costs roughly 1–3 USD with Haiku.
- **Queues:** BullMQ via `REDIS_URL` (falls back to in-process if Redis is down). Start Redis: `docker compose up -d redis`.
- **Playwright:** `cd apps/api && npx playwright install chromium`
- **Env:** see `REVIEW_ANALYZER_*` and `REDIS_URL` in `.env.example`.
- **API:** `/api/v1/review-analyzer/*` (overview, reviews, analytics, alerts, reports, import, analyze, export, settings).
- **Periods:** `GET /review-analyzer/analytics/timeline?granularity=day|week|month|quarter|year&from&to` computes averages from the reviews themselves (`review-timeline.logic.ts`), not from daily averages. A day without reviews has no average.
- **QR cards** (`/r/review-analyzer/qr`, code in `apps/api/src/review-qr/`): one code per card or place, print PDFs (print shop with bleed, or A4), scans per code. Table tents are one sheet with three folds and two slits, no glue; their shape is in `print/tent-net.ts`, and page 2 of the print shop file is the die line in the spot colours `CutContour` and `Crease`. Posters are A3 (layout in `print/poster.ts`). Cards for check-out come in several designs (`REVIEW_CARD_DESIGNS`, drawn in `print/checkout-cards.ts`), table tents and posters share the sayings (`REVIEW_SAYINGS`, texts in `print/print-texts.ts`, drawings in `print/sayings.ts`); every printed design has a code of its own. Luggage tags (`print/luggage.ts`) are strips with two parts, one for the bag and one for the guest, with the same four-digit number and a code each (`partOfId` links them); `numbersUsed` makes sure that every print file contains new numbers. Coffee cups (`print/cup.ts`) are a curved wrap for a common 8 oz cup and the water bottle (`print/bottle.ts`) is a label for half a litre; both have to be fitted into the template of the supplier. The guest card (`print/guest-card.ts`, `GET /review-qr/guest-card`) is for guests whose stay is not going well: no code, no request for a review, and fields to type in on the A4 file. The printed address is `<publicBaseUrl>/q/<slug>`; it cannot change after printing. `apps/web/app/q/[slug]/route.ts` counts the scan and redirects straight to Booking.com, there is no page in between. Phones that are signed in to the staff app are not counted. Each scan stores the code and the time, no names, IP addresses or cookies.
- **Drink voucher:** Booking.com and Google do not allow rewards for reviews. The voucher is a gift that does not depend on a review. Keep it that way when changing texts.
- Seed installs topic taxonomy only (no demo reviews). Trigger import from Dashboard or Admin Settings.

## Puzzel tickets

Reception (`/r/puzzle`) and Admin (`/a/puzzle`) views of Puzzel billing tickets, with AI analysis and reply drafts. The code lives in `apps/api/src/puzzle/`. It uses Puzzel's own HTTP endpoints; Chromium (Playwright) is only used for the login (Entra/ADFS + TOTP). Tickets sync every 15 minutes once credentials are stored under Admin → Puzzle. The AI analyses by itself only tickets opened in Puzzel after `PuzzelSettings.autoAnalyzeFrom` (set when the prepared-reply migration runs); older tickets are analysed when someone opens them. It then looks for the reservation and, only after that, prepares a reply; once a person has confirmed the reservation, the invoice PDFs come from EMMA, with the recipient the guest asked for; nothing is sent until a person has checked it and clicks send. The reservation is found by its number or by the guest's name with the arrival or departure date (`puzzel-reservation-match.ts`); when that is not clear, a person chooses. Every ticket shows the reservation with its data; one click confirms it and prepares the rest. The page warns when the sender does not seem to belong to the reservation that was found. Rules: [docs/PUZZEL-RESERVATION-SEARCH.md](docs/PUZZEL-RESERVATION-SEARCH.md).

- **Actions:** staff can assign a ticket, change its status and send a reply with attachments (PDF, JPG, PNG) from the ticket view. Everything goes through the team's shared Puzzel account. PrizeBern records who asked and puts the sender's name into the signature. Actions are off until an admin turns on "Aktionen in Puzzel erlauben" and lists who may act; admins always may.
- **Safety:** before writing, PrizeBern re-reads the ticket and stops on new emails, a changed status or different recipients. A reply with an unclear result is marked "Unklar" and never sent again automatically.
- **Finding tickets:** the search looks at open and resolved tickets together and needs every word (names, numbers, senders, text). The list can be filtered by category, urgency, topic and by whether the reservation was found; a ticket shows other tickets of the same guest, sender or reservation.
- **Endpoints and details:** [docs/PUZZEL-API.md](docs/PUZZEL-API.md) lists the HTTP requests, the action rules and the open questions.
- **Live system:** Puzzel is production and shared by the billing team. Investigate read-only; see the rules in that document.
- **Tests:** `cd apps/api && node --require ts-node/register/transpile-only --test src/puzzle/*.test.ts` (not part of `npm test`).
