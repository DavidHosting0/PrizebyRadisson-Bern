---
code: ZIM-05
title: Departures
subtitle: Shows you all guests who leave today. You see who has already checked out and who cleans the room.
topic: zimmer
audience: Housekeeping supervisors, Reception
where: Left sidebar › «Cleaning» › «Departures»
device: Computer
version: 1.0
updated: 2026-12-21
keywords: departures, departure, Daily departures, check-out, check out, checked out, Checked out, In room, guest still in room, late departure, late check-out, departure time, checkout, Assigned, Unassigned, not assigned, Refresh from EMMA, Last synced, Stale, Unmapped EMMA rooms, EMMA expected, room assignment, floor
related: ZIM-02, ZIM-06, ZIM-03, GST-01
---

Every day guests leave, and their rooms must be clean before the next guest arrives. The «Departures» page shows you all departures of the day, sorted by floor. You see who is still in the room, who has already left and who cleans the room.

## In short

- In the morning, check that every departure is assigned to someone. Then «Unassigned» shows 0.
- The guests and times come from EMMA. When reception checks a guest out, «Checked out» appears shortly after.
- You do not assign rooms in the table. You use «Room assignment» or the assignment board.

## Before you start

The page belongs to housekeeping and is in the left sidebar under «Cleaning». Its labels are always in English, even when the app is set to German.

## Viewing today's departures

1. **Open the page.** In the left sidebar, click «Cleaning» and then «Departures». You see today's departures.
2. **Check the last update.** Next to «Last synced» you see when the data last came from EMMA (A).
3. **Reload.** If you need the latest data, click «Refresh from EMMA» (B).
4. **Find open rooms.** «Unassigned» (C) counts the departures that nobody cleans yet. In the table they show “—”.
5. **Hand them out.** Click «Room assignment» (E) to hand out the open rooms (see ZIM-02).

```screen
title: Today's departures, three rooms have nobody yet
url: /s/departures
cover: ja
width: 1320
height: 720
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconBoard"></i>Board<b class="rb" style="background:#3b6fa0">3</b></div>
    <div class="ra on"><i data-i="AreaIconCleaning"></i>Cleaning</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · House today</div><div class="desk-c" style="justify-content:space-between;gap:6px"><div><b>14</b><span>Dirty</span></div><div><b>3</b><span style="white-space:nowrap">In progress</span></div><div class="warn"><b>5</b><span>Inspect</span></div></div><div class="bar"><i style="width:62%"></i></div><div class="desk-cap">40 of 64 rooms done</div></div>
    <div class="pa-t">Cleaning</div><div class="pa-s">Open rooms and today's departures</div>
    <div class="pl"><div class="pi">Open tasks <span class="cnt info">17</span></div><div class="pi on">Departures <span class="cnt info">12</span></div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Daily departures</div><div class="hd-s">Rooms with guests departing on the selected day — use room assignment to distribute work.</div></div>
      <div class="row g8 none"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">EN</span><span class="btn out mut sm">Mobile view</span><span class="btn out" data-pin="B" data-at="b">Refresh from EMMA</span><span class="btn" data-pin="E" data-at="b">Room assignment</span></div>
    </header>
    <div class="row g16" style="align-items:flex-end;padding:12px 20px;background:rgba(36,48,68,.4)">
      <div class="field"><span class="flbl" style="font-size:10px;text-transform:uppercase;letter-spacing:.05em">Date</span><div class="inp sm" style="width:176px">13.12.2026</div></div>
      <span class="mut" style="padding-bottom:9px;display:inline-block" data-pin="A" data-at="r">Last synced: 13.12.26, 08:42</span>
    </div>
    <div class="bd col" style="gap:20px">
      <div class="grid5" style="gap:12px">
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">Departures</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">12</div></div>
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">Assigned</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">9</div></div>
        <div class="card" style="padding:16px 18px" data-pin="C" data-at="tr"><div class="t10 b up mut">Unassigned</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">3</div></div>
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">EMMA expected</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">12</div><div class="t12 mut mt4">Today only</div></div>
        <div class="card" style="padding:16px 18px"><div class="t10 b up mut">Unmapped rooms</div><div class="mono" style="font-size:28px;font-weight:600;color:#fff;margin-top:6px">0</div><div class="t12 mut mt4">No local room match</div></div>
      </div>
      <div class="card flush">
        <div style="padding:12px 16px;background:rgba(255,255,255,.05);border-bottom:1px solid var(--bd6)"><div class="t14 b white">Floor 2</div><div class="t12 mut">4 departures</div></div>
        <table class="tbl">
          <thead><tr><th>Room</th><th>Guest</th><th>Checkout</th><th>Status</th><th>Assigned to</th></tr></thead>
          <tbody>
            <tr><td>203</td><td>Brunner Lea</td><td>10:00</td><td><span style="font-size:12px;font-weight:500;color:#94a3b8">Checked out</span></td><td>Cleaner · Nina Graf</td></tr>
            <tr><td>207</td><td>Keller Tobias</td><td>11:00</td><td><span style="display:inline-block;font-size:12px;font-weight:500;color:#fff" data-pin="D" data-at="r">In room</span></td><td>Cleaner · Nina Graf</td></tr>
            <tr><td>214</td><td>Sommer Paul</td><td>14:00</td><td><span style="font-size:12px;font-weight:500;color:#fff">In room</span></td><td>—</td></tr>
            <tr><td>219</td><td>Frei Martina</td><td>—</td><td><span style="font-size:12px;font-weight:500;color:#94a3b8">Checked out</span></td><td>Cleaner · Tomás Silva</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: When the data last came from EMMA.
B: Gets the departures from EMMA again.
C: This many departures have nobody to clean them yet.
D: The guest is still in the room.
E: Opens the «Room assignment» window.
```

