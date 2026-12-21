# Puzzel: finding the reservation (search plan)

When a guest writes to the billing team in Puzzel, PrizeBern's AI analysis
lists **every reservation the mail mentions as its own entry**, with everything
that helps to find it: number, names, dates, room, company and so on. For each
entry, PrizeBern builds a **search plan**: an ordered list of searches, best
first, with fallbacks. It follows the plan right after the analysis and stores
the result with the analysis.

Today the plan runs against the reservations PrizeBern already keeps from EMMA
(`ReservationSnapshot`). This document also covers how a later script should
follow the same plan in EMMA's **Search Reservation** app, so it can find
reservations that PrizeBern does not keep.

Code:

| What | Where |
| --- | --- |
| Fields the AI reads per reservation, ticket topics, stored result format | `apps/api/src/puzzle/puzzel-guest-request.ts` |
| AI prompt and schema (one entry per reservation, topics) | `apps/api/src/puzzle/puzzel-ai.service.ts` |
| Building and following the plan | `apps/api/src/puzzle/puzzel-search-plan.ts` |
| Name, date, room and number comparisons | `apps/api/src/puzzle/puzzel-reservation-match.ts` |
| Source over the stored EMMA reservations | `apps/api/src/puzzle/puzzel-stored-reservations.ts` |
| Running it after each analysis; storing the result | `apps/api/src/puzzle/puzzel-reservation-search.service.ts` |
| Ticket page | `apps/web/components/puzzle/TicketSidebar.tsx` (`ReservationCard`) |

## 1. What the AI writes down per reservation

Each request (`details.requests[i].reservation`) has these fields. Any of them
can be empty.

| Field | Meaning |
| --- | --- |
| `guestName` | Guest of this reservation, as written |
| `otherGuestNames` | Other guests of the same reservation, separated by `; ` |
| `guestEmail` | The guest's email, if it is in the text |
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

`buildSearchPlan(reservation, { mailDay, action })` gives the steps.
`mailDay` is the day (Europe/Zurich) of the guest's **first** mail in the
ticket. The same input always gives the same plan.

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
| 8 | `companyArrival` | the company with the dates | weak |
| 9 | `guestPeriod` | the name in the approximate period | strong with first and last name, else weak |
| 10 | `guestMailWindow` | the name in stays from **92 days before** the first mail to the day after it | strong with first and last name, else weak |
| 10 | `guestAfterMail` | instead of 10 for `cancellation` and `booking_change`: the name in reservations from the day before the mail to **365 days after** it | strong with first and last name, else weak |
| 11 | `otherGuestMailWindow` | another guest's name in the same window | weak |
| 12 | `companyMailWindow` | the company in the same window | weak |
| 13 | `guestEarlier` | the name **3 to 12 months** before the mail (not for cancellations and changes) | weak |

If the nights and one date are known, the other date is filled in from them.

Each step is plain data:

```jsonc
{
  "kind": "guestMailWindow",
  "strength": "strong",            // exact | strong | weak
  "query": {                       // what to ask the hotel system for
    "by": "stay",                  // or { "by": "number", "numberKind": "reservationNumber", "value": "175000003" }
    "from": "2026-09-14",          // stays touching from..to:
    "to": "2026-12-16",            //   arrival <= to and departure >= from
    "lastName": "Beispiel",        // may be typed into a name search; the result is checked anyway
    "roomNumber": null
  },
  "match": {                       // what a listed reservation must match for this step
    "names": ["Mia Beispiel"],     // one of them on the reservation (compared loosely, see 3.)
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
   - A window that was already read can answer a narrower one; it is not read twice.
2. Compare loosely, exactly as `puzzel-reservation-match.ts` does:
   - **Names**: lower case, no accents, `ü`/`ue`/`u` the same, titles ignored (`Herr`, `Mrs`, `Dr` …).
   - **Word order** does not matter. An initial matches a word with that first letter. Every word of the shorter name must be in the longer one.
   - **Placeholders** such as `WEB GUEST` never match.
   - **Dates**: each date may be one day off. A single date may also lie inside the stay.
   - **Rooms**: `Zimmer 0512` is `512`.
   - **Companies**: the legal form (`AG`, `GmbH` …) does not count.
   - **Booking numbers**: compared without spaces, dashes and leading zeros.
3. A result **conflicts** when the names or dates from the mail speak against it. All names from the mail are compared (guest and other guests); only what both sides know is compared.
   - A conflicting result is never taken on its own.
   - It is kept as a candidate, and the search goes on.
4. Several results: keep those that also match, in this order, as long as at least one is left: the booking number, the room, the company, the exact arrival, the exact departure, the number of nights.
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
  "source": "emma_stored",
  "mailDay": "2026-12-15",
  "results": [
    {
      "requestIndex": 0,
      "status": "found",                 // found | choose | not_found | skipped
      "via": "guestArrival",
      "match": { "reservationId": "0100000001", "label": "BEISPIEL, MIA · 10.11.–12.11.2026 · Zimmer 410" },
      "candidates": [],                  // for "choose", at most 8
      "note": "Gefunden über Name und Anreise.",
      "steps": [ /* the whole plan with outcome and hits, see 2. */ ]
    }
  ]
}
```

