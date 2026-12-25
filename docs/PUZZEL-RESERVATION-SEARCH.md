# Puzzel: finding the reservation (search plan)

When a guest writes to the billing team in Puzzel, PrizeBern's AI analysis
lists **every reservation the mail mentions as its own entry**, with everything
that helps to find it: number, names, dates, room, company and so on. For each
entry, PrizeBern builds a **search plan**: an ordered list of searches, best
first, with fallbacks. It follows the plan right after the analysis and stores
the result with the analysis. Only then is the reply written (section 8), so it
does not ask the guest for dates the hotel has already found.

The goal is that the reservation is found **in EMMA itself**, with what Puzzel
says. Today EMMA is asked for a reservation by its **number**, and for the
**guests** of a reservation (section 5a). Searches by date and name still run
against the reservations PrizeBern already keeps from EMMA
(`ReservationSnapshot`, section 5b) until a look into EMMA has shown how EMMA
filters its list (section 6). Nothing more is built to search inside PrizeBern.

On the ticket page a person sees the reservation with its data and confirms it
with **one click**. The click prepares the rest: the invoices from EMMA (once
it is connected) and the reply. The person checks and sends (section 11).

Code:

| What | Where |
| --- | --- |
| Fields the AI reads per reservation, ticket topics, stored result format | `apps/api/src/puzzle/puzzel-guest-request.ts` |
| AI prompt and schema (one entry per reservation, topics) | `apps/api/src/puzzle/puzzel-ai.service.ts` |
| Building and following the plan | `apps/api/src/puzzle/puzzel-search-plan.ts` |
| Name, date, room and number comparisons | `apps/api/src/puzzle/puzzel-reservation-match.ts` |
| EMMA as the source, with the stored reservations behind it (section 5a) | `apps/api/src/puzzle/puzzel-emma-reservations.ts`, `puzzel-emma-reader.service.ts` (the calls, only GET) |
| The look into EMMA (section 6) | `scripts/puzzel-emma-check.js` (tests, only GET), `scripts/puzzel-emma-look.js` (listens) |
| Source over the stored EMMA reservations | `apps/api/src/puzzle/puzzel-stored-reservations.ts` |
| Running it after each analysis; storing the result | `apps/api/src/puzzle/puzzel-reservation-search.service.ts` |
| Does the sender belong to the reservation (section 9) | `apps/api/src/puzzle/puzzel-sender-check.ts` |
| Writing the reply after the search (section 8) | `apps/api/src/puzzle/puzzel-reply.ts` (rules, prompt), `puzzel-reply.service.ts` |
| What people decided, hit rate (section 11) | `apps/api/src/puzzle/puzzel-reservation-decision.ts` (rules), `puzzel-reservation-decision.service.ts` (table `PuzzelTicketReservation`) |
| Fetching the invoices after the click (section 11) | `apps/api/src/puzzle/puzzel-invoice-bridge.ts`, `puzzel-draft.service.ts` |
| Ticket page | `apps/web/components/puzzle/TicketSidebar.tsx` (`ReservationCard`), `ReservationDecision.tsx`, `PreparedReply.tsx`, `TicketActions.tsx` (send dialog) |
| Made-up test mails that measure all of this (section 7) | `apps/api/test/puzzel-eval/` |

## 1. What the AI writes down per reservation

Each request (`details.requests[i].reservation`) has these fields. Any of them
can be empty.

| Field | Meaning |
| --- | --- |
| `guestName` | Guest of this reservation, as written |
| `otherGuestNames` | Other guests of the same reservation, separated by `; ` |
| `guestEmail` | The guest's email: the one named in the text, or the sender's when the guest writes themselves |
| `reservationNumber` | The hotel's reservation number (EMMA: 10 digits starting with `01`; guests often drop the zeros) |
| `bookingReference`, `bookingPlatform` | Booking number of Booking.com, Expedia, a travel agency or a company |
| `arrivalDate`, `departureDate` | Exact dates, `YYYY-MM-DD` |
| `periodFrom`, `periodTo` | Approximate period when there are no exact dates ("in March", "last week"), counted from the date of the mail |
| `datesText` | The dates as written |
| `nights` | Number of nights |
| `roomNumber`, `invoiceNumber`, `amount`, `companyName` | As written |

A mail about several reservations gives several requests. Details that belong
to all of them (the company, for example) are copied into each one. Two
numbers of the same reservation go into one entry.

The analysis also stores `details.topics`: what the ticket is about, most
important first, at most three. The topics are `invoice`, `payment`, `refund`,
`complaint`, `cancellation`, `booking`, `lost_and_found`, `tax`,
`information`, `advertising` and `other`. Per request, `action` also covers
cases that are not about an invoice: `complaint`, `cancellation`,
`booking_change`, `lost_item` and `general_question`. The category of the
ticket (database enum) is unchanged: a complaint without an invoice is
`SONSTIGES` with the topic `complaint`. Spam now covers only advertising,
newsletters, phishing and automatic or misaddressed mail. A real guest concern
is never spam.

