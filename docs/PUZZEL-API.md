# Puzzel ticketing: HTTP endpoints

Puzzel Case Management (`radissonemea.cm.puzzel.com`) is a Rails web app built on jQuery and DataTables. PrizeBern talks to it through the same HTTP requests the Puzzel web app sends itself. Chromium (Playwright) is only used for the login. The code is in `apps/api/src/puzzle/`.

The requests on this page were observed on **2026-12-10** in a logged-in browser. The attachment upload was captured the same day while a person sent a real reply.

> **Status:** reads are in use (sync every 5 minutes by default, `PUZZEL_SYNC_MINUTES`). Writes (assign, status, reply with attachment and signed name) ran once against live Puzzel on **2026-12-11**, on a test ticket, and all succeeded. Only the assign write itself is still unproven: the test ticket was already on the team account, so PrizeBern did not need to write. These are internal endpoints, not a published API, and Puzzel can change them without notice. A tenant-specific Swagger doc may exist under *Help → API Documentation* inside Puzzel. That route has not been checked yet.

## Rules for live investigation

Puzzel is a production system shared by the billing team and holds real guest mail. These rules apply to anyone exploring Puzzel by hand or with scripts. PrizeBern's own writes go through the actions queue described in [How PrizeBern acts in Puzzel](#how-prizebern-acts-in-puzzel).

- **Read only, except list queries.** Reading data and `POST /tickets/table.json` are fine. Never send an email or reply, and never change a ticket (status, assignee, team, priority). Capture write flows only by watching the network log while a person does a real action.
- **`POST /tickets/table.json` changes the account's stored list search** (confirmed 2026-12-10). The stored search is in `data-current-saved-search-params` on `GET /tickets`. Posting that object back as `search` restores it. The HTTP reader in `apps/api/src/puzzle/puzzel-http-client.ts` does this after every sync.
- **`GET /tickets/{ref}/draft_emails/new` creates a draft** on the server, even though it is a GET.
- **`POST /draft_emails/{id}/attach` adds a file to a draft.** The draft stays in Puzzel if it is not sent.
- Opening ticket pages probably marks tickets as read for the logged-in account (not verified).

## Request basics

| Topic | Detail |
|---|---|
| Login | Puzzel ID at `app.puzzel.com/id/Account/Login`, then Microsoft Entra / ADFS, then TOTP, then back to the tenant host. Done with Chromium in `puzzel-login.ts` (`puzzelBrowserLogin`). Credentials and codes are never logged. |
| Session | Cookies for the tenant host, reused for plain HTTP calls. `PuzzelSessionService` stores them encrypted in `PuzzelSession` (row `default`; the rows `emma…` belong to PUZZEL-RESERVATION-SEARCH.md, section 5c) and logs in again when they expire. After 3 failed logins in a row, automatic logins pause for 30 minutes, doubling up to 24 hours. |
| CSRF | `<meta name="csrf-token">` on every page, sent as header `X-CSRF-Token`. Forms also carry `authenticity_token`. A `422` on a write means the token or session is stale. |
| Headers | `X-Requested-With: XMLHttpRequest`, `Accept: application/json` |
| Bodies | `application/x-www-form-urlencoded`. HTML forms use Rails' `_method` override (`patch` / `put`). File uploads use `multipart/form-data`. |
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

PrizeBern sends these from `apps/api/src/puzzle/puzzel-http-writer.ts`. The forms are read and filled in `puzzel-write-parse.ts`, tested with made-up fixtures in `puzzel-write-parse.test.ts`. Write requests are never retried automatically.

### Assign: `PATCH /tickets/{ref}` (confirmed)

This is form `#ticket-key-attributes-form` on the ticket page with these fields:

- `_method=patch`
- `authenticity_token`
- `ticket[team_id]`
- `ticket[user_id]`
- `ticket[priority]`
- `ticket[status]`

The "Assign To Me" button sets `ticket[user_id]` to `#avatar_user_id` and submits the form as `POST` with `_method=patch`. The response is JSON `{ ticket_description, timeline, … }` (HTML fragments), and the timeline shows "User changed from n/a to … by …". PrizeBern does the same, then reads the ticket page again to confirm the change.

