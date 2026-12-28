---
code: SRV-02
title: Lost & found
subtitle: Room attendants report what was left behind in a room. Reception puts the item in a storage box and gives it back to the guest.
topic: service
audience: Room attendants, Reception, Housekeeping
where: Left sidebar › «Service» › «Lost & found»; on the phone, in the room › «Report lost & found»
device: Computer, Phone for room attendants
version: 1.0
updated: 2026-12-29
keywords: lost and found, lost & found, lost property, found item, left behind, forgotten, item, storage box, box, Not sorted, In storage, Claimed, Closed, guest contacted, photo, Report lost & found, Add item
related: SRV-03, ZIM-03
---

When room attendants find something in a room, they report it with a photo on their phones. Reception sees the report, puts the item in a storage box and notes whether the guest already knows. That way, everyone can find the item again when the guest calls.

## In short

- Room attendants report found items right in the room, on their phones.
- Reception puts each reported item into a storage box, from A1 to D4.
- When the guest collects the item, you set it to «Claimed».

## How a found item is handled

- **Reported.** The report goes to reception under «Not sorted».
- **Stored.** You put the item in a box and choose this box in the list. From then on it is under «In storage».
- **Returned.** When the guest collects it, it goes to the archive «Claimed / closed».

> **Note:** Reception gets a notification as soon as room attendants report something. Click it to open the item. Under «Not sorted» you see what still has to go into a box.

## Reporting a found item on the phone

For room attendants:

1. **Open the room.** Tap «Rooms» at the bottom, then tap the room.
2. **Report.** Tap «Report lost & found».
3. **Describe.** Write what it is (A). Under «Notes (optional)» you can write where it was.
4. **Take a photo.** Tap «Add photo» (B). The camera opens.
5. **Send.** Tap «Submit report» (C).

```screen
title: «Report lost & found» on a room attendant's phone
device: phone
url: /h/room/214
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">ML</span><div>Maria Lopez<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="ph-bd" style="gap:24px">
    <div class="row g12"><span class="back"><i data-i="chevron-left"></i></span><div><div class="t24 b">Room 214</div><span class="bdg s-dirty mt4">Dirty</span></div></div>
    <div class="col g12">
      <span class="btn red full xl">Report lost &amp; found</span>
      <span class="btn wine full xl">Report damage</span>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
  <div class="overlay sheet-o">
    <div class="modal sheet" style="background:#fafaf9;color:#1e293b;border-color:#e2e8f0">
      <div class="mh" style="border-color:#e2e8f0"><div class="mh-t" style="color:#1e293b">Report lost &amp; found</div><div class="mh-s" style="color:#64748b">Room 214</div></div>
      <div class="mb">
        <div class="field"><div class="lbl" style="color:#1e293b">Article / item name *</div><div class="inp" style="background:#fafaf9;color:#1e293b;border-color:#e2e8f0" data-pin="A" data-at="in">Black charging cable</div></div>
        <div class="field"><div class="lbl" style="color:#1e293b">Notes (optional)</div><div class="inp ta" style="background:#fafaf9;color:#1e293b;border-color:#e2e8f0">Was plugged into the socket next to the bed</div></div>
        <div class="field"><div class="lbl" style="color:#1e293b">Photo (optional)</div><div class="row"><span class="btn xl light" data-pin="B" data-at="r">Add photo</span></div></div>
      </div>
      <div class="mf"><span class="btn xl" data-pin="C" data-at="r">Submit report</span><span class="btn xl" style="background:transparent;color:#64748b;margin-left:28px">Cancel</span></div>
    </div>
  </div>
</div>
---
A: What you found. This field must be filled in.
B: Opens the camera. The photo helps reception recognise the item.
C: Sends the report to reception.
```

> **Tip:** You can only add a photo when you report the item. Nobody can add one later.

## Storing found items

For reception and housekeeping supervisors:

1. **Open the list.** Click «Lost & found», then the «Not sorted» tab (A).
2. **Store the item.** Put the item in a free box.
3. **Choose the box.** Next to the report, choose the same box under «Store in box…» (C). The item moves to «In storage».