## 2. The plan

`buildSearchPlan(reservation, { mailDay, action, senderAddress })` gives the
steps. `mailDay` is the day (Europe/Zurich) of the guest's **first** mail in
the ticket, `senderAddress` the sender of the newest one. The same input always
gives the same plan.

Steps in order (a step only appears when its details are there; identical
steps are left out):

| # | `kind` | Searches | Strength |
| --- | --- | --- | --- |
| 1 | `reservationNumber` | the reservation number | exact |
| 2 | `invoiceNumber` | the invoice number | exact |
| 3 | `bookingReference` | the platform or company booking number | strong |
| 4 | `bookingReferenceStay` | stays in the dates (or period, or 3 months before the mail), looking for that booking number on the reservation | strong |
| 5 | `guestArrival` / `guestDeparture` | the guest's name with the dates (each may be one day off) | strong |
| 6 | `otherGuestStay` | another guest's name with the dates | strong |
| 7 | `roomArrival` | the room with the dates | strong |
| 7a | `addressStay` | the guest's email address with the dates | strong |
| 8 | `companyArrival` | the company with the dates | weak |
| 9 | `guestPeriod` | the name in the approximate period | strong with first and last name, else weak |
| 10 | `guestMailWindow` | the name in stays from **92 days before** the first mail to the day after it | strong with first and last name, else weak |
| 10 | `guestAfterMail` | instead of 10 for `cancellation` and `booking_change`: the name in reservations from the day before the mail to **365 days after** it | strong with first and last name, else weak |
| 10a | `addressPeriod` | the guest's email address in the approximate period, else in the window of step 10 | strong when it is the sender's address, else weak |
| 11 | `otherGuestMailWindow` | another guest's name in the same window | weak |
| 12 | `companyMailWindow` | the company in the same window | weak |
| 13 | `similarStay` | a name **spelled similarly**, with the dates | weak |
| 14 | `guestEarlier` | the name **3 to 12 months** before the mail (not for cancellations and changes) | weak |
| 15 | `similarPeriod` | only without any date, and only for first and last name: a name spelled similarly in the approximate period, else in the window of step 10 | weak |

If the nights and one date are known, the other date is filled in from them.

Only the **guest's** address is searched. Someone who writes for a guest (an
assistant, a travel agency) may have stays of their own. Addresses of the hotel
and no-reply senders are never searched.

Each step is plain data:

```jsonc
{
  "kind": "guestMailWindow",
  "strength": "strong",            // exact | strong | weak
  "query": {                       // what to ask the hotel system for
    "by": "stay",                  // or { "by": "number", "numberKind": "reservationNumber", "value": "175000003" }
                                   // or { "by": "address", "address": "mia@example.com", "from": …, "to": … }
    "from": "2026-09-14",          // stays touching from..to:
    "to": "2026-12-16",            //   arrival <= to and departure >= from
    "lastName": "Beispiel",        // may be typed into a name search; the result is checked anyway
    "roomNumber": null
  },
  "match": {                       // what a listed reservation must match for this step
    "names": ["Mia Beispiel"],     // one of them on the reservation (compared loosely, see 3.)
                                   // "similar": true (steps 13 and 15): also when spelled differently
    "companyName": null,
    "roomNumber": null,
    "reference": null,             // a booking number on the reservation
    "arrivalDate": null,           // each may be one day off
    "departureDate": null
  },
  "text": "Name «Mia Beispiel» in Aufenthalten vom 14.09.2026 bis 16.12.2026 suchen (3 Monate vor der E-Mail)",
  // only in the stored result:
  "outcome": "found",              // found | several | conflict | none | unsupported | error | skipped
  "hits": 1
}
```

## 3. Following the plan (rules for any source, including a script)

1. Run the steps in order.
   - A `number` step asks for that number.
   - A `stay` step lists the stays that touch `from`..`to` and keeps those that match `match`.
   - An `address` step asks for the reservations with that email address whose stay touches `from`..`to`. An address on more than 5 reservations is an agency's; the step does not decide.
   - A window that was already read can answer a narrower one; it is not read twice.