The page reloads by itself every minute. In the «Date» field you can also choose another day.

### The numbers at the top

| Number | What it counts |
| --- | --- |
| «Departures» | All departures of the day. |
| «Assigned» and «Unassigned» | Departures with and without a room attendant. |
| «EMMA expected» | The number of departures EMMA counts for today. For other days it shows “—”. |
| «Unmapped rooms» | Departures in rooms that PrizeBern does not know. Usually 0. |

### The table columns

| Column | What it shows |
| --- | --- |
| «Room» and «Guest» | The room and the guest's name. |
| «Checkout» | The departure time in EMMA. If EMMA has no time, you see “—”. |
| «Status» | «Checked out»: the guest has checked out. «In room»: the guest is still in the hotel. |
| «Assigned to» | Who cleans the room today. “—” means: nobody yet. |

## Late departures

If a guest stays longer, the row still shows «In room». In the «Checkout» column you see the time in EMMA, for example 14:00.

1. **Check the time.** In the «Checkout» column, check until when the guest stays. If the time is missing or wrong, ask reception.
2. **Leave the room assigned.** On the room attendant's phone, the room shows “Guest still in room” (see ZIM-03). The room attendant first cleans the rooms whose guests have already left.
3. **Plan it for later.** If the guest only leaves in the afternoon, give the room on the assignment board to someone who still works then (see ZIM-02).
4. **Watch for the check-out.** As soon as the guest is checked out in EMMA, the row changes to «Checked out». Now cleaning can start.

> **Example:** Paul Sommer in room 214 leaves at 14:00. Until reception checks him out, his row shows «In room». On the assignment board, his room shows “Guest still in room — knock first”.

## How the page fits with cleaning

The «Departures» page is the start. After that, every room goes through these steps:

- **Assign.** You hand out departures without a room attendant with «Room assignment» or on the assignment board (see ZIM-02). The link «Open assignment board» at the bottom of the page takes you straight there.
- **Clean.** The room attendant sees the room on the phone with “Departure today” (see ZIM-03).
- **Stay open.** Until the room is marked clean, it is listed under «Open tasks» in the «Departures» tab (see ZIM-06).
- **Inspect.** After that, it goes into the inspection list (see ZIM-04).

Checked-out guests stay in the list until the end of the day. So in the afternoon you can still see who has which room.

## At reception

Only housekeeping opens the «Departures» page. At reception, the number «Departures» at the top of the left sidebar shows how many guests leave today. You find the guests themselves under «Guests» › «In house» (see GST-01).

What you do in EMMA, housekeeping sees on its page shortly after:

- **Check-out.** When you check a guest out in EMMA, the row shows «Checked out». The room can be cleaned.
- **Late departure.** Make sure the agreed departure time is in EMMA. Only then does housekeeping see it in the «Checkout» column.
- **Tell them.** For a late departure, still tell housekeeping, for example in the team chat (see GRU-03).

## If something goes wrong

| Problem | What you do |
| --- | --- |
| Next to «Last synced» it says «Stale». | The data is older than 15 minutes. Click «Refresh from EMMA». |
| A yellow box “Expected … departures from EMMA but found …” appears. | Departures that EMMA knows are missing from the list. Click «Refresh from EMMA». If the box stays, tell the admin. |
| A box «Unmapped EMMA rooms» appears. | PrizeBern does not know these rooms from EMMA, so you cannot assign them. Tell the admin. |
| A guest has left, but the row still shows «In room». | Click «Refresh from EMMA». If nothing changes, ask reception whether the guest is checked out in EMMA. |
| The «Refresh from EMMA» button is missing. | The page still reloads every minute. If you need the button, ask the admin. |

## Frequently asked questions

### Can I assign rooms in the table?

No, the table only shows the current state. «Room assignment» opens the same window as on the assignment board. You move single rooms on the board (see ZIM-02).

### Can I see tomorrow's departures?

Yes. Choose the day in the «Date» field. You then see the guests who are already in the hotel and leave on that day. Guests who have not arrived yet are not in this list.

### Why is a checked-out guest still in the list?

On the current day, all departures stay in the list, even when the guest has already left. The «Assigned to» column shows who cleans the room.

### What does «EMMA expected» mean?

It is the number of departures EMMA counts for today. If departures are missing from the list, a yellow box appears at the top (see the table above).
