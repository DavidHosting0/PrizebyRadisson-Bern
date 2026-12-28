---
code: ZIM-03
title: Cleaning rooms
subtitle: Your phone shows which rooms you clean today. When a room is finished, you mark it clean with one button.
topic: zimmer
audience: Room attendants, Housekeeping
where: Phone › «Rooms»
device: Phone
version: 1.0
updated: 2026-12-29
keywords: clean rooms, my rooms, mark clean, done, mark room clean, departure, checked out, guest still in room, restant, restants, stayover, thorough, no cleaning requested, do not disturb, door hanger, photo, public areas, mark done, overdue, phone
related: ZIM-02, ZIM-04, SRV-02, SRV-03
---

Under «Rooms» on your phone you find everything you clean today. When a room is finished, you mark it clean with one button. Then it is checked, and reception sees right away that the room is ready.

## In short

- Your rooms appear as soon as today's plan is saved.
- Work through the list from top to bottom. The most important rooms are at the top.
- Tap «Done» only when the room is really finished.

## Before you start

Open PrizeBern on your phone and sign in (see GRU-01). You land straight on the «Rooms» page.

## Your rooms for today

The «Rooms» page is split into sections. You only see the sections that have something for you today.

```screen
title: The «Rooms» page with two rooms, one restant and one public area
device: phone
url: /h
height: 880
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">AP</span><div>Ana Pereira<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists">
    <div>
      <div class="hk-h">My rooms<span class="hk-count">2</span><span data-pin="A" data-at="r" style="top:-8px"></span></div>
      <div class="hk-hint">Tap to finish cleaning</div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoRooms"></i></span><div><div class="hk-title">Room 102</div><div class="hk-line">Floor 1 · Huber Marc</div><div class="hk-labels" style="width:fit-content" data-pin="B" data-at="r"><span class="hk-label">Departure today</span><span class="hk-label is-green">Checked out</span></div></div><i data-i="CaretRight" class="hk-caret"></i></div>
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoRooms"></i></span><div><div class="hk-title">Room 107</div><div class="hk-line">Floor 1</div><div class="hk-labels" style="width:fit-content" data-pin="C" data-at="r"><span class="hk-label is-red">Overdue 2 days</span></div></div><i data-i="CaretRight" class="hk-caret"></i></div>
      </div>
    </div>
    <div>
      <div class="hk-h">Restants<span class="hk-count">1</span><span data-pin="D" data-at="r" style="top:-8px"></span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile is-amber"><i data-i="DuoCleaning"></i></span><div><div class="hk-title">Room 318</div><div class="hk-line">Floor 3 · Stayover / restant</div><div class="hk-labels"><span class="hk-label is-amber">Thorough</span></div></div><div class="hk-actions"><span class="hk-button">No cleaning requested</span><span class="hk-button is-main">Done</span></div></div>
      </div>
    </div>
    <div>
      <div class="hk-h">Public areas<span class="hk-count">1</span><span data-pin="E" data-at="r" style="top:-8px"></span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoBuildings"></i></span><div><div class="hk-title">Corridor West</div><div class="hk-line">Floor 3</div></div><span class="hk-button is-main">Mark done</span></div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab on"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: The rooms you clean today.
B: Departure today: the guest has checked out or is still in the room.
C: The room has been waiting for a while.
D: Guests who stay. You finish them right here.
E: You finish public areas with «Mark done».
```

The «My rooms» list is already sorted: first the departures where the guest has left, then the other departures, then by room number. If you also check rooms today, the «Inspections» section is further down (see ZIM-04).

## What the labels mean

Many rooms have coloured labels. They tell you what to look out for before you clean.

| Label | What you do |
| --- | --- |
| «Departure today» and «Checked out» | The guest has left. Clean this room first. |
| «Departure today» and «Guest still in room» | Knock. If the guest is still there, come back later. |
| “Overdue 2 days” | The room has been waiting for two days. Clean it today. |
| «Thorough» in orange | The guest has stayed at least 5 nights. Plan more time. |

## Marking a room clean

There is no start button. The room stays «Dirty» until you mark it finished.

1. **Open the room.** In «My rooms», tap the room. Its status is shown at the top (A).
2. **Clean.** Clean the room as usual.
3. **Found something?** Tap «Report lost & found» or «Report damage» (B). The guides SRV-02 and SRV-03 explain more.
4. **Mark it clean.** Tap «Done — Mark room clean» (C).

```screen
title: Room 102 is open and still dirty
device: phone
url: /h/room/…
height: 640
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">AP</span><div>Ana Pereira<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="ph-bd" style="gap:24px">
    <div class="row g12"><span class="back"><i data-i="chevron-left"></i></span><div><div class="t24 b">Room 102</div><span class="bdg s-dirty mt4" style="display:inline-block" data-pin="A" data-at="r">Dirty</span></div></div>
    <div class="col g12" data-pin="B" data-at="in">
      <span class="btn red full xl">Report lost &amp; found</span>
      <span class="btn wine full xl">Report damage</span>
    </div>
    <div class="t14 mut" style="text-align:center">When you are done cleaning, mark the room clean. A supervisor will inspect and take photos.</div>
    <div data-pin="C" data-at="b"><span class="btn red full lg">Done — Mark room clean</span></div>
  </div>
  <div class="fo-tabs"><div class="fo-tab"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: The status of the room.
B: Reports a lost item or damage in this room.
C: Marks the room clean.
```