2. Compare loosely, exactly as `puzzel-reservation-match.ts` does:
   - **Names**: lower case, no accents, `ü`/`ue`/`u` the same, titles ignored (`Herr`, `Mrs`, `Dr` …). Letters without a plain form are written as EMMA does: `ł` is `l`, `ø` is `oe` or `o`, `ı` is `i`, `đ` is `d`.
   - **One word or several** is the same: `O'Brien` and `OBRIEN`, `van den Berg` and `VANDENBERG`.
   - **Word order** does not matter. An initial matches a word with that first letter. Every word of the shorter name must be in the longer one.
   - **Similar names** (`similar: true`, `similarGuest`): the same sound (`Meyer`/`Maier`, `Schmidt`/`Schmitt`, `Stefan`/`Stephan`) or a typing mistake of one letter, two in words of eight letters or more. Another second first name is fine when first name and last name fit. Without dates, only the last name may have a typing mistake, because `Daniel` and `Daniela` are two people. Such a reservation is **only ever offered** to a person, never taken.
   - **Placeholders** such as `WEB GUEST` never match.
   - **Dates**: each date may be one day off. A single date may also lie inside the stay.
   - **Rooms**: `Zimmer 0512` is `512`.
   - **Companies**: the legal form (`AG`, `GmbH` …) does not count. Compared with every company on the reservation: client, company and group.
   - **Booking numbers**: compared without spaces, dashes and leading zeros.
3. A result **conflicts** when the names or dates from the mail speak against it. All names from the mail are compared (guest and other guests); only what both sides know is compared.
   - A conflicting result is never taken on its own.
   - It is kept as a candidate, and the search goes on.
   - Exception: when a weak company step brings more than 5 stays under other names, none of them is kept. They are colleagues, not this guest.
4. Several results: keep those that also match, in this order, as long as at least one is left: the booking number, the room, the company, the exact arrival, the exact departure, the number of nights.
   - Still several under the same name, or a name that is only similar: at most 6 of them are **opened** (`contactsOf`) to compare who is on them. The guest's address on a reservation rules out those with somebody else's address, and another guest from the mail rules out those with other guests. A reservation nothing is known about stays in.
   - A hit under another name is opened too: the guest from the mail may be travelling along.
   - A similar name, or a last name alone, is enough when the guest's address is on that reservation (not for step 14).
5. The **first step with fitting results decides**:
   - **Found**: exactly one result, the step is `exact` or `strong`, and no conflicting result was seen before.
   - **A person chooses** in every other case. Candidates are the results plus the conflicting ones.
   - Exception: a `weak` step with more than 5 results does not decide. The search goes on.
6. A step that cannot run is marked and skipped:
   - `unsupported`: the source cannot search that kind of number.
   - `error`: the call failed. The search goes on, and the note says how many steps failed.
7. Nothing fits: if a conflicting result was seen, a person chooses. Otherwise the reservation is not found.

The outcome per request is `found` (with `via` = the deciding step), `choose`
(with candidates), `not_found`, or `skipped` (no details at all).

## 4. Where it is stored and shown

`PuzzelTicketAnalysis.details.reservationSearch`:

```jsonc
{
  "searchedAt": "2026-12-21T12:15:00.000Z",
  "source": "emma_live",                 // EMMA answered; "emma_stored": only the stored reservations were searched
  "mailDay": "2026-12-15",
  "results": [
    {
      "requestIndex": 0,
      "status": "found",                 // found | choose | not_found | skipped
      "via": "guestArrival",
      "match": {
        "reservationId": "0100000001",
        "label": "BEISPIEL, MIA · 10.11.–12.11.2026 · Zimmer 410",
        // the data shown on the ticket page; null when PrizeBern has none (a number a person typed)
        "stay": { "guestName": "BEISPIEL, MIA", "arrivalDate": "2026-11-10", "departureDate": "2026-11-12", "roomNumber": "410", "companies": [], "references": [] }
      },
      "confirmed": false,                // true: a person said so, nothing was searched (section 11)
      "candidates": [],                  // for "choose", at most 8
      "sender": { "fits": true, "reason": "name" },   // only for "found", see section 9; null when not compared
      "note": "Gefunden über Name und Anreise.",
      "steps": [ /* the whole plan with outcome and hits, see 2. */ ]
    }
  ]
}
```

- It runs **after every analysis**, for tickets of the own hotel (the home team, Bern) only. Advertising (`SPAM`) is never searched. It is stored only if the analysis was not replaced in the meantime.
- The sync runs it **again for open tickets** with a reservation that was not found, because the EMMA sync adds reservations all day: every 6 hours per ticket, at most 5 tickets per run, longest waiting first (`retryOpenTickets`). This costs no AI call.
- A search never changes `PuzzelTicketAnalysis.updatedAt`. The sync compares that time with the last loaded mails to see whether a new analysis is due.
- `POST /puzzle/tickets/:id/reservation-search` runs it again (permission `PUZZEL_TICKETS_READ`; refused for other hotels). The ticket page calls it once by itself for analyses made before the search existed.
- **Which** reservation was found (number, label, candidates) is shown only to people with `RESERVATIONS_READ`. Others see the status and the steps, and whether the sender fits, but not why. The ticket list (`GET /puzzle/tickets`) only gets the topics, for everyone: no guest details and no search result.
- The prepared reply's invoice step uses the same plan with the same `mailDay`.
- It never writes to EMMA or Puzzel. The reply is still sent only by a person.