```screen
title: Two new reports from room attendants
url: /r/lost
width: 1240
height: 520
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i>Arrival Check</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Chat</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Shift</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · Morning shift</div><div class="desk-c"><div><b>38</b><span>Arrivals</span></div><div><b>41</b><span>Departures</span></div><div><b>112</b><span>In house</span></div></div></div>
    <div class="pa-t">Service</div><div class="pa-s">Guest wishes and concerns</div>
    <div class="pl">
      <div class="pi">Service requests</div>
      <div class="pi">Breakfast wishes</div>
      <div class="pi">Loan items</div>
      <div class="pi on">Lost &amp; found</div>
      <div class="pi">Complaints</div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Lost &amp; found</div><div class="hd-s">Triage cleaner reports, manage storage boxes, and track items through to claim.</div></div>
    </header>
    <div class="bd">
      <div class="row g8" style="border-bottom:1px solid var(--bd)">
        <span data-pin="A" data-at="r" style="margin-right:36px;padding:9px 14px;border-radius:8px 8px 0 0;background:var(--act);color:#fff;font-size:14px;font-weight:500">Not sorted <span class="cnt" style="background:rgba(255,255,255,.2)">2</span></span>
        <span style="padding:9px 14px;border-radius:8px 8px 0 0;background:rgba(255,255,255,.05);color:var(--mu);font-size:14px;font-weight:500">In storage <span class="cnt">5</span></span>
        <span style="padding:9px 14px;border-radius:8px 8px 0 0;background:rgba(255,255,255,.05);color:var(--mu);font-size:14px;font-weight:500">Claimed / closed <span class="cnt">31</span></span>
      </div>
      <div class="row g8 mt12"><div class="inp ph" style="width:300px">Search description…</div><span class="btn" data-pin="D" data-at="r">+ Add item</span></div>
      <div class="card row g16 mt12" style="padding:14px">
        <div data-pin="B" data-at="in" style="width:84px;height:84px;flex:none;border-radius:6px;background:linear-gradient(135deg,#3a4556,#1f2937)"></div>
        <div class="grow"><div class="b">Black charging cable</div><div class="t12 mut mt4">Room 214 · Reported by Maria Lopez</div><div class="t12 mut mt4">Found: 13/12/2026, 10:42</div></div>
        <div class="inp sel" style="min-width:180px" data-pin="C" data-at="b">Store in box…</div>
      </div>
      <div class="card row g16 mt12" style="padding:14px">
        <div style="width:84px;height:84px;flex:none;border-radius:6px;background:rgba(0,0,0,.2);display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--mu)">No photo</div>
        <div class="grow"><div class="b">Reading glasses, brown case</div><div class="t12 mut mt4">Room 307 · Reported by Ana Petrovic</div><div class="t12 mut mt4">Found: 13/12/2026, 09:15</div></div>
        <div class="inp sel" style="min-width:180px">Store in box…</div>
      </div>
    </div>
  </main>
</div>
---
A: New reports that are not in a box yet.
B: Photo, description, room and who found the item.
C: Choose the box here.
D: Adds an item that was handed in directly at reception.
```

If a guest or a colleague brings something directly to reception, click «+ Add item» (D). Fill in the «Description», choose the «Storage box» straight away and take a photo if needed. With «Save item», the item is in storage at once.

## A guest asks about their item

1. **Find the item.** Open «In storage» and search for a word from the description, for example “cable”.
2. **Open the item.** Click the card. «Storage box» (A) shows where it is.
3. **Guest contacted.** When you have reached the guest, tick «Guest has been contacted» (C).
4. **Claimed.** When the guest collects the item, set the «Status» (B) to «Claimed».

```screen
title: A stored item
url: /r/lost
width: 1040
height: 525
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service</div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
  </nav>
  <main class="mn"><header class="hd"><div><div class="hd-t">Lost &amp; found</div></div></header><div class="bd"></div></main>
  <div class="overlay" style="align-items:flex-start;padding-top:20px">
    <div class="modal" style="width:672px">
      <div class="mh row between top"><div><div class="mh-t">Lost &amp; found item</div><div class="mh-s t12">Status: Stored</div></div><span class="t14 mut">Close</span></div>
      <div class="row g24 top" style="padding:20px">
        <div style="width:220px;height:220px;flex:none;border-radius:12px;background:linear-gradient(135deg,#3a4556,#1f2937)"></div>
        <div class="col g16 grow">
          <div><div class="flbl">Description</div><div class="t14 mt4">Black charging cable<br><br>Was plugged into the socket next to the bed</div></div>
          <div class="grid2" style="gap:12px">
            <div><div class="flbl">Found</div><div class="t14 mt4">13/12/2026, 10:42</div></div>
            <div><div class="flbl">Stored</div><div class="t14 mt4">13/12/2026, 11:05</div></div>
            <div><div class="flbl">Room</div><div class="t14 mt4">Room 214</div></div>
            <div><div class="flbl">Reported by</div><div class="t14 mt4">Maria Lopez</div></div>
          </div>
          <div><div class="flbl">Storage box</div><div class="row g12 mt4"><div class="inp sel sm" style="width:140px" data-pin="A" data-at="r">Box B2</div><span class="t12 mut" style="margin-left:36px">Currently in B2</span></div></div>
          <div><div class="flbl">Status</div><div class="row mt4"><div class="inp sel sm" style="width:140px" data-pin="B" data-at="r">Stored</div></div></div>
          <div class="row"><span class="chk" data-pin="C" data-at="r">Guest has been contacted</span></div>
        </div>
      </div>
    </div>
  </div>
</div>
---
A: Which box the item is in.
B: «Claimed» as soon as the guest has the item.
C: Notes that the guest knows.
```

| Status | Meaning |
| --- | --- |
| Found | Reported, but not in a box yet. Listed under «Not sorted». |
| Stored | In a box. Listed under «In storage». |
| Claimed | The guest has the item. It is in the archive. |
| Closed | The case is finished, but the guest did not collect the item. It is in the archive. |

## If something goes wrong

| Problem | What you do |
| --- | --- |
| «Submit report» on the phone does nothing. | Fill in «Article / item name». If it still does not work, tell your supervisor. |
| In the «Status» field, «Stored» is grey. | Choose a «Storage box» first. |
| The search does not find the item. | The search only looks at the description. Try another word or look in the other tabs. |
| “Failed to upload photo”. | Try again. You can also save without a photo, but you cannot add one later. |
| The item is in a different box. | Open it and choose the right box under «Storage box». |

## Frequently asked questions

### Is the guest informed automatically?

No. You contact the guest yourself. The tick only records that it happened and when.

### Can I delete a found item?

No. Set it to «Closed». Then it disappears from storage.

### An item was set to «Claimed» by mistake. What now?

Open it in the archive and set the «Status» back to «Stored». It is then in storage again.
