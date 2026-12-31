# Puzzel: finding the reservation (search plan)

When a guest writes to the billing team in Puzzel, PrizeBern's AI analysis
lists **every reservation the mail mentions as its own entry**, with everything
that helps to find it: number, names, dates, room, company and so on. For each
entry, PrizeBern builds a **search plan**: an ordered list of searches, best
first, with fallbacks. It follows the plan right after the analysis and stores
the result with the analysis. Only then is the reply written (section 8), so it
does not ask the guest for dates the hotel has already found.

The goal is that the reservation is found **in EMMA itself**, with what Puzzel
says: by reservation, invoice and platform number, by the days, and by the
guest's name (section 5a). The reservations PrizeBern already keeps from EMMA
(`ReservationSnapshot`, section 5b) stand behind it, for what EMMA cannot list
and for when it does not answer. Nothing more is built to search inside
PrizeBern.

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
| Which hotel's EMMA a ticket gets (section 5c) | `apps/api/src/puzzle/puzzel-ticket-hotel.service.ts` |
| The sign-in of the other hotels (section 5c) | `apps/api/src/puzzle/puzzel-hotel-emma.ts` (rules), `puzzel-hotel-emma.service.ts`, `puzzel-hotel-emma.controller.ts` |
| Source over the stored EMMA reservations | `apps/api/src/puzzle/puzzel-stored-reservations.ts` |
| Running it after each analysis; storing the result | `apps/api/src/puzzle/puzzel-reservation-search.service.ts` |
| Does the sender belong to the reservation (section 9) | `apps/api/src/puzzle/puzzel-sender-check.ts` |
| Writing the reply after the search (section 8) | `apps/api/src/puzzle/puzzel-reply.ts` (rules, prompt), `puzzel-reply.service.ts` |
| What people decided, hit rate (section 11) | `apps/api/src/puzzle/puzzel-reservation-decision.ts` (rules), `puzzel-reservation-decision.service.ts` (table `PuzzelTicketReservation`) |
| Fetching the invoices after the click (section 11) | `apps/api/src/puzzle/puzzel-invoice-bridge.ts`, `puzzel-draft.service.ts` |
| Ticket page (`/r/puzzle/[ticketId]`) | `apps/web/components/puzzle/TicketSidebar.tsx` (`ReservationCard`), `ReservationDecision.tsx` |
| Check page, where the reply is sent (`/r/puzzle/[ticketId]/antwort`) | `apps/web/components/puzzle/ReplyReview.tsx`, `ReservationCheck.tsx`, `ReviewPreview.tsx`, `usePuzzelTicket.ts`; rules in `apps/web/lib/puzzel-review.ts` |
| Made-up test mails that measure all of this (section 7) | `apps/api/test/puzzel-eval/` |

## 1. What the AI writes down per reservation

Each request (`details.requests[i].reservation`) has these fields. Any of them
can be empty.

| Field | Meaning |
| --- | --- |
| `guestName` | Guest of this reservation, as written |
| `otherGuestNames` | Other guests of the same reservation, separated by `; ` |
| `guestEmail` | The guest's email: the one named in the text, or the sender's when the guest writes themselves |
| `reservationNumber` | The hotel's reservation number (EMMA: 10 digits starting with `01`; guests often drop the zeros). A booking code of letters and digits may land here too; the plan handles it like a `bookingReference` |
| `bookingReference`, `bookingPlatform` | Booking number of Booking.com, Expedia, a travel agency or a company |
| `arrivalDate`, `departureDate` | Exact dates, `YYYY-MM-DD` |
| `periodFrom`, `periodTo` | Approximate period when there are no exact dates ("in March", "last week"), counted from the date of the mail |
| `datesText` | The dates as written |
| `nights` | Number of nights |
| `roomNumber`, `invoiceNumber`, `amount`, `companyName` | As written |

A mail about several reservations gives several requests. Details that belong
to all of them (the company, for example) are copied into each one. Two
numbers of the same reservation go into one entry.

`requests[i].allStays` is true when the mail means **all** stays of one guest in
a period, or all rooms of one booking number, without listing them. That is one
request, and its dates go into `periodFrom` / `periodTo` (section 2).
`details.requestsLeftOut` says how many requests did not fit (more than 12).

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
| 7b | `addressName` | only when the mail has no name: first and last name from the address (`mia.beispiel@…`, both ways round), with the dates | weak |
| 8 | `companyArrival` | the company with the dates | weak |
| 9 | `guestPeriod` | the name in the approximate period | strong with first and last name, else weak |
| 10 | `guestMailWindow` | the name in stays from **92 days before** the first mail to the day after it | strong with first and last name, else weak |
| 10 | `guestAfterMail` | instead of 10 for `cancellation` and `booking_change`: the name in reservations from the day before the mail to **365 days after** it | strong with first and last name, else weak |
| 10a | `addressPeriod` | the guest's email address in the approximate period, else in the window of step 10 | strong when it is the sender's address, else weak |
| 10b | `addressName` | as 7b, in the window of step 10a | weak |
| 11 | `otherGuestMailWindow` | another guest's name in the same window | weak |
| 12 | `companyMailWindow` | the company in the same window | weak |
| 13 | `similarStay` | a name **spelled similarly**, with the dates | weak |
| 14 | `guestEarlier` | the name **3 to 12 months** before the mail (not for cancellations and changes) | weak |
| 15 | `similarPeriod` | only without any date, and only for first and last name: a name spelled similarly in the approximate period, else in the window of step 10 | weak |
| 16 | `reservationNumber` | a `bookingReference` that looks like the hotel's own number, in case the guest called it that | weak |