## 5. The sources (today)

### 5a. EMMA itself

`EmmaReservationSource` is made once per ticket. It asks EMMA first and has the
stored source behind it:

| Asked for | Where |
| --- | --- |
| Reservation number | EMMA: `GET Reservations(HotelId=…,ReservationId=…)` on `ZEYUI_RSRVS_SRV`. Also finds stays to come and long past, with today's data. When EMMA has none, the stored ones are asked. |
| Guests and their mail addresses (`contactsOf`) | EMMA: `GET Reservations(…)/Guests`, only `Name`, `FirstName`, `Surname`, `Mail`. |
| Stays by date | Only the stored reservations, until section 6 is done. |
| Invoice number, platform number, mail address | Not possible yet (`unsupported`). |

- `PuzzelEmmaReaderService` sends only `GET` requests and has one method per thing it reads. No draft is opened, so nothing is locked for colleagues.
- It uses the EMMA sign-in the app already has (Admin → EMMA) and is off when the EMMA integration is off, without a stored sign-in, and in the night audit (02:00 to 07:00).
- When the sign-in ran out, it is renewed once for all who wait, and at the earliest again after 10 minutes, so a wrong password does not lock the account.
- At most 30 reads per ticket (`MAX_EMMA_READS`).
- When EMMA does not answer, the stored reservations are searched and EMMA is not asked again for this ticket. The search never fails because of EMMA. Errors are logged without EMMA's own text, which may name a guest.
- Without a sign-in the real EMMA answers `302` to `/my.policy` (checked on 2026-12-25); that is how the reader notices a sign-in that ran out.
- Otherwise checked with made-up answers only. **Not yet tried signed in on the real EMMA**, above all what it answers for a number that does not exist (assumed: 404; anything else counts as "does not answer").

### 5b. The stored reservations

`StoredReservationSource` reads `ReservationSnapshot`:

- **Number**: only the reservation number. It tries the number as written, digits only, and padded to 10 digits.
- **Stays**: rows whose stay touches the window, 500 per page.
  - It reads only id, dates, room and the encrypted part (never `detailEnc` or `folioEnc`).
  - The encrypted part is decrypted in code.
  - It stops at 40,000 rows per window.
- Each window is read once per ticket.
- Names on a reservation: main guest and booker (`mainGuestName`, `mainClientName`). Companies: `mainClientName`, `companyName` and `groupName`. The client counts because the EMMA lists the sync reads have no company column, so `companyName` is practically always empty there. Booking numbers: `bookingFileId`, `groupId`.
- Lost or declined web bookings (`Status 04`, "WEB GUEST") are left out.

Limits:

- **Reservations that have not arrived yet** are not in it. The sync keeps arrivals of the day and in-house guests, and keeps them two years. By number they are found in EMMA (5a); by name and date not yet.
- **Invoice numbers** and **platform booking numbers** cannot be looked up directly (`unsupported`). A booking number is still found through step 4 when it is in `bookingFileId` or `groupId`. Whether EMMA keeps the OTA number there is **not checked yet**.
- Email addresses cannot be searched (`unsupported`).
- Other guests and email addresses of a reservation are known here only when someone opened its details in PrizeBern (`detailEnc`). While EMMA answers, they come from there (5a).

## 6. Connecting the rest of EMMA: dates, names, invoices

**The look comes first.** Three things cannot be known from the code: how EMMA
filters its list by date and name, how it opens an existing invoice as PDF, and
what the invoice status values mean. `scripts/puzzel-emma-look.js` finds out
without guessing: a person who is signed in to EMMA pastes it into the browser
console, searches and opens an invoice as usual, and copies the result. The
script only listens: it notes the form of EMMA's own requests, and the names of
the fields that came back. Its single request is EMMA's description of its
fields (`$metadata`, a `GET`). Names, numbers, dates, addresses and amounts are
covered up before anything is noted.

**In a session on the user's computer** (Claude desktop app, built-in browser)
it goes faster. The user prefers this way (2026-12-25). A cloud session cannot
do it: it has no browser window the user can see.

1. Open `https://emma.rhg.radissonhotels.com/sap/bc/ui2/flp` in the built-in browser. The user signs in; Claude never types or reads the password.
2. Run `scripts/puzzel-emma-check.js` in that tab. It is a promise with the result as text: at most about 45 `GET` requests, one after the other, no detail page, no PDF. It tells which way of searching by date, name, room, booking number, mail address and invoice number finds a known reservation again, what EMMA answers for an unknown number, and which invoice states exist.
3. Run `scripts/puzzel-emma-look.js`, then the **user** opens an existing invoice as PDF ("Display"). The notes show the address EMMA itself uses.
4. Write what was found into this section (only counts, yes/no, field names and codes), then build what is listed below.

