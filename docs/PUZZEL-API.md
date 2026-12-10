# Puzzel ticketing: HTTP endpoints

Puzzel Case Management (`radissonemea.cm.puzzel.com`) is a Rails web app built on jQuery and DataTables. The current integration in `apps/api/src/puzzle/` drives the UI with Playwright: it clicks buttons and reads the HTML.

This page lists the HTTP requests the Puzzel web app sends itself. They were observed on **2026-12-10** in a logged-in browser. They are the basis for moving reads and actions to plain HTTP calls, so that Playwright is only needed for the login.

> **Status:** observed, not yet used by any code. These are internal endpoints, not a published API, and Puzzel can change them without notice. A tenant-specific Swagger doc may exist under *Help → API Documentation* inside Puzzel. That route has not been checked yet.

## Rules for live investigation

Puzzel is a production system shared by the billing team and holds real guest mail.

- **Read only, except list queries.** Reading data and `POST /tickets/table.json` are fine. Never send an email or reply, and never change a ticket (status, assignee, team, priority). Capture write flows only by watching the network log while a person does a real action.
- **`POST /tickets/table.json` changes the account's stored list search** (confirmed 2026-12-10). The stored search is in `data-current-saved-search-params` on `GET /tickets`. Posting that object back as `search` restores it. The HTTP reader in `apps/api/src/puzzle/puzzel-http-client.ts` does this after every sync.
- **`GET /tickets/{ref}/draft_emails/new` creates a draft** on the server, even though it is a GET.
- Opening ticket pages probably marks tickets as read for the logged-in account (not verified).

## Request basics

| Topic | Detail |
|---|---|
| Login | Puzzel ID at `app.puzzel.com/id/Account/Login`, then Microsoft Entra / ADFS, then TOTP, then back to the tenant host. The existing Playwright login is in `puzzel-scraper.ts` (`tryPuzzelLogin`). |
| Session | Cookies for the tenant host. After the browser login they can be reused for plain HTTP calls. |
| CSRF | `<meta name="csrf-token">` on every page, sent as header `X-CSRF-Token`. Forms also carry `authenticity_token`. |
| Headers | `X-Requested-With: XMLHttpRequest`, `Accept: application/json` |
| Bodies | `application/x-www-form-urlencoded`. HTML forms use Rails' `_method` override (`patch` / `put`). |
| `traceId` | The web app appends `?traceId=…` to its requests. Requests without it also returned 200. |
| Responses | Often JSON whose values are **HTML fragments** (timeline, status labels). They are parsed in `apps/api/src/puzzle/puzzel-http-parse.ts` with a small HTML reader (`puzzel-html.ts`), without extra packages. |

## IDs

| What | Value |
|---|---|
| Ticket number in URLs | `ticket_ref`, e.g. `/tickets/2945708` |
| Internal ticket id | `id` in `table.json` and `data-ticket-id` (a different number) |
| Logged-in user | `#avatar_user_id` / `data-current-user-id` on the ticket page |

Teams visible to the integration account, read from the filter form `#ticket_search_team_id`:

| Team | `team_id` | Email channel for replies |
|---|---|---|
| PZ \| Billing Bern | `8249` | `billing.bern`, `channel_id=6387` (confirmed by a real reply) |
| PZ \| Billing Hamburg-City | `8255` | `billing.hamburgcity`, `channel_id=6393` |
| PZ \| Billing Wroclaw | `9931` | `billing.wroclaw`, `channel_id=7332` |
| All Team | `2154` | — |

The channel ids come from the list filter `#ticket_search_channels`, whose option values are `Email-{channel_id}`, e.g. `Email-6387` = `billing.bern`. The Bern value matches the `channel_id` of a captured reply. The other two have not been used in a reply yet. Other billing channels in the tenant follow the same pattern, e.g. `billing.hamburgstpauli` = `Email-6394`.

Opening a ticket loads `/tickets/{ref}/assignable_users|assignable_categories|assignable_forms?team_id={team}`, which confirms the team id for that ticket. A ticket of Hamburg-City showed `8255` and one of Wroclaw `9931`.

Ticket statuses, read from the filter form `#ticket_search_status_id`:

| `search[status_id][]` | Status | `ticket[status]` / `new_status` |
|---|---|---|
| `0` | Open | `open` |
| `1` | Pending | `pending` |
| `6` | On Hold | `on_hold` |
| `2` | Resolved | `resolved` |
| `3` | Closed | — |
| `5` | Error | — |

