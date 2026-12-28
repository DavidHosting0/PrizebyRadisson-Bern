---
code: ZIM-06
title: Open tasks
subtitle: Shows you which rooms still need cleaning today, sorted by room attendant. When a room is finished, it disappears by itself.
topic: zimmer
audience: Housekeeping supervisors
where: Left sidebar › «Cleaning» › «Open tasks»
device: Computer, Phone
version: 1.0
updated: 2026-12-29
keywords: open tasks, Open tasks, open rooms, departures, restant, restants, stayover, thorough, thorough restant, overdue, d overdue, unassigned, room attendant, cleaner, done, finished, no cleaning requested, move rooms, room management, phone view, Mobile view
related: ZIM-02, ZIM-05, ZIM-03, ZIM-08
---

During the day you want to know what is still open and where work is piling up. The «Open tasks» page shows all rooms that still need cleaning today, with one card for each room attendant. When someone marks a room finished, it disappears from the list.

## In short

- The «Departures» tab shows the dirty rooms. The «Restant» tab shows the rooms whose guests stay.
- Room attendants mark rooms as done on their phone. You do not need to tick anything off here.
- If work piles up for someone, you move rooms on the assignment board.

## Before you start

The list shows today's cleaning plan. The rooms only appear under the room attendants after you hand them out in the morning (see ZIM-02). Until then, everything is on the «Unassigned» card.

## Viewing open rooms

1. **Open the page.** In the left sidebar, click «Cleaning» and then «Open tasks». The page title is also «Open tasks».
2. **Choose a tab.** Click «Departures» or «Restant» (A). Below it you see how many rooms are open (B).
3. **Read the cards.** Each card is one room attendant (C). At the top right you see how many rooms they still have.
4. **Find gaps.** Nobody has the rooms on the «Unassigned» card (E) yet. This card is always last.

```screen
title: Seven open departures, two of them have nobody yet
url: /s/open-tasks
cover: ja
width: 1240
height: 450
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconBoard"></i>Board<b class="rb" style="background:#3b6fa0">2</b></div>
    <div class="ra on"><i data-i="AreaIconCleaning"></i>Cleaning</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · House today</div><div class="desk-c" style="justify-content:space-between;gap:6px"><div><b>11</b><span>Dirty</span></div><div><b>2</b><span style="white-space:nowrap">In progress</span></div><div class="warn"><b>4</b><span>Inspect</span></div></div><div class="bar"><i style="width:66%"></i></div><div class="desk-cap">42 of 64 rooms done</div></div>
    <div class="pa-t">Cleaning</div><div class="pa-s">Open rooms and today's departures</div>
    <div class="pl"><div class="pi on">Open tasks <span class="cnt info">13</span></div><div class="pi">Departures <span class="cnt info">12</span></div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Open tasks</div><div class="hd-s">Open departures and restants per cleaner for today.</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">EN</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd" style="padding:18px 20px">
      <div class="row" style="max-width:448px;gap:0;padding:4px;border-radius:10px;border:1px solid var(--bd);background:#1a2332" data-pin="A" data-at="r">
        <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:#3b6fa0;color:#fff;font-size:14px;font-weight:500">Departures</span>
        <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:14px;font-weight:500">Restant</span>
      </div>
      <div class="t12 mut" style="margin-top:12px;display:inline-block" data-pin="B" data-at="r">7 open departures</div>
      <div class="grid3" style="gap:12px;margin-top:12px;align-items:stretch">
        <div class="card" data-pin="C" data-at="tr">
          <div class="row between" style="align-items:baseline"><span class="b white">Cleaner · Nina Graf</span><span class="t12 mut" style="padding-right:26px">3</span></div>
          <div class="col" style="gap:8px;margin-top:12px">
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 203</span><span class="t12 mut">Floor 2</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 207</span><span class="t12 mut">Floor 2</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 219</span><span class="t12 mut">Floor 2</span></div>
          </div>
        </div>
        <div class="card">
          <div class="row between" style="align-items:baseline"><span class="b white">Cleaner · Tomás Silva</span><span class="t12 mut">2</span></div>
          <div class="col" style="gap:8px;margin-top:12px">
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 302</span><span class="t12 mut">Floor 3</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 305</span><span class="t12 mut" style="display:inline-block" data-pin="D" data-at="b">Floor 3 · 1d overdue</span></div>
          </div>
        </div>
        <div class="card" data-pin="E" data-at="tr">
          <div class="row between" style="align-items:baseline"><span class="b white">Unassigned</span><span class="t12 mut" style="padding-right:26px">2</span></div>
          <div class="col" style="gap:8px;margin-top:12px">
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 214</span><span class="t12 mut">Floor 2</span></div>
            <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 402</span><span class="t12 mut">Floor 4</span></div>
          </div>
        </div>
      </div>
    </div>
  </main>
</div>
---
A: Switches between departures and restants.
B: This many rooms are still open in this tab.
C: One card per room attendant, open rooms top right.
D: This room has been waiting since yesterday.
E: Nobody has these rooms yet.
```

