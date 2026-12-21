---
code: SCH-04
title: Team performance
subtitle: Three numbers about the last seven days. How long cleaning and service requests take, and who has done how much.
topic: schicht
audience: Housekeeping supervisors
where: Left sidebar › «Team» › «Performance»
device: Computer
version: 1.0
updated: 2026-12-21
keywords: performance, team performance, results, report, key figures, statistics, average, cleaning time, Avg. clean time, Avg. request resolve, service requests, time to resolve, Tasks completed per housekeeper, completed tasks, seconds, last seven days, No data yet
related: SRV-01, ZIM-03, SCH-03, ZIM-02
---

The «Performance» page sums up the last seven days in a few numbers. You see how long service requests stay open on average and how much each room attendant has done. The numbers show that something takes longer, but not why.

## In short

- The page always shows the last seven days up to now. You cannot choose another period.
- Times are shown in seconds: 3600s is one hour.
- Read the numbers as a hint, not as a judgement of individual people.

## Before you start

The page is always in English, even if you use the app in another language. This guide explains each number.

## Opening the page

1. **Open the area.** In the left sidebar, click «Team».
2. **Open the page.** Click «Performance» (A). The numbers load by themselves.

```screen
title: The «Performance» page with the numbers for the last seven days
url: /s/performance
width: 1240
height: 432
cover: ja
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconBoard"></i>Board</div>
    <div class="ra"><i data-i="AreaIconCleaning"></i>Cleaning</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra on"><i data-i="AreaIconGuests"></i>Team</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · House today</div><div class="desk-c" style="gap:14px"><div><b>18</b><span>Dirty</span></div><div><b>6</b><span>In progress</span></div><div class="warn"><b>9</b><span>Inspect</span></div></div><div class="bar"><i style="width:58%"></i></div><div class="desk-cap">42 of 72 rooms done</div></div>
    <div class="pa-t">Team</div><div class="pa-s">Roster and performance</div>
    <div class="pl"><div class="pi">Roster</div><div class="pi on" data-pin="A" data-at="in">Performance</div></div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Performance</div><div class="hd-s">Averages and throughput</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">EN</span><span class="btn out mut sm">Mobile view</span></div>
    </header>
    <div class="bd col" style="gap:32px">
      <div class="grid2" style="gap:16px">
        <div class="card" style="padding:20px"><div style="font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--mu)"><span data-pin="B" data-at="r">Avg. clean time</span></div><div class="mono" style="margin-top:8px;font-size:30px;font-weight:600;color:#fff">0s</div></div>
        <div class="card" style="padding:20px"><div style="font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--mu)"><span data-pin="C" data-at="r">Avg. request resolve</span></div><div class="mono" style="margin-top:8px;font-size:30px;font-weight:600;color:#fff">2700s</div></div>
      </div>
      <div>
        <div style="font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--mu)"><span data-pin="D" data-at="r">Tasks completed per housekeeper</span></div>
        <div style="margin-top:16px;font-size:14px;color:var(--mu)">No data yet.</div>
      </div>
    </div>
  </main>
</div>
---
A: The page in the «Team» area.
B: How long cleaning takes on average.
C: How long a service request stays open on average.
D: How much each room attendant has done.
```

## What the numbers mean

| Display | What it counts |
| --- | --- |
| «Avg. clean time» | How long cleaning takes on average, from start to finish (B). |
| «Avg. request resolve» | How long it takes on average until a service request is done. It counts from the moment the request was entered (C). |
| «Tasks completed per housekeeper» | One card per room attendant with the number of items they ticked off in the room checklist (D). |

> **Example:** «Avg. request resolve» shows 2700s. Divided by 60, that is 45 minutes. So on average, a request was open for three quarters of an hour until someone finished it.

> **Note:** At the moment, PrizeBern does not measure how long cleaning takes, and no checklists are ticked off on the phone. That is why «Avg. clean time» shows 0s and «Tasks completed per housekeeper» shows “No data yet.” Right now, only «Avg. request resolve» gives real values.

## Reading the numbers fairly

An average over seven days is quick to read but easy to misunderstand. Look out for these points:

- **Waiting time counts.** The time runs from when the request is entered, not from when someone takes it. If a request waits a long time because everyone is busy, the average goes up, even if the work itself was quick.
- **One outlier counts a lot.** If a single request stays open overnight, it pushes up the average for the whole week.
- **Only requests someone took.** Cancelled requests and requests that nobody ever took do not count.
- **The whole team.** «Avg. request resolve» is for everyone together. The number says nothing about individual people.
- **Items, not rooms.** «Tasks completed per housekeeper» counts every ticked item. People with more shifts or bigger rooms have more items. Only compare people with the roster in mind (see SCH-03).

## If something goes wrong

| Problem | What you do |
| --- | --- |
| «Avg. clean time» shows 0s. | Cleaning time is not measured yet. Ignore this number. |
| «Tasks completed per housekeeper» shows “No data yet.” | No items in a room checklist were ticked off in the last seven days. |
| «Avg. request resolve» shows 0s. | No request that someone took was finished in the last seven days. |
| «Performance» is missing in the left sidebar. | The page is not turned on for you. If you need it, ask an admin. |

## Frequently asked questions

### Can I choose another period?

No, it is always the last seven days up to now. To compare weeks, look at the page on the same day each week and write the number down.

### Do the room attendants see this page?

No. The page does not exist on the room attendants' phones.

### Why is the page always in English?

It is not translated yet. The numbers still mean what this guide says.