- It runs **after every analysis**, for tickets of the own hotel (the home team, Bern) only. Advertising (`SPAM`) is never searched. It is stored only if the analysis was not replaced in the meantime.
- `POST /puzzle/tickets/:id/reservation-search` runs it again (permission `PUZZEL_TICKETS_READ`; refused for other hotels). The ticket page calls it once by itself for analyses made before the search existed.
- **Which** reservation was found (number, label, candidates) is shown only to people with `RESERVATIONS_READ`. Others see the status and the steps.
- The prepared reply's invoice step uses the same plan with the same `mailDay`.
- It never writes to EMMA or Puzzel. The reply is still sent only by a person.

## 5. The stored source (today)

`StoredReservationSource` reads `ReservationSnapshot`:

- **Number**: only the reservation number. It tries the number as written, digits only, and padded to 10 digits.
- **Stays**: rows whose stay touches the window, 500 per page.
  - It reads only id, dates, room and the encrypted part (never `detailEnc` or `folioEnc`).
  - The encrypted part is decrypted in code.
  - It stops at 40,000 rows per window.
- Each window is read once per ticket.
- Names on a reservation: main guest and booker (`mainGuestName`, `mainClientName`). Company: `companyName`, otherwise `groupName`. Booking numbers: `bookingFileId`, `groupId`.
- Lost or declined web bookings (`Status 04`, "WEB GUEST") are left out.

Limits:

- **Reservations that have not arrived yet** are not in it. The sync keeps arrivals of the day and in-house guests, and keeps them two years. So cancellations and changes of future stays need the EMMA script.
- **Invoice numbers** and **platform booking numbers** cannot be looked up directly (`unsupported`). A booking number is still found through step 4 when it is in `bookingFileId` or `groupId`. Whether EMMA keeps the OTA number there is **not checked yet**.
- Other guests of a reservation are not stored. Only main guest and booker are compared.

## 6. Instructions for the EMMA script (later)

Goal: a second `ReservationSource` that asks EMMA's Search Reservation app
directly, so reservations PrizeBern does not keep (future stays, older stays)
are found too. The plan and the rules above stay as they are. Only the source
changes.

**Rules for any work against live EMMA** (see also `docs/PUZZEL-API.md` and the EMMA notes):

- Read-only OData `GET` requests only. No `POST`, `MERGE` or `PUT`. Never open a reservation's check-in or detail page: EMMA locks it for colleagues while it is open.
- The first live test only after the user says yes, with the user signed in. Mask guest names in any output.
- Never put guest data into the repository. Fixtures are made up.

**What to build:**

1. Implement `ReservationSource` (`puzzel-reservation-match.ts`):
   - `findByNumber('reservationNumber', value)`: `GET Reservations(HotelId='CHBRNPR',ReservationId='0175…')` on `ZEYUI_RSRVS_SRV` (see `reservationEntityKey` in `emma-odata-client.ts`). Try the 10-digit padded form (`reservationNumberVariants`).
   - `findByNumber('bookingReference' | 'invoiceNumber', …)`: only once a live check shows which EMMA field or service holds these numbers. Until then, `canFindByNumber` returns `false` for them, and the plan falls back to step 4.
   - `findByStay(from, to)`: the `Reservations` list with the Search Reservation app's filter, `HotelId eq 'CHBRNPR'` plus a date filter.
     - The app's filter uses `MainGuestName eq ''` and `RoomId eq ''` as "no filter" (`inHouseHarUiFilter`).
     - With `query.lastName`, try `MainGuestName` as a narrowing filter, and with `query.roomNumber`, `RoomId`.
     - **To check live first**: how the app filters by date (arrival, departure or stay), whether `ArrivalDate le … and DepartureDate ge …` works, and whether `MainGuestName` matches a part of the name or the whole of it.
     - Without a name filter, page through the window (`$top`/`$skip`).
   - Select only the columns a `ReservationCandidate` needs: `ReservationId`, `ArrivalDate`, `DepartureDate`, `RoomId`, `MainGuestName`, `MainClientName`, `CompanyName`, `GroupName`, `GroupId`, `BookingFileId`, `Status`. Leave out status `04`, as `candidateFromSnapshot` does.
2. In `PuzzelReservationSearchService`, combine the sources: first the stored one (fast, no EMMA load), then EMMA for requests that are `not_found`, or that are `choose` because the plan ran out of steps. Store `source` accordingly, e.g. `emma_live`.
3. Use the EMMA session and its single-flight lock like the other EMMA reads. Do not run the EMMA source during the night audit (`isNightAuditWindow` in `@housekeeping/shared`).
4. Tests with a made-up EMMA answer, like `puzzel-reservation-search.test.ts`.
5. Live test (after the user's OK): a few closed tickets the user chooses. Compare with what staff found by hand.

**What a person does today** (the same steps by hand), for each request:

1. In EMMA **Search Reservation**, search the reservation number.
2. If it is not found: the name and the arrival date (one day either way).
3. Then the name in the period the guest named.
4. Then the name in the 3 months before the guest's first mail (for cancellations: the months after it).
5. Then by company, or 3 to 12 months back.

If the name or the dates on what was found differ from the mail, check before using it.

The ticket page shows this list per reservation, with what each step found ("Suchweg").