> **Result:** The button turns green and now says «Room already marked clean». Below it you see “Waiting for supervisor inspection.” The room disappears from your list.

> **Important:** Tap «Done» only when the room is really finished. Reception sees the room as clean right away, and you cannot undo it.

## Restants: guests who stay

With a restant, the guest keeps staying in the room. You finish restants right in the list, without opening the room.

1. **Clean.** Clean the room as agreed.
2. **Finish.** In «Restants», tap «Done» next to the room. The room disappears from the list.

### Do not disturb or no cleaning

If there is a sign on the door, or the guest does not want cleaning, you report it with a photo.

1. **Tap the button.** Next to the restant, tap «No cleaning requested». The camera opens.
2. **Take a photo of the sign.** Take a photo of the sign on the door (A).
3. **Finish.** Tap «Complete with photo» (B).

```screen
title: No cleaning requested: first take a photo of the sign
device: phone
url: /h
height: 640
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">AP</span><div>Ana Pereira<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists">
    <div>
      <div class="hk-h">My rooms<span class="hk-count">2</span></div>
      <div class="hk-hint">Tap to finish cleaning</div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoRooms"></i></span><div><div class="hk-title">Room 102</div><div class="hk-line">Floor 1 · Huber Marc</div><div class="hk-labels"><span class="hk-label">Departure today</span><span class="hk-label is-green">Checked out</span></div></div><i data-i="CaretRight" class="hk-caret"></i></div>
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoRooms"></i></span><div><div class="hk-title">Room 107</div><div class="hk-line">Floor 1</div><div class="hk-labels"><span class="hk-label is-red">Overdue 2 days</span></div></div><i data-i="CaretRight" class="hk-caret"></i></div>
      </div>
    </div>
    <div>
      <div class="hk-h">Restants<span class="hk-count">1</span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile is-amber"><i data-i="DuoCleaning"></i></span><div><div class="hk-title">Room 318</div><div class="hk-line">Floor 3 · Stayover / restant</div><div class="hk-labels"><span class="hk-label is-amber">Thorough</span></div></div><div class="hk-actions"><span class="hk-button">No cleaning requested</span><span class="hk-button is-main">Done</span></div></div>
      </div>
    </div>
  </div>
  <div class="overlay sheet-o">
    <div class="modal sheet">
      <div class="mh row between top" style="padding:16px 20px"><div><div class="mh-t">No cleaning requested</div><div class="mh-s">Room 318</div></div><span class="x" style="border:0"><i data-i="x"></i></span></div>
      <div class="col g12" style="padding:20px">
        <div class="t14 mut">Photograph the door hanger, then close the restant. Room status stays unchanged.</div>
        <div class="t14 m">Photo of door hanger *</div>
        <div class="row"><span class="btn out xl" data-pin="A" data-at="r">Take or choose photo</span></div>
        <div class="t12 mut">Please photograph the “no cleaning” sign on the door.</div>
      </div>
      <div class="mf sticky" style="padding:16px 20px 46px"><span data-pin="B" data-at="b" style="display:inline-flex"><span class="btn xl off">Complete with photo</span></span><span class="btn out xl">Cancel</span></div>
    </div>
  </div>
</div>
---
A: Opens the camera again or lets you choose a photo.
B: You can only tap it once the photo is there.
```

Departures do not have this button. If a departing guest is still in the room, knock and come back later.

## Public areas

If you have public areas today, they are listed under «Public areas», for example a corridor or a lift. When you are finished, tap «Mark done» next to the area. It disappears from your list.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| «My rooms» says “No dirty rooms assigned right now.” | Today's plan is not saved yet. Ask your supervisor. |
| A room you were just given is missing. | Reload the page. New rooms only appear then. |
| The top of the page says “Could not load rooms.” | Check the internet connection and reload the page. |
| «Complete with photo» stays grey. | Take the photo of the sign first. |
| After «Done» a message says “Not assigned to this room”. | The room belongs to someone else. Tell your supervisor. |

## Frequently asked questions

### I tapped «Done» by mistake.

Tell your supervisor straight away. You cannot undo it yourself.

### A room in my list belongs to a colleague.

Do not clean it twice. Tell your supervisor. They will hand out the rooms again (see ZIM-02).

### Do I get a message when I have a new room?

No. Reload the page or open the app again. Usually your supervisor also tells you in the team chat.

### I run housekeeping today and also clean. Where do I see my rooms?

On the computer, click «Mobile view» at the top. There you see the same list as the room attendants.