List searches use numeric status ids. Ticket updates and replies use the status names.

## Read endpoints

### Ticket list: `POST /tickets/table.json`

This is the same request the ticket table sends when it loads, pages or filters.

| Parameter | Example / meaning |
|---|---|
| `draw` | DataTables counter (echoed back) |
| `page`, `per_page` | `per_page` accepted at least up to 500 |
| `order_key`, `order_dir` | e.g. `respond_by`, `desc` |
| `search[team_id][]` | team filter, e.g. `8249` (Bern) or `8255` (Hamburg-City). Empty means all teams visible to the account. The UI's filter form names the same fields `ticket_search[...]`. |
| `search[status_id][]` | numeric status ids (see [IDs](#ids)), e.g. `0`, `1`, `6` for Open, Pending and On Hold. The page also sends one empty value. |
| `search[date_range]`, `search[date_range_type]`, `search[start_time]`, `search[end_time]` | e.g. `All Time`, `all_time`, `0`, unix end |
| `search[q]`, `search[text_search_filter]`, `search[operator]` | full-text search |
| further `search[...]` | organisation, user, priority, channels, tags, categories, forms (sent empty) |

The response is DataTables JSON, `{ draw, recordsTotal, recordsFiltered, data: [...] }`. Each row has:

`id`, `ticket_ref`, `ticket_ref_link`, `status`\*, `priority`\*, `subject`\*, `from`, `from_to`, `assigned` (`-` when unassigned), `team`, `channel`, `tags`, `respond_by`\*, `resolve_by`\*, `opened`\*, `last_activity`\*, `last_inbound_activity`\*, `last_open`\*, `postit_note`, `DT_RowClass` (contains `non-read` for unread), `organisation`, `category_<id>` columns, `expired_tasks`

\* HTML snippets. The timestamp fields carry the exact time in `title="December 22, 2026 12:00"`.

Timing: 100 rows took about 1.6 s, 500 rows about 8.8 s.

### Ticket page: `GET /tickets/{ref}`

Server-rendered HTML, about 180 KB. It contains the attribute forms (see [Write endpoints](#write-endpoints)), `#avatar_user_id`, and the `data-url` hooks the page loads from.

### Timeline: `GET /tickets/{ref}/activity`

Returns JSON `{ timeline: "<li>…</li>…", last_page: boolean }`.

- The list is newest first.
- `li.inbound` / `li.outbound` are emails. `.panel-heading[data-email-id]` holds the email id.
  - `.smart-timeline-time` holds the time, e.g. `December 10, 2026 16:44`.
  - `.email-row-subject` holds the subject.
  - `dl.dl-horizontal` blocks with `dt` `From:` / `To:` (and `Cc:` when set) hold the addresses. The `dd` has the sender name in `strong` and each address in `em.copy-email-address`. For outbound mail the name reads like "<team> by <agent>".
  - `[data-attachment-count]` holds the number of attachments.
- `li.inbound.email-headers` follows each inbound email. It only embeds `/emails/{id}/email_headers` and is not a separate email.
- `li.timeline-event-level-*` are ticket events: rules applied, user changed, status changed and so on.
- How to request older pages (when `last_page` is false) is not captured yet.

### Emails

| Request | Returns |
|---|---|
| `GET /emails/{id}` | rendered email body as a full HTML document (`style`, `script`, `title`, then `body`). Its text matches what the ticket page shows. |
| `GET /emails/{id}/email_headers` | header view |
| `GET /emails/{id}/download` | **raw `.eml`** (`message/rfc822`) with all attachments. This is the best input for parsing and AI analysis. |
| `GET /emails/{id}/check_eml_file` | whether the `.eml` download button is available |
| `GET /secure_attachments/{signed}` | attachment file (signed URL from the timeline) |

### Lookups the ticket page loads

`/tickets/{ref}/assignable_users?team_id=`, `/tickets/{ref}/assignable_categories?team_id=`, `/tickets/{ref}/assignable_forms?team_id=`, `/tickets/{ref}/reassignable_teams`, `/tickets/{ref}/preview` (list hover preview).

## Write endpoints

These are documented for implementation. During investigation they are only observed while a person does the real action.

### Assign to me: `PATCH /tickets/{ref}` (confirmed)

This is form `#ticket-key-attributes-form` with these fields:

- `_method=patch`
- `authenticity_token`
- `ticket[team_id]`
- `ticket[user_id]`
- `ticket[priority]`
- `ticket[status]`

The "Assign To Me" button sets `ticket[user_id]` to `#avatar_user_id` and submits the form. The response is JSON `{ ticket_description, timeline, … }` (HTML fragments), and the timeline shows "User changed from n/a to … by …".

### Status change: `PATCH /tickets/{ref}` (inferred)

This is the same form with `ticket[status]` set to `open`, `pending`, `on_hold` or `resolved`. The "Resolve Ticket" button (`#resolve-ticket-btn`, `data-url=/tickets/{ref}`) has a `data-reasons` attribute, so it may ask for a reason. It has not been captured.

### Reply (confirmed, captured with "Send & Resolve")

| Step | Request | Notes |
|---|---|---|
| 1. Open draft | `GET /tickets/{ref}/draft_emails/new?channel_id=6387` | **Creates the draft.** Returns `{ draft: "<form …>" }` with `data-update-url=/draft_emails/{id}` and `data-send-url=/emails/{id}`. The URL carries `forward=false`. Forwarding presumably uses `forward=true` (not captured). |
| 2. Autosave (optional) | `PUT /draft_emails/{id}` | form fields as below |
| 2b. Subject (optional) | `PATCH /draft_emails/{id}/subject` | `{ subject }` |
| 3. Send | `PUT /emails/{id}` | form fields plus `new_status`. **One request sends the mail and sets the ticket status.** |

The draft form has these fields:

| Field | Meaning |
|---|---|
| `_method` | `patch` |
| `ticket_id` | ticket ref |
| `channel_id` | `6387` (Billing Bern) |
| `new_status` | `open` \| `pending` \| `on_hold` \| `resolved`, chosen by the Send & … button |
| `included_activity` | timeline items to include (checkbox `include_email` per email) |
| `from` | `Billing Bern <…>`, the team channel and not the person |
| `to[]`, `cc[]`, `bcc[]` | recipients |
| `content_email[mime_part_attributes][body]` | HTML body. Puzzel appends the team signature itself. |
| `content_email[mime_part_attributes][id]` | id of the body part (from the draft form) |

The send response, read from the web app's JS, holds `description`, `attachments`, `timeline`, `last_page`, `reply_buttons`, `mergeable`, `deletable` and `auto_collect`.

Puzzel warns about new events before sending only in the browser (`App.TicketEvents.checkForNewEvents`). The server does not check. Our code has to reload `/activity` itself and compare it before sending.

### Attachments on a reply (not captured yet)

The draft's editor declares `data-url-get=/draft_emails/{id}/attach/new` and `data-url-post=/draft_emails/{id}/attach`. Inline images go through `POST /uploads` (multipart). Capture this the next time a real reply is sent with an attachment, such as an invoice PDF.

### Not captured

Internal notes (`/tickets/{ref}/notes/new`), follow-ups, merge, child tickets.

## What this means for `apps/api/src/puzzle`

| Today | With these endpoints |
|---|---|
| The list is read from the rendered table, with 35 fixed sleeps | `table.json` filtered by `team_id=8249`, a few requests per sync |
| The timeline is read from the ticket page | `/activity` plus `/emails/{id}/download` (`.eml` with attachments) |
| Actions click buttons and wait behind the sync in one promise queue | One HTTP request per action, run as queued jobs with priority over the sync |
| The reply clicks the first "Send…" button and the app then sets `RESOLVED` locally | `PUT /emails/{id}` with an explicit `new_status` |
| The sync selects a saved search on the shared account | Filter per request. Prefer a dedicated service account so a person's UI filters are not overwritten. |

Suggested order:

1. Read path over HTTP (list, timeline, email text), with Playwright only for login. Implemented in `puzzel-http-client.ts` and `puzzel-http-parse.ts` (tests: `puzzel-http-parse.test.ts`). Attachments and `.eml` are not read yet.
2. Actions as BullMQ jobs, with a pre-send check (reload `/activity`) and an idempotency key per click. Assign and status come first, then reply.
3. Session persisted encrypted, with a login lockout guard.
4. A separate PM2 worker process.

## Open questions

- The attachment upload flow for replies.
- Whether opening a ticket marks it as read for the account.
- A real reply from Hamburg-City or Wroclaw, to confirm `channel_id` 6393 and 7332.
- How to request older pages from `/activity`.
- Personal account or service account for the integration, and approval by Radisson IT.