Goal: `EmmaReservationSource` also asks EMMA's Search Reservation app by date and
name, so reservations PrizeBern does not keep (future stays, older stays) are
found without a number too. The plan and the rules above stay as they are. Only the source
changes.

**Rules for any work against live EMMA** (see also `docs/PUZZEL-API.md` and the EMMA notes):

- Read-only OData `GET` requests only. No `POST`, `MERGE` or `PUT`. Never open a reservation's check-in or detail page: EMMA locks it for colleagues while it is open.
- The first live test only after the user says yes, with the user signed in. Mask guest names in any output.
- Never put guest data into the repository. Fixtures are made up.

**What to build:**

1. Complete `EmmaReservationSource` (`puzzel-emma-reservations.ts`), with one new method per search in `PuzzelEmmaReaderService`:
   - `findByNumber('reservationNumber', value)` and `contactsOf(reservationId)`: **done** (section 5a).
   - `findByNumber('bookingReference' | 'invoiceNumber', …)`: only once a live check shows which EMMA field or service holds these numbers. Until then, `canFindByNumber` returns `false` for them, and the plan falls back to step 4.
   - `findByAddress(address, from, to)`: the reservations with this email address on a guest whose stay touches `from`..`to`. **To check live first**: whether a list can be filtered by the address (on the reservation or on the guest profile). If not, leave the method out; the address steps are then marked `unsupported`, and the address still helps through `contactsOf`.
   - `findByStay(from, to)`: the `Reservations` list with the Search Reservation app's filter, `HotelId eq 'CHBRNPR'` plus a date filter.
     - The app's filter uses `MainGuestName eq ''` and `RoomId eq ''` as "no filter" (`inHouseHarUiFilter`).
     - With `query.lastName`, try `MainGuestName` as a narrowing filter, and with `query.roomNumber`, `RoomId`.
     - **To check live first**: how the app filters by date (arrival, departure or stay), whether `ArrivalDate le … and DepartureDate ge …` works, and whether `MainGuestName` matches a part of the name or the whole of it.
     - Without a name filter, page through the window (`$top`/`$skip`).
   - Select only the columns a `ReservationCandidate` needs: `ReservationId`, `ArrivalDate`, `DepartureDate`, `RoomId`, `MainGuestName`, `MainClientName`, `CompanyName`, `GroupName`, `GroupId`, `BookingFileId`, `Status`. Leave out status `04`, as `candidateFromSnapshot` does.