**A ticket must be assigned to the account before it can answer it.** Until then the ticket page offers no reply and no forward (known from the hotel, not yet looked at on a live page). The first real reply after the test of 2026-12-11 failed on this on 2026-12-31 ("Kein Antwort-Kanal gefunden"); the ticket of that test already was on the account.

### Status change: `PATCH /tickets/{ref}`

This is the same form with `ticket[status]` set to `open`, `pending`, `on_hold` or `resolved`. **Resolving needs no reason**: the team does not give one, and PrizeBern sends the new status alone. The "Resolve Ticket" button in the web app (`#resolve-ticket-btn`) carries a `data-reasons` attribute; PrizeBern does not use that button but sends the form.

### Reply (confirmed, captured with "Send & Resolve")

| Step | Request | Notes |
|---|---|---|
| 1. Open draft | `GET /tickets/{ref}/draft_emails/new?channel_id=6387` | **Creates the draft.** Returns `{ draft: "<form …>", attachments: "<…>" }` with `data-update-url=/draft_emails/{id}` and `data-send-url=/emails/{id}`. The URL carries `forward=false`; for forwarding see [Forward](#forward-not-seen-live-yet). |
| 2. Autosave (optional) | `PUT /draft_emails/{id}` | form fields as below |
| 2b. Subject (optional) | `PATCH /draft_emails/{id}/subject` | `{ subject }` |
| 2c. Attachments (optional) | see [Attachments on a reply](#attachments-on-a-reply) | one request pair per file |
| 3. Send | `PUT /emails/{id}` | form fields plus `new_status`. **One request sends the mail and sets the ticket status.** Puzzel answers with `text/javascript` (Rails UJS), not JSON (seen live 2026-12-11). A 2xx alone does not prove that the mail is out, so PrizeBern looks for it on the timeline afterwards. |

The draft form has these fields:

| Field | Meaning |
|---|---|
| `_method` | `patch` |
| `ticket_id` | ticket ref |
| `channel_id` | `6387` (Billing Bern) |
| `new_status` | `open` \| `pending` \| `on_hold` \| `resolved`, chosen by the Send & … button |
| `included_activity` | hidden field that the draft fills itself |
| `from` | `Billing Bern <…>`, the team channel and not the person |
| `to[]`, `cc[]`, `bcc[]` | recipients, filled in by the draft |
| `content_email[mime_part_attributes][body]` | HTML body, without the signature |
| `content_email[mime_part_attributes][id]` | id of the body part (from the draft form) |
| `custom_signature` | **the team signature** as HTML, a field of its own. The draft fills it in, and the person can change it before sending. It may contain an inline logo loaded from `/uploads/inline?file_key=…`. |

The send response, read from the web app's JS, holds `description`, `attachments`, `timeline`, `last_page`, `reply_buttons`, `mergeable`, `deletable` and `auto_collect`.

Puzzel warns about new events before sending only in the browser (`App.TicketEvents.checkForNewEvents`). The server does not check. PrizeBern reloads `/activity` itself before it opens a draft.

### Attachments on a reply

Captured on 2026-12-10 while a person sent a reply with a small PDF. The draft's body editor (`textarea` for `content_email[mime_part_attributes][body]`) declares both URLs:

| Step | Request | Notes |
|---|---|---|
| 1. Attach form | `GET /draft_emails/{id}/attach/new` (from `data-url-get`) | HTML dialog with form `#new_attachment`: `authenticity_token`, a hidden `attachment[payload]` and the file field `attachment[payload]` (`multiple`). |
| 2. Upload | `POST /draft_emails/{id}/attach` (from `data-url-post`) | `multipart/form-data` with `authenticity_token` and one file in `attachment[payload]`. The web app sends one request per file. The answer is HTML `<li class="draft-attachment … attach-{attachmentId}">` with the file name and a `/secure_attachments/{signed}/preview` link. |

The send request (`PUT /emails/{id}`) does not list the attachments. They belong to the draft. Puzzel's own size limit is unknown.

### Forward (not seen live yet)

PrizeBern builds this from what the reply does and from Puzzel's forward button, whose `data-url` is `/tickets/{ref}/draft_emails/new?channel_id=…&forward=true`. No forward has been captured, so three things are assumptions and are checked before anything is sent:

| Assumption | If it is wrong |
|---|---|
| The ticket page or its reply button leads to one forward draft. | Without exactly one URL nothing is opened. |
| The draft has no recipient of its own. | A recipient other than `FORWARD_TO` in To, CC or BCC stops it. The draft stays in Puzzel, nothing is sent. |
| The draft's body already holds the mail. | If it does not, PrizeBern adds sender, date, subject and text itself and says how many files stayed in Puzzel. |

It is sent like a reply (`PUT /emails/{id}` with `new_status=resolved`). PrizeBern then reads the ticket page again and, if the status is not `resolved`, sets it with the key attributes form.

### Not captured

Internal notes (`/tickets/{ref}/notes/new`), follow-ups, merge, child tickets.

## How PrizeBern acts in Puzzel

Staff can assign a ticket, change its status, send a reply and forward a ticket from the ticket view (`/r/puzzle/{id}`). The rules are in `puzzel-actions-logic.ts`, the queue and the attachments in `puzzel-actions.service.ts`.

**Forwarding** (`puzzel-forward.ts`, `isForForwarding`): a mail that is not about an invoice or a payment gets a warning instead of a reply. The list shows "Keine Rechnungsanfrage", and the ticket page proposes to forward the ticket to `FORWARD_TO` and to resolve the ticket.

- Forwarded: complaints, cancellations, changes of a booking, lost items, general questions, and travel agencies that only want a reservation confirmed.
- Stays with billing: everything about an invoice, a payment, a refund or tax, also when the mail asks for something else too. A mail nobody can make sense of is asked back. Advertising is not forwarded.
- A person clicks; nothing is forwarded automatically. The address is fixed on the server, and one mail is forwarded only once.
- The whole conversation goes along: first the newest mail from outside as Puzzel's draft holds it, then every other mail of the ticket, newest first. A mail that already stands there as a quote is not repeated. Files of the other mails stay in Puzzel; the text says how many each has.
- "Stattdessen selbst beantworten" opens the check page anyway. Any other open ticket a person can forward with the button "Weiterleiten" at the top of the ticket page and of the check page: a window says where it goes, how many mails go along and that the ticket is resolved, and asks to confirm.

**Sending one after the other.** "Antworten senden" above the list opens the check page of the first ticket whose reply is ready, with `?reihe=1`. Every reply is still sent by a person, with one click or Enter; the page then goes on to the next ticket while the mail goes out. A ticket somebody has dealt with meanwhile is passed over. What failed or is unclear stands above the list and in the row (`GET /puzzle/outbox`, `puzzel-outbox.ts`, the last 7 days).

**Account.** PrizeBern uses the one Puzzel account that the whole billing team shares. "Übernehmen" assigns the ticket to that account. A reply or a forward does the same first when nobody has the ticket; it shows as an "Übernehmen" of the person who sends. A ticket that somebody else has is not taken over by itself: unless Puzzel offers a reply anyway, the action stops and says who has it. After taking a ticket, PrizeBern reads its page again (at once, after 1.5 s and after 4 s) until the reply is offered, and looks for new emails once more. PrizeBern records which of its users asked for each action (`PuzzelAction.requestedByUserId`, also in the activity log), and the ticket view shows who took the ticket.

**Who may act.** Admin → Puzzel has a switch "Aktionen in Puzzel erlauben" (off by default) and a list of users who may act. Admins always may. Without the switch every action is refused.

**Queue.** Every action is a `PuzzelAction` row: `QUEUED` → `RUNNING` → `SUCCEEDED`, `FAILED` or `UNKNOWN`. Actions run one at a time through the same Puzzel session as the sync. Only one action per ticket can wait or run. Each click carries a dedupe key, so a double click or a repeated request returns the first action. Only one person can start an action on a ticket: the ticket's row is locked while the click is stored.

While it runs, `result.sending` says whether the send request has gone out: `false` when the action starts, `true` right before `PUT /emails/{id}`. After an API restart, a running reply or forward without `sending: false` becomes `UNKNOWN`, because the mail may be out. All other waiting or running actions become `FAILED`; nothing was sent. If the database is away, the queue tries again after some seconds, and the outcome of an action is saved with several tries.

**Checks before writing.**

- All actions: the ticket page is read again, and the action stops if the status changed since the person looked at it.
- Replies also stop when:
  - the timeline has emails newer than the ones the person saw;
  - the ticket cannot be assigned to the account, or somebody else has it (see Account);
  - the ticket does not offer exactly one reply channel (what its page offers instead stands in the log and in `result.offered`, without personal data);
  - Puzzel's recipients in the new draft differ from the ones the person confirmed, or there is a BCC;
  - an attached file is no longer available.

  When a reply stops after step 1, an unsent draft stays in Puzzel, and the error text says so.

**After writing.** Assign and status changes are confirmed by reading the ticket page again. After every reply, PrizeBern looks for the sent email on the timeline: at once, after 1.5 s and after 4 s. This also happens when Puzzel's answer was unclear (timeout, server error). If the mail is not there, the action is marked `UNKNOWN` ("Unklar") and must be checked in Puzzel. **It is never sent again automatically.**

**Signature.** Because everyone shares one account, PrizeBern adds the name of the PrizeBern user who sends the reply to `custom_signature`:

- The name becomes the first line of the team signature, in the signature's own formatting.
- If the signature starts with a closing line such as "Freundliche Grüsse", the name goes right below it.
- If a draft has no signature field, the name goes below the text.

AI reply drafts end with a greeting but no name or signature. Exactly where the name sits is still to be confirmed with the first live reply.

**Attachments.**

- Types: PDF, JPG or PNG, checked by the file content and not only the name.
- Limits: up to 10 MB each, 5 per reply, 20 MB together.
- Storage: files are uploaded to PrizeBern first and kept in `PuzzelAttachment` (`bytea`).
- Retention: the content is cleared once the reply is sent or unclear, and after 24 hours in any case (hourly cleanup). Uploads that were never used are deleted after 24 hours. After a failed reply, the files stay so the reply can be sent again.

## Code in `apps/api/src/puzzle`

| File | Role |
|---|---|
| `puzzel-login.ts` | Chromium login |
| `puzzel-session.service.ts` | stored session, re-login, login pause, one Puzzel call chain at a time |
| `puzzel-http-client.ts`, `puzzel-http-parse.ts`, `puzzel-html.ts` | reads (list, timeline, email text) and their parsing |
| `puzzel-sync.service.ts`, `puzzel-sync-logic.ts`, `puzzle.scheduler.ts` | sync every 5 minutes (`PUZZEL_SYNC_MINUTES`); analyses, searches and replies follow in a round of their own |
| `puzzel-ai.service.ts` | the two AI calls: analysis, and the reply after the reservation search |
| `puzzel-reply.service.ts`, `puzzel-reply.ts` | when a reply is written and what it may say ([PUZZEL-RESERVATION-SEARCH.md](PUZZEL-RESERVATION-SEARCH.md), section 8) |
| `puzzel-reservation-decision.service.ts`, `puzzel-reservation-decision.ts` | which reservation a person confirmed or turned down, and the hit rate of the search (same document, section 11) |
| `puzzel-draft.service.ts`, `puzzel-draft-logic.ts`, `puzzel-invoice-bridge.ts` | the prepared reply; fetching the invoices after the confirmation (same document, section 11) |
| `puzzel-ticket-finder.service.ts`, `puzzel-ticket-search.ts` | search in the stored tickets, list filters, related tickets (same document, section 10); reads nothing from Puzzel |
| `puzzel-http-writer.ts`, `puzzel-write-parse.ts` | writes and their forms, including the signature |
| `puzzel-actions.service.ts`, `puzzel-actions-logic.ts` | action queue, permissions, checks |
| `puzzel-attachments.ts` | file checks for reply attachments |

The tests are not part of `npm test`. Run them from `apps/api`:

```
node --require ts-node/register/transpile-only --test src/puzzle/*.test.ts
```

Not used yet: `.eml` downloads and attachments of incoming emails, older `/activity` pages, internal notes.

## Open questions

- A live assign on a ticket that belongs to someone else or to nobody (the key-form POST itself is proven by the status change). Every first reply to an unassigned ticket now depends on it.
- Whether opening a ticket marks it as read for the account.
- A real reply from Hamburg-City or Wroclaw, to confirm `channel_id` 6393 and 7332.
- How to request older pages from `/activity`.
- Puzzel's own size limit for attachments.
- Whether Radisson IT needs to approve automated access with the team account.