The page reloads by itself every 30 seconds. A click on a room opens its page (see below).

## When a room disappears from the list

You do not tick anything off on this page. A room disappears by itself as soon as it is done:

| Tab | Done when … |
| --- | --- |
| «Departures» | the room attendant marks the room clean on the phone. |
| «Restant» | the room attendant taps «Done» or «No cleaning requested». |

Rooms that you move to tomorrow also disappear. Rooms that are out of order are not added.

## Keeping an eye on restants

The «Restant» tab shows the rooms whose guests neither arrive nor leave today. They are cleaned, but their room status does not change.

```screen
title: The «Restant» tab with a thorough restant
device: bare
url: /s/open-tasks
width: 820
height: 330
---
<div style="padding:20px 24px">
  <div class="row" style="max-width:448px;gap:0;padding:4px;border-radius:10px;border:1px solid var(--bd);background:#1a2332">
    <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;color:var(--mu);font-size:14px;font-weight:500">Departures</span>
    <span style="flex:1;min-height:44px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:#3b6fa0;color:#fff;font-size:14px;font-weight:500">Restant</span>
  </div>
  <div class="t12 mut" style="margin-top:12px">4 open restants</div>
  <div class="grid2" style="gap:12px;margin-top:12px">
    <div class="card">
      <div class="row between" style="align-items:baseline"><span class="b white">Cleaner · Petra Lang</span><span class="t12 mut">3</span></div>
      <div class="col" style="gap:8px;margin-top:12px">
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px;box-shadow:inset 0 0 0 1px rgba(251,146,60,.7)" data-pin="A" data-at="l"><span><span class="m" style="display:block;color:#f1f5f9">Room 116</span><span style="display:block;margin-top:2px;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;color:#fdba74">Thorough</span></span><span class="t12 mut">Floor 1</span></div>
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 104</span><span class="t12 mut">Floor 1</span></div>
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 122</span><span class="t12 mut">Floor 1</span></div>
      </div>
    </div>
    <div class="card" style="align-self:flex-start">
      <div class="row between" style="align-items:baseline"><span class="b white">Unassigned</span><span class="t12 mut">1</span></div>
      <div class="col" style="gap:8px;margin-top:12px">
        <div class="row between" style="border:1px solid rgba(45,58,79,.5);background:#121a26;border-radius:8px;padding:10px 12px"><span class="m" style="color:#f1f5f9">Room 309</span><span class="t12 mut" data-pin="B" data-at="l" style="display:inline-block">Floor 3</span></div>
      </div>
    </div>
  </div>
</div>
---
A: A thorough restant with an orange frame. It is at the top of the card.
B: A restant that nobody cleans yet.
```

What the labels on the rooms mean:

| Label | Meaning |
| --- | --- |
| «Thorough» with an orange frame | This room gets a thorough clean today and needs more time. That happens every 5 nights. |
| “1d overdue” | The room was moved to tomorrow on the assignment board. The number shows how many days it has been waiting. |
| “Floor 2” | The floor the room is on. |

## When rooms pile up

1. **Compare the cards.** The number at the top right of each card shows how much work someone still has.
2. **Move rooms.** In the left sidebar, open «Board» and drag rooms to someone with less work (see ZIM-02).
3. **Move to tomorrow.** If a room does not fit in today, put it on the card «For tomorrow» on the board. After half a minute at the latest, «Open tasks» shows the new plan.

## Looking at a room more closely

A click on a room opens its page in «Room management». The status of the room is at the top right. Below it, you choose a tab:

- **«Overview».** The current guest and the last cleaning.
- **«Cleaning & inspection».** Who marked the room clean and who inspected it, and when.
- **«Photos», «Damages», «Lost & found».** What already exists for this room.

> **Tip:** «Back to room list» takes you to room management, not back to the open tasks. To go back, click «Open tasks» in the left sidebar again.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| “Could not load today's cleaning plan.” | Reload the page. If that does not help, tell the admin. |
| All rooms are on «Unassigned». | Today's rooms have not been handed out yet. Hand them out on the assignment board (see ZIM-02). |
| A room is missing from the list. | It is already clean, moved to tomorrow or out of order. On the board, also look at «For tomorrow». |
| A restant is cleaned but still in the list. | The room attendant has not tapped «Done» yet. Remind them. |
| It says “No open departures right now.” | Everything is done at the moment. Also look in the «Restant» tab. |

## Frequently asked questions

### Can I mark a room as done here?

No. The page only shows the current state. The room attendant marks it as done on the phone.

### Why is the number in the left sidebar bigger than the list?

The number next to «Open tasks» counts all rooms in the hotel that are dirty or being cleaned, also restants and rooms for tomorrow. The list only shows the tab you chose, and only today's plan.

### Is the list also on the phone?

Yes. Tap «Mobile view» at the top. In the phone view you find the same list at the bottom under «Open tasks».