2. Keep the stored source behind EMMA, as in section 5a.
3. Tests with a made-up EMMA answer, like `puzzel-emma-reservations.test.ts`. `test/puzzel-eval/emma.ts` is a stand-in for the finished source: with it, all test mails reach their goal.
4. Live test (after the user's OK): a few closed tickets the user chooses. Compare with what staff found by hand.

**The invoices** (`PuzzelInvoiceBridge.invoicesOf`, section 11), after the source:

- Built (`emma-invoice-fetch.ts`, `puzzel-emma-invoices.ts`), tried only against a made-up EMMA so far.
- The list is `GET Invoice?$filter=HotelId eq … and ReservationId eq …`, as EMMA's own page asks for it (seen in a recording of the page): number, folio, date, holder, status, amount.
- The PDF is `GET Invoice(InvoiceNumber='…',HotelId='…')/$value`. The address stands in the list's answer (`media_src`), but **has not been called live yet**.
- **To check live first**: that this address gives the PDF without changing anything, and which status values exist. Only `Billed`, `Paid` and `Closed` are fetched by themselves. Cancelled ones are left out; with any other word a person decides in the editor.
- Only read what exists. `CreateInvoice`, `RoundInvoice`, `showInvoicePopup` and the like **write** in EMMA: never without the user's explicit OK. A stay without an invoice is an error with a clear text ("noch keine Rechnung").

**What a person does today** (the same steps by hand), for each request:

1. In EMMA **Search Reservation**, search the reservation number.
2. If it is not found: the name and the arrival date (one day either way).
3. Then the name in the period the guest named.
4. Then the name in the 3 months before the guest's first mail (for cancellations: the months after it).
5. Then by company, or 3 to 12 months back.

If the name or the dates on what was found differ from the mail, check before using it.

The ticket page shows this list per reservation, with what each step found ("Suchweg").

## 7. Test mails

`apps/api/test/puzzel-eval/` holds 59 **made-up** mails about 61 reservations (`mails.ts`) and a made-up hotel with about 1,570 stays (`hotel.ts`). Each mail says what a careful person would read in it, which reservation it means, and whether its sender belongs to that reservation. Use them to see whether a change helps or hurts.

Every result is one of: `reached` (exactly the goal), `by_hand` (a person still has to pick), `missed`, or `wrong` (another reservation was taken). **`wrong` must never happen.**

- **The search alone** (free, offline, also a test). From `apps/api`:

  ```bash
  node --require ts-node/register/transpile-only --test src/puzzle/*.test.ts test/puzzel-eval/*.test.ts
  ```

  It runs twice: against the stored reservations, and against a stand-in for EMMA (`emma.ts`) that can search everything section 6 describes. With the stand-in, all 61 reach their goal. With the stored reservations 53 do; the other 8 are marked `later: 'EMMA'` and are not found today. The stand-in knows nothing about the real EMMA: it checks the plan, not the connection.
- **With the real AI** (costs one call per mail; only when the user agrees): `test/puzzel-eval/run-with-ai.ts`. It shows which topics and details the analysis read wrongly, then what the search made of it, and how many tokens it used. With `--replies` it also writes and prints the replies, which doubles the number of calls. Without mail names it takes all 59.

  It says how many calls it will make and then asks for the key of the module "Puzzel-Ticket-Analyse"; the key does not show while it is typed or pasted and is stored nowhere. Do not run it in a cloud session, because no key belongs there. On the server, a separate folder leaves the running app alone (no installation, no migration, no restart):

  ```bash
  cd /var/www/PrizeByRadissonBern && git fetch origin <branch> && git worktree add --detach /root/puzzel-ki-test FETCH_HEAD && ln -s /var/www/PrizeByRadissonBern/node_modules /root/puzzel-ki-test/node_modules
  ```

  ```bash
  cd /root/puzzel-ki-test/apps/api && node --require ts-node/register/transpile-only test/puzzel-eval/run-with-ai.ts --replies name-and-dates three-in-one-mail wrong-number-right-name charged-twice parking-question
  ```

  Afterwards remove the folder; this removes only the link to `node_modules`, not the packages:

  ```bash
  cd /var/www/PrizeByRadissonBern && git worktree remove --force /root/puzzel-ki-test
  ```

When a real mail was not understood, add a **made-up** one with the same difficulty. Never copy a guest's mail, name or number: the repository is public.

## 8. The reply comes after the search

Order for every new analysis: **analysis** (AI) → **search** (no AI) → **reply** (a second, smaller AI call).

The analysis writes no reply any more. For each request, `reservationState` says what the search means for the reply:

| State | When | Effect |
| --- | --- | --- |
| `known` | found; or exactly one suggestion; or the mail names enough (a number, or a name with a date) for a person to find it | the reply never asks for it |
| `ask` | not found, or several stays fit, and the mail names too little; the request needs the reservation (invoice, refund, cancellation) | the reply asks for the number, or the name with the dates |
| `optional` | not found, but the answer works without it (a complaint, a question) | nothing is asked |

- The AI is told only the state, **never which reservation was found or whose it is**. So nothing from EMMA can get into a mail to a stranger. The reply also never says that a reservation was found.
- `details.missingInfo` holds only what is missing for the change itself (an address, for example). What is missing to find the reservation is added when the ticket is read (`openQuestions`), so it disappears once a later search finds the reservation.
- `details.replyBasis` stores the states the reply was written for. `null` means that it is not written yet. Analyses from before this order have no `replyBasis`; they keep the reply they came with.
- The AI is asked only when a draft would be used: the ticket is open, the guest wrote last, and nobody has edited, sent or discarded the draft. Advertising gets no reply and no call.
- When a later search finds the reservation, a draft that still asks for details is **written once more**. A draft somebody has edited stays as it is; the ticket page then says that nothing is missing any more.
- If the reply fails, the analysis and the search stay. The sync writes missing replies later (at most 5 per run) and waits one hour before it tries a failed ticket again.

## 9. Does the sender belong to the reservation?

For every reservation that was found, `checkSender` compares the person who gets the reply (the sender of the newest mail from outside) with the reservation. An invoice holds an address and stay dates, so it must not go to someone who only knows a guest's name.

| `reason` | `fits` | Meaning |
| --- | --- | --- |
| `hotel` | yes | an address of the hotel (a colleague forwards the mail) |
| `email` | yes | the address is on the reservation |
| `colleague` | yes | same mail domain as the guest's address on the reservation (not for public providers such as Gmail) |
| `company` | yes | writes for the company on the reservation (signature or mail domain); booking channels do not count |
| `name` | yes | the guest's name, and the mail knows the dates, the room or a number |
| `name_only` | **no** | only the name is the same; the mail knows nothing about the stay |
| `other_email` | **no** | as `name_only`, and the reservation has another address |
| `last_name` | **no** | only the last name is the same |
| `stranger` | **no** | neither name nor company fits |

- It **only warns**. Assistants, accounting departments and family members write for guests every day, and an address can be forged. A person decides.
- The ticket page shows the reason. Before a reply **with attachments** goes to a sender who does not fit, the send dialog asks for a tick that the address was checked.
- Addresses and other guests are compared only when they are stored (`detailEnc`, filled when someone opened the reservation's details in PrizeBern). This reads the one reservation that was found, never many.
- Searches from before this check have no result (`sender` is missing). "Erneut suchen" adds it.

## 10. Finding tickets

**Search** (`GET /puzzle/tickets?q=`, `PuzzelTicketFinderService.search`). The page searches open, resolved and unclear tickets of the chosen hotel together.

- A ticket must have **every** word, each anywhere: number, subject, sender, assignee, the text and the senders of its emails, and what the analysis read in them (names, numbers, addresses).
- Typing "Müller" also finds "Mueller" and "Muller", and "Mueller" also finds "Müller"; "Muller" finds only itself. Numbers of seven digits and more are found without their leading zeros and when the email writes them with spaces.
- The number and the guest of the reservation that was **found** count only for people with `RESERVATIONS_READ`. Otherwise a search would tell them which reservation it is.
- `%` and `_` stand for themselves. Prisma's `contains` treats them as placeholders, so the finder escapes them.
- The emails of a resolved ticket are searched only if they are stored: it was open while PrizeBern synced it, or somebody opened it here. Otherwise the search knows its number, subject and sender.
- No index supports this; it reads the texts. With 5,000 made-up tickets and 15,000 emails a search took 0.6 to 1.5 seconds.

**Filters** (`apps/web/lib/puzzel-filters.ts`): category, urgency, reservation and topic work on the loaded rows. For the reservation the least finished one counts: `not_found` (also when the mail names nothing to search by), then `choose`, then `found`. The list gets this one word, never which reservation it is. The summary is sent only to people who may open tickets (`PUZZEL_TICKETS_READ`).

**Related tickets** (`GET /puzzle/tickets/:id/related`), strongest reason first:

| `reason` | Meaning |
| --- | --- |
| `reservation` | the search found the same reservation for both (only with `RESERVATIONS_READ`) |
| `number` | a reservation, booking or invoice number of this ticket stands in the other one |
| `sender` | same sender address, or the address of the guest; not for hotel addresses and no-reply senders |
| `guest` | the guest of this ticket is the guest or the sender of the other one: first and last name, same rules as the reservation search |

"Same guest name" can be two people. The card only points to the tickets; nothing is merged or taken over. Tickets of another hotel appear only for people with the hotel switch.

## 11. One click: the person confirms, the rest is prepared

Every ticket shows the reservation that was found with its data: guest, stay,
room, company, booking number, reservation number. The person compares it with
the mail and decides:

| On the page | Route | What it does |
| --- | --- | --- |
| "Das ist die richtige" / "Richtig, Rechnung holen", "Auswählen" for one of several, or a number typed in | `POST /puzzle/tickets/:id/reservation/confirm` `{ reservations: [{ requestIndex, reservationId }] }` | confirms it; with several reservations "Alle … bestätigen" confirms all that were found |
| "Falsche Reservierung" | `POST …/reservation/reject` `{ requestIndex, reservationId }` | never offered again for this ticket; the search goes on without it |
| "Zurücknehmen" | `DELETE …/reservation/:reservationId` | takes back either one |

Needed: `PUZZEL_TICKETS_READ`, `PUZZEL_TICKETS_WRITE` and `RESERVATIONS_READ`,
own hotel only. The switch for actions in Puzzel is not needed, because this
**changes nothing in Puzzel or EMMA**. All three are in the activity log.

After the click, in this order:

1. The decision is stored in `PuzzelTicketReservation`. It is kept apart from the analysis, because every new mail writes the analysis anew.
2. The search runs again. A confirmed reservation is taken **without searching**; it stays when the guest writes again. If the new analysis lists the requests in another order, `assignConfirmed` finds the right one: by the number in the mail, then the same request, then where name and dates fit.
3. If the reply still asks for details that are known now, it is written once more (section 8). A reply somebody has edited stays.
4. The invoices are fetched and attached (below).

The page never confirms by itself. If the sender is in doubt (section 9) or
several reservations fit, there is no one-click button for all; the person
decides each one in the card.

**Invoices** (`runInvoiceStep`). The bridge only reads: `invoicesOf(reservation, request)` gives the PDFs as they are in EMMA now.

- Only for **confirmed** reservations, so nobody gets an invoice because of a guess. If several requests need one, all must be confirmed.
- All invoices or none. If one cannot be fetched, the step shows why and can be tried again.
- If the guest wants something **changed**, section 12 decides: another recipient is written into the PDF, anything else has to be changed in EMMA first.
- If the decision is taken back or corrected, the fetched files are removed, also those changed in the invoice editor. Files a person attached from their computer stay.
- At most 5 files per reply, PDF only, 10 MB each.
- `EmmaInvoiceBridge` is the provider of `PUZZEL_INVOICE_BRIDGE` in `puzzle.module.ts`. It uses the EMMA login stored in PrizeBern. While EMMA is switched off or has no login, the click only confirms, and the PDF is attached by hand.

**Hit rate** (Admin → Puzzel, `GET /puzzle/search-quality`, last 90 days). Each decision also stores what the search had said at that moment. Counted once per request: found by itself and right, only suggested, not found (a number was typed in), wrong. No names, and nothing about who clicked how often.

## 12. Changing the invoice PDF

What the guest wants on the invoice is written into the PDF from EMMA
(`apps/api/src/invoice-pdf/`, `puzzel-invoice-changes.ts`). **EMMA itself is
never changed**: there the invoice keeps its old recipient, and the page says so.

| The guest wants | Where |
| --- | --- |
| another recipient: name, company, address, VAT number, a reference | in the PDF |
| another amount, date, payment, a split or an additional invoice | in EMMA first, by a person; then the invoice is fetched again |

**By itself**, after the reservation is confirmed, only when everything is clear:
the recipient on the invoice was found for sure (EMMA's holder name helps), and
the mail gives a complete new one. Otherwise nothing is attached and the note says
what is missing, e.g. "Die Adresse des neuen Empfängers fehlt". If any one invoice
is unclear, none is attached.

**By hand** in the invoice editor (`/r/puzzle/[ticketId]/rechnung`, link
"Rechnungs-Editor" in the prepared reply): choose an invoice of the confirmed
reservations or a PDF from the computer, check or type the recipient, look at the
result next to the original, attach it to the reply. For a second invoice of the
same stay the editor offers the recipient typed for the first one.

**EMMA's own form** (seen on a real invoice, 2026-12-25; form `ZEY_IL_SMTF_INVOICE_OT`).
The user's rule: only the company address top left may be changed, and it has to
look as if EMMA had printed it. So in this form everything else is locked.

- The address stands under "Fiscal information:", one piece per line: VAT number, company number, name, street, postcode alone, "City - Country". `emma-form.ts` finds it by how the form is built, not by its words.
- `emma-write.ts` writes the new lines into the page's own instructions with EMMA's fonts, size, letter widths and line distance; umlauts come from the second font EMMA keeps for them. Writing the same address again gives the same picture, pixel by pixel.
- With more or fewer lines, the two rows below (Party/Branch, Reservation/Voucher) move along, as they do in EMMA. Their text stays: the party number is still the one of the old customer. There is room for about five more lines.
- `emma-address.ts` puts the guest's address in EMMA's order ("3011 Bern, Schweiz" becomes "3011" and "Bern - Switzerland"). The country is taken from the address or the VAT number; if neither names it, it is left out and the note says "Das Land ist nicht genannt". Without a clear postcode and city a person decides.
- Letters EMMA's fonts do not have (Polish "ł", Czech "ř") are drawn between the others in Liberation Sans.
- A reference the guest wants (order number, cost centre) becomes the last line of the address; EMMA has no line of its own for it.
- Not known yet: whether EMMA leaves lines empty when a customer has no VAT or company number. If the invoice shows empty lines there, they are kept; otherwise the address closes up.

Rules of the PDF part (`changeRecipient`), for every PDF:

- Amounts, dates, the invoice number, the hotel's own details and labels are **locked**, on the server too. Whole rows with an amount are locked.
- The old text is taken out of the file, not covered up, and the finished file is read again to check that everything else is unchanged.
- It refuses what it cannot do safely, with a German reason: encrypted or signed files, electronic invoices (ZUGFeRD), scans without text, letters the font does not have (e.g. Chinese), more lines than there is room for.
- In a PDF that is not EMMA's form, the new lines are laid over it in Liberation Sans (`apps/api/assets/fonts`, open licence), which looks like Arial or Helvetica.

Routes, all under `/puzzle`: `GET tickets/:id/invoices`, `GET tickets/:id/invoices/:reservationId/:invoiceNumber/file`, `POST tickets/:id/invoice-editor/read`, `…/change`, `…/attach`, `GET attachments/:id/file`. They need `PUZZEL_TICKETS_READ` and `PUZZEL_TICKETS_WRITE` (looking at an attachment only the first), and `RESERVATIONS_READ` for anything from EMMA. An invoice is only given out when its reservation is confirmed for that ticket. Nothing is stored before "An die Antwort anhängen".

Tests: `test/invoice-pdf/`, `src/puzzle/puzzel-invoice-changes.test.ts`. All invoices in them are made up; `sample-emma-invoice.ts` is built like EMMA's form. Tried by hand on one real invoice, which is not in the repository. Fetching an invoice from the real EMMA has not been tried yet.
