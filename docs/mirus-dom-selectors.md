# Mirus NEO DOM selectors (Dienstplan)

Confirmed live against `https://neo.mirus.ch/webapp/shifts/shift` (Aug 2026).

## URL pattern

- Day view: `https://neo.mirus.ch/webapp/shifts/shift/YYYY-MM-DD`
- Base (today): `https://neo.mirus.ch/webapp/shifts/shift`

## Interaction (required)

The first paint is a **compact avatar strip** (initials / photos). Team shift times are **not** visible until the day detail list is opened:

1. Wait for `.team-color-container`
2. Read the own day card (see below). Opening the team list can replace this page, and the own card with it
3. Click the first `.team-color-container` (do **not** treat the own day card `Arbeitszeit` as “already open”)
4. Wait until team rows exist: `.card … .row.mb-3` with `Arbeitszeit` (or heading `Anwesend`)

Failing step 3 when the sync account already shows own `Arbeitszeit` scrapes **only the logged-in user**.

## Expanded day list

| Role | Selector / text |
|------|-----------------|
| Person row | `.card.card-default .row.mb-3` |
| Full name | `.small.fw-bold` / `.fw-bold` |
| Cost-center / shift badge | `.badge` (e.g. `K1`, `H`, `F1`) |
| Work time label | text `Arbeitszeit` |
| Work time value | sibling `.col-6` → `HH:MM - HH:MM` |
| Break | text `Pause` (ignored for roster) |
| Note of the shift | `.row.mb-1` with a single `.col-12.small.fg-grey`, above `Arbeitszeit`; only there when filled |
| Person photo / id | `img[src*="/Persons/{uuid}/"]` `alt` = full name |
| Section present | heading `Anwesend` |
| Section absent | heading `Abwesend` (no `Arbeitszeit` → skip) |

## Time handling

- Pattern: `\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}`
- Overnight shifts (`22:00 - 07:00`): end date = start date + 1 day
- Absences (`Absenz`, `Ferien`) without `Arbeitszeit` are skipped

## Shift codes and notes

Codes seen on 30 December 2026: `F1` early, `T1` middle, `S1`/`S3` late and `N2` night at the
reception, `K1` kitchen, `B/K` rooftop bar, `H` housekeeping, `HSP` late housekeeping, `T`
technician, `B` office. The code says what a person does on that day, also when they help out in
another team.

`Arbeitszeit` is the planned time. In exceptions the real time stands only in the note
(`12-21 Uhr`), and so does a task (`lost&found/Puzzle bis 18 Uhr`). The sync stores the note with
the shift; the morning brief reads it (`apps/api/src/arrival-check/shift-note.ts`). The roster does
not show it, because a note can be personal.

## User ID

Prefer Person UUID from thumbnail URL `/file/documents/thumbnails/.../Persons/{uuid}/...`.
Fallback: normalized display name (lowercase, collapsed whitespace).

## Own day card (logged-in account)

The sync login user is **not** in the team avatar strip. Their day sits in the outer
`.card.card-default.shadow.p-2.mb-5` above `prize Schweiz GmbH` / `.team-color-container`:

| Role | Selector / text |
|------|-----------------|
| Initials avatar | `.row.mb-2 .mud-avatar` (e.g. `CE`) |
| Status badge | `.row.mb-2 .badge` (`Absenz`, cost center, …) |
| Own details | `.card-text.small` **outside** nested `.card.p-4` |
| Work time | label `Arbeitszeit` in `col-4` / value in `col-8` |
| Note | as in the team list, inside `.card-text.small` (not seen yet for this account) |
| Cost center | label `Kostenstelle`, e.g. `Front Office`; only on the own card |
| Absence | `Absenztyp` (no shift persisted) |

Identity for mapping: always `login:<configured user name>` (`mirusLoginAccountId`), so the
mapping does not depend on what Mirus shows. The name comes from `/webapp/common/settings`,
else the email in `.userProfileMenu img[alt]`. Rows that earlier syncs stored under the email
or the `/Persons/{uuid}/` photo id are merged into that id. The self person is always upserted
into the employee map even on Absenz-only days and is marked «Mirus-Login» in
Admin → Integrationen, where it has to be linked like everyone else.

## Note on browser HARs

Chrome often exports only thumbnail image requests for this page (WebSocket / Blazor frames omitted). The authoritative UI flow is login → `/webapp/shifts/shift/{date}` → click avatar → scrape `Arbeitszeit` cards (team) + own day card.