If the nights and one date are known, the other date is filled in from them.

**All stays of a guest** (`allStays`, e.g. "all my invoices from October and November"):

- `guestPeriod` comes first, unless a booking number is named. It covers exactly the named period, without the extra day. A stay counts when any part of it lies inside.
- Open at the end: up to the mail. Open at the start: one year back. No period at all: the year before the mail (for cancellations the year after it).
- If several fit, **all** are offered, by arrival. None is dropped because of the room, the company or an address (rule 4 of section 3 does not apply), and a person ticks the right ones.
- The note says how many were found and in which period, and also when EMMA does not show every reservation with that name.
- Each offered stay has its own `sender` check (section 9), so that one of a namesake stands out.
- A company that asks for all invoices without naming guests is not covered: a person does that by hand.

A stay found by `addressName` is taken only when the address the mail came from
is on the reservation. Otherwise (another address, a platform's stand-in
address, none, or an address that only stands in the text) a person decides.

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
   - A source that cannot list a window (EMMA) is asked for the days or the name of the step instead (`findForStep`). What it finds comes on top of the window and is compared the same way.
   - When it shows only some of the stays with a name (`complete: false`), a single hit is offered to a person and not taken, unless the guest's address is on it.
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
  "source": "emma_live",                 // EMMA answered; "emma_stored": only the stored reservations were searched; "emma_hotel": the EMMA of another hotel (5c)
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
      "more": [],                        // further confirmed stays of this request, by arrival (section 11)
      "notThis": ["0123456789"],         // only when a person said "Falsche Reservierung" here; another request can still have it (section 11)
      "candidates": [],                  // for "choose", at most 15; each with its own "sender" when all stays are meant
      "sender": { "fits": true, "reason": "name" },   // only for "found", see section 9; null when not compared
      "note": "Gefunden über Name und Anreise.",
      "steps": [ /* the whole plan with outcome and hits, see 2. */ ]
    }
  ]
}
```

- It runs **after every analysis**, for tickets of the home team (Bern) and of hotels with their own EMMA sign-in (section 5c). Advertising (`SPAM`) is never searched. It is stored only if the analysis was not replaced in the meantime.
- The sync runs it **again for open tickets** with a reservation that was not found, because the EMMA sync adds reservations all day: every 6 hours per ticket, at most 25 tickets per run and hotel, longest waiting first, the first one alone and then 3 at a time (`retryOpenTickets`). This costs no AI call.
- When EMMA did not answer and the reply waits for it (section 8), the search runs again after **10 minutes** (`EMMA_RETRY_AFTER_MS`), before the others, and whenever somebody opens the ticket.
- A search never changes `PuzzelTicketAnalysis.updatedAt`. The sync compares that time with the last loaded mails to see whether a new analysis is due.
- `POST /puzzle/tickets/:id/reservation-search` runs it again (permission `PUZZEL_TICKETS_READ`; refused for hotels without an EMMA sign-in). The ticket page calls it once by itself for analyses made before the search existed.
- **Which** reservation was found (number, label, candidates) is shown only to people with `RESERVATIONS_READ`. Others see the status and the steps, and whether the sender fits, but not why. The ticket list (`GET /puzzle/tickets`) only gets the topics, for everyone: no guest details and no search result.
- The prepared reply's invoice step uses the same plan with the same `mailDay`.
- It never writes to EMMA or Puzzel. The reply is still sent only by a person.

## 5. The sources (today)

### 5a. EMMA itself

`EmmaReservationSource` is made once per ticket. It asks EMMA first and has the
stored source behind it:

| Asked for | In EMMA (`ZEYUI_RSRVS_SRV`, only `GET`) |
| --- | --- |
| Reservation number | `Reservations(HotelId=…,ReservationId=…)`. When EMMA has none, the stored ones are asked. |
| Invoice number | `Invoice(InvoiceNumber=…,HotelId=…)` names the reservation, which is then read. |
| Booking number of a platform, or booking code (letters and digits, 1X23Y4ZQ) | `Reservations?search=…` with the headers `tms-fioriapp: Reservations` and `tms-filtertab: Overview`, as EMMA's page "Search Reservations" sends them. **Without them EMMA finds no codes, and gives no error** (section 6). Every hit is opened, and its `Voucher` or `ExternalReference` must be this number. It does not matter who writes. |
| Name or room with dates | All arrivals of the arrival day, the day before and the day after (`ArrivalDate eq …`, one request per day). Only a departure date: the same with `DepartureDate`. |
| Name without dates | `MainGuestName eq 'Last, First*'` and `MainGuestName eq 'First Last'` (`nameQueries`), over all years. |
| Guests and their addresses (`contactsOf`) | `Reservations(…)/Guests`, only `Name`, `FirstName`, `Surname`, `Mail`. |
| Names spelled differently, companies without dates | Only the stored reservations: EMMA has no search for that. |
| Mail address | EMMA cannot search for it (`unsupported`, section 6). The name in the address is searched instead (`addressName`), and the reservation is opened to see whether the address is on it. |

- Also finds stays to come and long past, with today's data.
- **EMMA never says when it ignores a filter.** So everything it lists is compared again in code, and nothing is taken because EMMA listed it.
- `PuzzelEmmaReaderService` has one method per thing it reads and no way to ask for another address. No draft is opened, so nothing is locked for colleagues.
- It uses the EMMA sign-in the app already has (Admin → EMMA) and is off when the EMMA integration is off, without a stored sign-in, and in the night audit (02:00 to 07:00).
- When the sign-in ran out, it is renewed once for all who wait, and at the earliest again after 10 minutes, so a wrong password does not lock the account. Without a sign-in EMMA answers `302` to `/my.policy`.
- At most 60 reads per ticket, more for a mail with more than four reservations (20 + 10 for each, `maxEmmaReads`), one after the other, about half a second to a second each. A request that was cut off by this limit without a hit is stored as `skipped` with a note, never as `not_found`: EMMA has not said so, and a person looks. Most test mails need about 4, the longest 12. A day or a name is asked for once per ticket. Six codes need two reads each, and the guests of each.
- When EMMA does not answer, the stored reservations are searched and EMMA is not asked again for this ticket. The search never fails because of EMMA. A step only EMMA can do is then marked `error`, not "nothing found". Errors are logged without EMMA's own text, which may name a guest.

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

- **Reservations that have not arrived yet** are not in it. The sync keeps arrivals of the day and in-house guests, and keeps them two years. EMMA has them (5a).
- **Invoice numbers** and **platform booking numbers** are not in it (`unsupported` while EMMA cannot be asked). A company's or group's booking number is found through step 4 when it is in `bookingFileId` or `groupId`.
- Email addresses cannot be searched (`unsupported`), only the name in them (`addressName`).
- Other guests and email addresses of a reservation are known here only when someone opened its details in PrizeBern (`detailEnc`). While EMMA answers, they come from there (5a).

### 5c. The EMMA of another hotel (Hamburg)

Each hotel's tickets are searched in **its own EMMA**, and its invoices come from
there. `PuzzelTicketHotelService` is the only place that decides which one:

| The ticket's Puzzel team | EMMA |
| --- | --- |
| The home team (Bern) | The sign-in of the whole app (Admin → EMMA), with the stored reservations behind it |
| Another team with a sign-in (Admin → Puzzel → "EMMA anderer Hotels") | Its own, and nothing behind it |
| Another team without one, or no team | None: not searched, the page says so |

- **The sign-in.** E-mail, password and 2FA are the same person's as for Bern and are only read from Admin → EMMA. Hotel ID, SAP user, operator code and their passwords are entered per hotel. Bern's hotel ID and SAP user are refused there.
- **Only for Puzzel.** It is stored in Puzzel's own table `PuzzelSession` (rows `emma-login:<team>` and `emma:<team>`, both encrypted), never in `HotelSettings`. `PuzzleModule` exports nothing, and `puzzel-hotel-emma.test.ts` fails when code outside `src/puzzle` uses it. It is part of `npm test` for that reason.
- **Only its own hotel.** An `EmmaReader` refuses questions about another hotel ID and leaves out rows of one.
- **2FA.** Two SAP users never use the same code: the second waits for the next one, at most 30 seconds (`nextOtp` in `emma-http-auth.ts`). A sign-in here that starts over takes a new code too, and stops after two refused ones. Bern alone never waits.
- **Signed in counts only when EMMA shows the hotel.** For a hotel ID it does not know, and in a session that has not got all the way in, EMMA answers with empty lists and no error (seen on 2026-12-31: "Hotel DEHAMPRF, Anreisen heute: 0"). Every reservation would count as "not found" and the guest would be asked again. So `EmmaReader.look` wants to see at least one reservation of the hotel that arrives or departs yesterday, today or tomorrow. If there is none: the hotel is chosen again in the same session, then the whole sign-in starts over, up to 5 times within 6 minutes and with a new 2FA code each time. After that the server pauses for 10 minutes and tries again by itself while a ticket waits. A stored session is looked at again every 10 minutes when it is used.
- **A wrong hotel ID.** When nothing is shown, the ID in the SAP user (`chbrnprf2` belongs to `CHBRNPR`) and the hotel that EMMA lists by itself are looked at too. If one of them is shown, the test stores it; a sign-in that runs by itself only stops and says so. Never an ID of Bern or of another team.
- **Refused sign-ins.** After a failure there is a pause of 10 minutes, then of an hour. After 3 refusals the server stops until an admin saves the data or runs the test. Network errors, and being let in without seeing the hotel, do not count as refused. A clear refusal is never repeated at once; one without a reason is, but not beyond the 3.
- **No answer.** The stored reservations are Bern's, so they are never used for another hotel. While its EMMA does not answer, nothing is stored as "not found"; the sync tries again after an hour.
- **Not possible for another hotel**, because only the stored reservations can do it: names spelled differently and companies without dates, and a longer period without a name (`unsupported`).
- **A ticket that moves to another team**, or a new hotel ID: what was found, confirmed and prepared from the first hotel is removed (`forgetReservations`).
- **Test** (`POST /puzzle/hotel-emma/:teamId/test`, admins only): signs in, counts today's arrivals (without cancelled and declined ones) and looks whether Bern is still signed in. It goes on in the background; the page asks `GET /puzzle/hotel-emma` until there is a result.
- Switching EMMA off under Admin → EMMA switches off all hotels.
- **Open:** the sign-in and the invoice form of the real Hamburg EMMA were not seen yet.

## 6. How the real EMMA answers

Looked up on 2026-12-26 in the user's own EMMA window (`scripts/puzzel-emma-check.js`
and a few more requests, only `GET`, no guest data kept). The made-up EMMA in
`test/puzzel-eval/emma.ts` answers the same way.

| Asked | Answer |
| --- | --- |
| Unknown reservation number | `200` with an empty `ReservationId`, not `404` |
| `ArrivalDate eq` or `DepartureDate eq` one day | All of that day, also a year ago or three months ahead. 10 to 222 rows, 0.5 to 1.5 s. `$top`/`$skip` work. |
| A **range** of days (`ge`, `le`, `or`, with or without brackets) | **Wrong without an error**: only the first day, or nothing |
| `MainGuestName eq 'Last, First*'`, `eq 'First Last'` | Each found 12 of 12 guests without a date, the first form with 1 or 2 rows |
| `MainGuestName eq 'Last*'` with a common last name | About 50 guests at most, the oldest stays first. The one looked for was missing. `$skip` and `$orderby` do not bring more. |
| A name EMMA does not know | **Any reservations**, as many as `$top` allows |
| `Müller*`, `Mueller*`, `Muller*` | Different rows each, so all spellings are asked |
| `'Müller, First*'` for a guest EMMA has with an umlaut | Found as `Müller` and as `Mueller` (2 of 2 guests, 1 row each), not as `Muller`: that brought 100 other reservations |
| A last name of several words (tried with one guest) | `'LastWord, First*'` and `'First LastWord'` with only its last word both found it, with 2 rows |
| `search=` with a Booking.com number (`Voucher`) | Exactly the one reservation (tried with one number) |
| `search=` with an Expedia number (`Voucher`, ten digits) | Exactly the one reservation (tried with two numbers) |
| `search=` with a number EMMA does not have | Nothing (`200`, no rows) |
| `search=` with a mail address that is on a reservation | **Nothing**, neither with the guest's own address nor with a platform's (one each) |
| Where the 8-character booking codes stand (one reservation each) | Booked with the hotel directly: in `Voucher` and `ExternalReference`. Booking.com and Expedia: only as the second part of `ExternalReference`, after the platform's number. `CRSConfNum`, `CRSResId` and `BookingFileId` were empty. |
| `search=` with such a code, **without** the header `tms-fioriapp` | **Nothing**, without an error (8 codes of reservations EMMA has, one of them also with a date range or `*`) |
| `search=` with such a code, **with** `tms-fioriapp: Reservations` and `tms-filtertab: Overview` | Exactly the one reservation, 8 of 8: direct bookings and a Booking.com one (the second part of `ExternalReference`), stays 55 days ago, no dates needed, 1.4 s. A Booking.com number is found the same way. Seen from how EMMA's own page asks. |
| Filter on `Status`, `Voucher`, `ExternalReference`, `BookingFileId`, `GroupId`, `MainClientName`, `Email` | **Ignored** |
| `RoomId eq` | Works with a day, incomplete without |
| `Voucher`, `ExternalReference`, `Email` | Empty in lists, filled in the single reservation |
| `$inlinecount` | Always 0 |
| `Reservations(…)/Guests` | Works; 4 of 5 had a mail address |
| `Invoice(InvoiceNumber=…,HotelId=…)` | Names the reservation; unknown number: `404`. A filter on `InvoiceNumber` finds nothing. |
| `Invoice(…)/$value` | The PDF (`application/pdf`, 2 s); no field of the invoice changed |
| Status of invoices | `Billed` and `Paid` seen |

Of the 222 reservations arriving on one day, 91 were lost or declined web bookings
(`Status 04`); they are left out.

**Still open** (each needs the user's OK, as every look into live EMMA):

- The app's own code against the real EMMA. So far only the same requests were made from the browser.
- What `search=` with these headers answers to a code EMMA does not have. Expected: no rows, as without them. More than 10 rows count as no answer, and the reply would keep waiting for EMMA.
- Whether a code written in small letters is found. The app always asks in capitals.
- Names with other accents ("Lévy", "Søren", "Paweł") and several first names, and `'Last First'` without a comma, all without dates. With dates it does not matter: the whole day is read and compared here.
- A guest EMMA has with an umlaut, who writes without one ("Muller"), is found without dates only in the stored reservations.
- A run on a few closed tickets the user chooses, compared with what staff found by hand.

**Rules for any work against live EMMA** (see also `docs/PUZZEL-API.md` and the EMMA notes):

- The user signs in, in the built-in browser of the Claude desktop app; Claude never types or reads the password. Say before how many requests it will be, and keep to it.
- Read-only OData `GET` requests only. No `POST`, `MERGE` or `PUT`. Never open a reservation's check-in or detail page: EMMA locks it for colleagues while it is open.
- Mask guest names in any output. Never put guest data into the repository. Fixtures are made up.

**The invoices** (`PuzzelInvoiceBridge.invoicesOf`, section 11), after the source:

- Built (`emma-invoice-fetch.ts`, `puzzel-emma-invoices.ts`). The addresses were checked in the real EMMA from the browser; the code itself has run only against a made-up one so far.
- The list is `GET Invoice?$filter=HotelId eq … and ReservationId eq …`, as EMMA's own page asks for it (seen in a recording of the page): number, folio, date, holder, status, amount.
- The PDF is `GET Invoice(InvoiceNumber='…',HotelId='…')/$value`, the address in the list's answer (`media_src`). Called live once on 2026-12-26: it gives the PDF and changes nothing.
- Only `Billed`, `Paid` and `Closed` are fetched by themselves. Cancelled ones are left out; with any other word a person decides in the editor.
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

`apps/api/test/puzzel-eval/` holds 69 **made-up** mails with 74 requests (`mails.ts`) and a made-up hotel with about 1,570 stays (`hotel.ts`). Each mail says what a careful person would read in it, which reservation it means, and whether its sender belongs to that reservation. Use them to see whether a change helps or hurts.

Every result is one of: `reached` (exactly the goal), `by_hand` (a person still has to pick), `missed`, or `wrong` (another reservation was taken). **`wrong` must never happen.**

- **The search alone** (free, offline, also a test). From `apps/api`:

  ```bash
  node --require ts-node/register/transpile-only --test src/puzzle/*.test.ts test/puzzel-eval/*.test.ts
  ```

  It runs three times (`emma.ts`):
  - With the real `EmmaReservationSource` and a made-up EMMA that answers as section 6 describes, limits included: 73 of 74 reach their goal. This is what runs in the app. The last one has the address of a reservation but names another guest.
  - With the stored reservations alone, as when EMMA does not answer: 64. The other 10 are marked `later: 'EMMA'`.
  - With a hotel system that can be asked for everything: all 74. This checks the plan.
- **With the real AI** (costs one call per mail; only when the user agrees): `test/puzzel-eval/run-with-ai.ts`. It shows which topics, actions and details the analysis read wrongly, then what the search in the made-up EMMA made of it, and how many tokens it used. With `--replies` it also writes and prints the replies, which doubles the number of calls. Without mail names it takes all 69.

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

**No reply before EMMA has answered** (the user's rule, 2026-12-26). When only the stored reservations could be searched and a reservation the reply needs is not clear, the reply waits (`awaitsEmma`, `waitsForEmma` of the ticket page). The page then says that EMMA has not answered, not that nothing was found. The search tries again (section 4), and the reply is written after it. A person can have it written at once with "Neu schreiben". Where no EMMA is entered for the hotel, nothing waits.

A new analysis is made **when the guest writes**, not for what the hotel sends (`messagesHash`): an answer of the hotel does not change what the guest wants. The next analysis reads it along with the guest's next mail. When the hotel has answered in Puzzel, the open draft is closed without the AI (`closeAnswered`).

A mail the mailbox sends by itself, to say that the guest's has arrived, is not an answer: the reply is still prepared and an open draft stays. It is known by its time only: at most one minute after the guest's mail (`latestMail`), and as Puzzel shows whole minutes, that is the same minute or the next one. An answer somebody really sends that fast is taken for automatic as well; the draft then stays open until someone discards it, the guest writes again or the ticket is closed.

The analysis writes no reply any more. For each request, `reservationState` says what the search means for the reply:

| State | When | Effect |
| --- | --- | --- |
| `known` | found; or exactly one suggestion; or, before a search, the mail names enough (a number, or a name with a date) | the reply never asks for it |
| `ask` | searched and **not found**, whatever number the mail names; or several stays fit and the mail names too little; the request needs the reservation (invoice, refund, cancellation) | the reply says that it was not found with these details, asks for more, and never says that an invoice is attached |
| `optional` | not found, but the answer works without it (a complaint, a question) | nothing is asked |

- The AI is told only the state, **never which reservation was found or whose it is**. So nothing from EMMA can get into a mail to a stranger. The reply also never says that a reservation was found.
- If some reservations of a mail are found and others are not, the reply asks first. The invoices go out together once the guest has answered.
- **There is no combined invoice**, only one per reservation (the user's rule, 2026-12-26). A guest who wants one for all (`combined`) is told so, and gets one per reservation.
- **A question the invoice answers brings the invoice** (the user's wish, 2026-12-31), for example "Which card did you charge?". What stands on an invoice is one list for both prompts (`ON_THE_INVOICE`): the last four digits of the charged card are from the user, the rest was seen on real invoices. The analysis reads such a question as `resend_only` with `question`; the reply says where the answer stands, never what it is, because the AI does not see the invoice. A mistake, a dispute, a refund or a question before the arrival is no such question. When a platform sends the invoice of the stay (section 11), ours answers the question only for what was paid at the hotel: for the rest the reply says that the hotel checks it, and the ticket stays `PENDING`. Somebody who complains and wants the invoice of the same stay gets two entries, so that the invoice is not forgotten.
- What the guest wants changed and only EMMA can change (an amount, a date) is not promised: the reply says that the hotel checks it and gets back.
- `details.missingInfo` holds only what is missing for the change itself (an address, for example). What is missing to find the reservation is added when the ticket is read (`openQuestions`), so it disappears once a later search finds the reservation.
- `details.replyBasis` stores the states the reply was written for. `null` means that it is not written yet. Analyses from before this order have no `replyBasis`; they keep the reply they came with.
- The AI is asked only when a draft would be used: the ticket is open, the guest wrote last, and nobody has edited, sent or discarded the draft. Advertising gets no reply and no call.
- When a later search finds the reservation, a draft that still asks for details is **written once more**. A draft somebody has edited stays as it is; the ticket page then says that nothing is missing any more.
- When a platform like Expedia sends an invoice of the stay (section 11), the reply has to say so. So before a reply is written, the invoices of the **confirmed** reservations are read in EMMA, and what a platform sends is kept in `details.platformInvoices`. In the same way `details.invoiceGaps` keeps the stays EMMA has **no invoice for yet** and what is **missing to write a new recipient** (the address of the company, say): the reply then says so, or asks for it. The AI is told the name of the platform and these gaps, nothing else from EMMA. If the draft was written before the confirmation, it is **written once more**; a changed text stays, and the page asks the person to check it. If EMMA does not answer, the reply stays as it is and "Erneut versuchen" looks again.
- An invoice goes only to the sender. When the mail names another address for it (`sendTo`, `billing_email`), the reply says that the invoice is attached and asks to forward it if needed, never that it went there too. The sender's own address among the billing data is no other address.
- If the reply fails, the analysis and the search stay. The sync writes missing replies later: at most 25 per run, one alone and then 4 at a time, until 3 in a row fail. A failed ticket waits one hour, but only 5 minutes when the AI was not reached or too slow (each call has 2 minutes). An empty text counts as a failure, unless the mail expects no answer.
- **A person who asks for a reply («Neu erstellen») gets one**, also when the hotel wrote last, the ticket is closed, or the mail is advertising. When the AI writes none all the same, or a newer analysis was stored meanwhile, the page shows that as an error, never the old reply as the new one. Such a reply also follows the reservation that is confirmed afterwards. A mail that wants invoices is told to the AI as one to be answered (`Antwort nötig: ja`): a service that collects invoices for several companies writes what looks like a serial mail.
- A ticket without a prepared reply says why on the check page (`noDraftReason`).
- **The status can be changed on the check page** without sending (`StatusControl`). A ticket set to resolved there is done: Enter then leads to the next one and does not send (`statusByHand`). A status that is chosen but not applied blocks "Senden", Enter in that box applies it, and after every change the 1.5 seconds before sending start again. Put aside there, whatever became of the change, Enter does not send any more on this visit, only a click.
- The sync puts replies of closed tickets aside (`supersedeInactive`), except for a day when closing it here was the last change of its status (it may be set back), or when somebody asked for the reply although it was closed. In the list a closed ticket never counts as waiting.
- When the guest writes again after our reply was sent, the draft shows as `superseded` and no longer as `sent`, until the new reply is there.
- `suggestedStatus` of the draft is what the page proposes as the status after sending: `RESOLVED` when the reply finishes the matter (the invoice is attached, or a platform sends it, and nothing is left for the hotel to do), otherwise `PENDING`, also when the invoice of a stay added later is still missing.

## 9. Does the sender belong to the reservation?

For every reservation that was found, `checkSender` compares the person who gets the reply (the sender of the newest mail from outside) with the reservation. An invoice holds an address and stay dates, so a person looks once more where the name is similar and the reservation may be somebody else's.

| `reason` | `fits` | Meaning |
| --- | --- | --- |
| `hotel` | yes | an address of the hotel (a colleague forwards the mail) |
| `email` | yes | the address is on the reservation |
| `colleague` | yes | same mail domain as the guest's address on the reservation (not for public providers such as Gmail) |
| `company` | yes | writes for the company on the reservation (signature or mail domain); booking channels do not count |
| `name` | yes | the guest's name, and the mail knows the dates, the room or a number |
| `code` | yes | none of the above, but the sender **wrote the booking code** of this reservation (the user's decision, 2026-12-26: somebody who books for others has the confirmations) |
| `name_only` | **no** | only the name is the same; the mail names no number and no exact day of the stay |
| `other_email` | **no** | as `name_only`, and the reservation has another address |
| `last_name` | **no** | only the last name is the same |
| `stranger` | yes | neither name nor company fits. Nothing is said about it and nothing waits for it (the hotel's decision, 2026-12-31): accounting departments and assistants write like that every day |

- It **only warns**. Family members write for guests, and an address can be forged. A person decides.
- What `stranger` leaves open: whoever names a guest (first and last name, also without dates) or a booking number gets the invoice prepared. The check page shows whose reservation it is and where the mail goes; the person who sends is the only check. Among several offered stays (section 2) such a stay is not ticked from the start. Found by a **first name** and a day only ("Laura, 4 December"), such a reservation is offered and not taken (`offerFirstName`): it fits any Laura of these days. Searches stored before that day say `fits: false`; they are read as `true` (`coerceSenderCheck`).
- For `code`, only a code of eight letters and digits mixed counts (`isConfirmationCode`), as nobody guesses one. Booking numbers of digits, and letters followed by a number ("PO123456"), do not. It must stand in a mail from the address that gets the reply, in the part they wrote: a code in the hotel's answer, or only quoted below, or from another sender in the ticket is no proof. Each code counts for its own reservation only. With it the reply is prepared with the invoices like any other; a person still sends it. What stays open: a confirmation that was passed on can be used by whoever got it.
- The ticket page shows the reason. Before a reply **with attachments** goes to a sender who does not fit, the check page asks for a tick that the address was checked.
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
| "Das ist die richtige" / "Richtig, Rechnung holen", "Auswählen" for one of several, or a number typed in | `POST /puzzle/tickets/:id/reservation/confirm` `{ reservations: [{ requestIndex, reservationId }] }` | confirms it; with several reservations "Alle … bestätigen" confirms all that were found. One request may have several reservations: the same `requestIndex` then comes several times, at most 15 in one call |
| "Falsche Reservierung" | `POST …/reservation/reject` `{ requestIndex, reservationId }` | not offered again for this request (`notThis` in the stored result, as long as the analysis is the same); the search goes on without it. For the rest of the ticket it is left out too, except where another request has it or is offered it |
| "Zurücknehmen" | `DELETE …/reservation/:reservationId` | takes back either one. One of several stays of a request is taken back with `confirm` and the remaining ones, so another request keeps it |

Needed: `PUZZEL_TICKETS_READ`, `PUZZEL_TICKETS_WRITE` and `RESERVATIONS_READ`,
own hotel only. The switch for actions in Puzzel is not needed, because this
**changes nothing in Puzzel or EMMA**. All three are in the activity log.

After the click, in this order:

1. The decision is stored in `PuzzelTicketReservation`. It is kept apart from the analysis, because every new mail writes the analysis anew.
2. The search runs again. A confirmed reservation is taken **without searching**; it stays when the guest writes again. If the new analysis lists the requests in another order, `assignConfirmed` finds the right one: by the number in the mail, then the same request, then where name and dates fit. When the guest has written since the decision and the request names another number or other dates, the confirmed reservation is not used for it, and the request is searched like any other; confirming the new one then removes the old decision. Several stays confirmed for one request (two rooms) stay together when the mail names only one of them. Without EMMA nobody can compare a platform's booking number: then the stay confirmed before and the one found by name are both offered, and the search runs again when EMMA answers. A search that was running while somebody decided is not stored, the search of that click counts. If a confirmed reservation cannot be read now, its data and the check of the sender are kept from the search before.
   - **Two requests can have the same reservation** (one mail, two invoices of one room). The table has one row per reservation, so the stored search result says which requests have it. A choice counts for exactly the request it was made for, also when the mail names something else there, and the other request keeps its own (`decidedRequests`). When that changes after the invoices were fetched, they are fetched again, because each one carries the wishes of all its requests (`requests` in `draft.reservations`). This holds as long as the analysis is the same; after a new one the rule above decides, and a request whose text does not fit is asked for once more.
3. If the reply still asks for details that are known now, it is written once more (section 8). A reply somebody has edited stays.
4. The invoices are fetched and attached (below).

**The check page confirms by itself** when the search is sure of a reservation
(`found`) and nothing speaks against the sender (`nextAutoStep` in
`puzzel-review.ts`; the user's decision, 2026-12-26). This happens when a person opens the page, and it is stored
in their name. If the sender is in doubt (section 9) or several reservations fit,
the person decides. Sending always takes a person. The hit rate below cannot tell
these confirmations from those a person clicked.

**Several reservations for one request**: several rooms under one booking number, or all stays of a guest in a period (section 2).

- What is sent for a request **replaces** what was confirmed for it before. `DELETE` takes back a single one.
- In the stored result the first stay (by arrival) is `match`, the others are in `more`. While nothing is confirmed they are all in `candidates`, at most 15.
- If a stay is added later, the invoices are fetched again for all of them. If somebody has already changed a file in the invoice editor, nothing is replaced; a note names the missing reservation instead.
- The AI writes down at most 12 requests per mail. If the mail names more, `requestsLeftOut` says how many are missing, and so does the note on the reply.

**Invoices** (`runInvoiceStep`). The bridge only reads: `invoicesOf(reservation)` gives the PDFs as they are in EMMA now.

- Only for **confirmed** reservations, so nobody gets an invoice because of a guess. If several requests need one, all must be confirmed.
- **All** invoices of the stay that the hotel sends, also when the mail names only one number (the user's rules, 2026-12-26). A stay has one, sometimes two for different items: what was paid in advance through a platform, and what was paid on arrival, like the city tax.
- Except what was paid in advance through a booking platform (`puzzel-platform-invoices.ts`). **Only the address top left on the invoice counts**, not how the stay was booked:

  | Top left on the invoice | What happens |
  | --- | --- |
  | Expedia, Hotels.com, Agoda, HRS, Airbnb, Trip.com and the like | **never sent**. The guest gets one from the platform by itself, and ours shows another amount, because the platform keeps its commission. The other invoice of the stay is attached as usual. If there is no other one, nothing is attached and the reply says that the platform sends it. The invoice editor shows it, but does not offer to attach it. |
  | anything else: Booking.com, Radisson itself, a guest, a company | sent, also when the stay was booked through Expedia |

  The address is read from the PDF. Where it is not found, EMMA's holder name counts, but only when the invoice names that platform too or has no text. A platform that is missing in the list is one line there.

  **Seen in the real EMMA** on 2026-12-26 (8 stays, 14 invoices, only `GET`, no guest data kept):

  - What was paid in advance is `Billed` and has the platform top left: Expedia (4 of 4), Agoda, Trip.com. EMMA's own form (section 12) was recognised on all of them.
  - What was paid at the hotel is `Paid` and has no platform name anywhere on it (8 of 8). EMMA's list named the guest on seven and **Expedia on one**, so the list alone is not enough.
  - Dayuse and Booking.com: one invoice, `Paid`, for the guest.
  - "APPSMEDIA - IOS" as the booking channel is Radisson's own app (the user, 2026-12-26), so not a platform.
- For one click EMMA is asked **once for each stay**: the reply (does Expedia send the invoice?) and the draft share what was read (`readOnce`). It is not kept longer, so the next click sees the invoices as they are then.
- All invoices or none. If one cannot be fetched, the step shows why and can be tried again. Also when they cannot be saved, or when a step has been running for more than 5 minutes. EMMA has 30 seconds for each read of the invoice list. Trying again after a failure still stops at an unclear wish; only who has seen that question can fetch the invoice as it is.
- If the guest wants something **changed**, section 12 decides: another recipient is written into the PDF. What only EMMA can change does not hold the invoice back.
- A stay without an invoice yet does not hold back those of the others; the note and the reply name it.
- If the decision is taken back or corrected, the fetched files are removed, also those changed in the invoice editor. The same when that happens while they are being fetched. Files a person attached from their computer stay.
- At most 15 files per reply (`MAX_ATTACHMENTS_PER_REPLY`), PDF only, 10 MB each. If there are more, none is attached and the note says so. **Open:** whether Puzzel accepts that many in one mail was never tried.
- `EmmaInvoiceBridge` gets the EMMA of the ticket's hotel from `PuzzelTicketHotelService` (section 5c). While EMMA is switched off or has no login, the click only confirms, and the PDF is attached by hand. Once EMMA is connected again, the note about it disappears and the page fetches the invoice by itself.

**Hit rate** (Admin → Puzzel, `GET /puzzle/search-quality`, last 90 days). Each decision also stores what the search had said at that moment. Counted once per request: found by itself and right, only suggested, not found (a number was typed in), wrong. No names, and nothing about who clicked how often.

## 12. Changing the invoice PDF

What the guest wants on the invoice is written into the PDF from EMMA
(`apps/api/src/invoice-pdf/`, `puzzel-invoice-changes.ts`). **EMMA itself is
never changed**: there the invoice keeps its old recipient, and the page says so.

| The guest wants | Where |
| --- | --- |
| another recipient: name, company, address, VAT number, a reference | in the PDF |
| another amount, date, payment, a split or an additional invoice | only in EMMA, by a person. The invoice is attached as it is, the note names what is left ("Nicht geändert, das geht nur in EMMA: …"), and the reply does not claim it was done |
| one invoice for several reservations | nowhere, the hotel has none (section 8) |

**By itself** (the user's rule, 2026-12-26: the reply is prepared completely, with
the changed PDFs attached, and nobody has to check them). It happens once the
reservation is confirmed, which the check page also does by itself when the search
is sure. The recipient on the invoice has to be found for sure (EMMA's holder name
helps). Two cases stay open:

- The mail does not give a complete recipient, e.g. a company without its address: the reply asks the guest for it, and nothing is attached yet.
- The PDF cannot be changed safely (its recipient is not found, a scan, no room): the note says so and points to the invoice editor.

If any one invoice is unclear, none is attached.

**What was done is kept per invoice** (`AttachedInvoice` in `reservations` of the
draft, no column of its own): who it is made out to now, and the lines EMMA wrote
when they were changed. The page gets it with each attachment (`invoice`) and
shows "Vorher / Nachher" above the PDF, or "Unverändert aus EMMA". The note above
the files only says what could **not** be done. An invoice edited by hand is
read again when it is attached (`withEdited`), also when the step had given up:
the lines EMMA wrote are kept then with `open: true`: this stay is still to be
attached. The note names those that are, and the ticket is not proposed as
resolved. A file attached while the step is running counts (`besideByHand`). What to look at (`hint`) stands under the file name, for every file.
People without `RESERVATIONS_READ` do not get the old lines (`before: []` =
changed, but not shown; `withoutReservations`). Replies from before 2026-12-31
do not have any of it; for them the page shows the file as it did.

**Two invoices of one stay** (section 11): what the guest wants goes onto every
invoice the hotel sends, so not onto the one from Expedia. When the mail names both and becomes two requests, their wishes are put
together; only when they contradict each other a person decides. When an
invoice is made out to a booking platform and the mail names an address or a
VAT number but no name, a person decides too, because those are not the platform's.

**By hand** in the invoice editor (`/r/puzzle/[ticketId]/rechnung`, link
"Rechnungs-Editor" on the check page): choose an invoice of the confirmed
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
- A customer without a VAT or company number: EMMA leaves no empty lines, the address moves up (confirmed by the user, 2026-12-25), and so does ours.

Rules of the PDF part (`changeRecipient`), for every PDF:

- Amounts, dates, the invoice number, the hotel's own details and labels are **locked**, on the server too. Whole rows with an amount are locked.
- The old text is taken out of the file, not covered up, and the finished file is read again to check that everything else is unchanged.
- It refuses what it cannot do safely, with a German reason: encrypted or signed files, electronic invoices (ZUGFeRD), scans without text, letters the font does not have (e.g. Chinese), more lines than there is room for.
- In a PDF that is not EMMA's form, the new lines are laid over it in Liberation Sans (`apps/api/assets/fonts`, open licence), which looks like Arial or Helvetica.

Routes, all under `/puzzle`: `GET tickets/:id/invoices`, `GET tickets/:id/invoices/:reservationId/:invoiceNumber/file`, `POST tickets/:id/invoice-editor/read`, `…/change`, `…/attach`, `GET attachments/:id/file`. They need `PUZZEL_TICKETS_READ` and `PUZZEL_TICKETS_WRITE` (looking at an attachment only the first), and `RESERVATIONS_READ` for anything from EMMA. An invoice is only given out when its reservation is confirmed for that ticket. Nothing is stored before "An die Antwort anhängen".

Tests: `test/invoice-pdf/`, `src/puzzle/puzzel-invoice-changes.test.ts`. All invoices in them are made up; `sample-emma-invoice.ts` is built like EMMA's form. Tried by hand on one real invoice, which is not in the repository. The app's own code has not fetched one from the real EMMA yet.

**What was paid at the hotel** (`Paid`, two looked at in the real EMMA on 2026-12-26, only their build, texts masked) is the same form with more on it:

- Beside "Fiscal information:" stands a second address, "Postal address:", with the guest. By the user's rule only the one on the left changes; the right one keeps the guest, and the note to staff says that the old name is still there.
- Above the guest's name stands the number of their document. It goes when somebody else becomes the recipient.
- The street, the postcode and even the city can be missing (" - Switzerland").
- The address is on every page. Numbers are written as `[<hex>]TJ`, umlauts come from `C005`, and it says "Copy".

Until then the code did not see the left address because of the right one, and took "Postal address:" for the recipient. `sampleEmmaInvoice({ paid: true })` is built the same way. **Open:** the app's code has not run on a real one of these yet.
