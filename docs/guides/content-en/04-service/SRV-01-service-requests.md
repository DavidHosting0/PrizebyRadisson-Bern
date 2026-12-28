---
code: SRV-01
title: Service requests
subtitle: A guest wants towels, a pillow or a baby cot. You create the request, the room attendants get it on their phones and report when it is done.
topic: service
audience: Reception, Room attendants, Housekeeping
where: Left sidebar › «Service» › «Service requests»
device: Computer, Phone for room attendants
version: 1.0
updated: 2026-12-29
keywords: service request, request, guest request, guest wish, extra pillow, extra towels, blanket, baby cot, cot, crib, room cleaning, priority, urgent, escalate, cancel, claim, mark as done, room attendant, phone, notification
related: GRU-01, ZIM-03, SRV-05
---

When a guest wants something for the room, you create a service request. All room attendants and housekeeping supervisors get it on their phones right away. In the list you see who has claimed it and whether it is done.

## In short

- A request only needs a room, the wish and the priority.
- Room attendants claim it on their phones and mark it as done.
- Done and cancelled requests disappear from your list.

## How a request works

- **You create it.** Room, wish and priority: that is all it needs.
- **Room attendants are notified.** All room attendants and housekeeping supervisors get a message on their phones, even on a day off.
- **Someone claims it.** From then on, the list shows who is taking care of it. If nobody claims an «Urgent» request, the housekeeping supervisors are reminded after five minutes.
- **It gets done.** The room attendant marks it as done. You get a message, and the request disappears from your list.

## Creating a request

1. **Open the form.** Click «+ New request» at the top right.
2. **Choose the room.** Type the room number (A). Or click the floor and then the room.
3. **Choose wish and priority.** Under «What is needed?», click the wish (B). Only use «Urgent» (C) if it must happen right away.
4. **Create.** Add a note if needed and click «Create request» (D).

```screen
title: A new request for room 208
url: /r/requests
width: 1120
height: 700
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i>Arrival Check</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service<b class="rb">3</b></div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Chat</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Shift</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · Morning shift</div><div class="desk-c"><div><b>38</b><span>Arrivals</span></div><div><b>41</b><span>Departures</span></div><div><b>112</b><span>In house</span></div></div></div>
    <div class="pa-t">Service</div><div class="pa-s">Guest wishes and concerns</div>
    <div class="pl">
      <div class="pi on">Service requests <span class="cnt blue">3</span></div>
      <div class="pi">Breakfast wishes</div>
      <div class="pi">Loan items</div>
      <div class="pi">Lost &amp; found</div>
      <div class="pi">Complaints</div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Service requests</div><div class="hd-s">Create, track, and manage guest requests</div></div>
      <span class="btn">+ New request</span>
    </header>
    <div class="bd"><div class="card" style="height:300px"></div></div>
  </main>
  <div class="overlay" style="align-items:flex-start;padding-top:24px">
    <div class="modal" style="width:500px">
      <div class="mh"><div class="mh-t">New service request</div><div class="mh-s">Goes to housekeeping and the chat</div></div>
      <div class="mb">
        <div class="field"><div class="lbl">Room</div><div class="inp focus" data-pin="A" data-at="in">208</div><div class="floors"><i>Floor</i><span>−1</span><span>0</span><span>1</span><span class="on">2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span></div></div>
        <div class="field"><div class="lbl">What is needed?</div><div class="picks free" data-pin="B" data-at="r"><span>Extra Blanket</span><span class="on">Extra Pillow</span><span>Extra Towels</span><span>Room Cleaning</span><span>Other</span></div></div>
        <div class="field"><div class="lbl">Priority</div><div class="picks two" data-pin="C" data-at="r"><span class="on">Normal</span><span>Urgent</span></div></div>
        <div class="field"><div class="lbl">Notes (optional)</div><div class="inp ta">Two pillows, please, by 6 pm</div></div>
      </div>
      <div class="mf"><span class="btn out">Cancel</span><span class="btn" style="flex:1" data-pin="D" data-at="r">Create request</span></div>
    </div>
  </div>
</div>
---
A: Type the room number here.
B: What the guest wants.
C: «Urgent» for anything that must happen right away.
D: Creates the request.
```

> **Tip:** A green check mark appears behind the room number as soon as the room is found.

Then “Request created” appears, and all room attendants get a notification. Your note is part of it. PrizeBern translates it, so everyone reads it in their own language.

## Following up on requests

The list shows all requests that are not done yet. The number next to «Service requests» in the left sidebar counts them. If one of them is urgent, the number turns red.

```screen
title: Three open requests, one of them urgent
url: /r/requests
width: 1240
height: 440
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i>Arrival Check</div>
    <div class="ra on"><i data-i="AreaIconService"></i>Service<b class="rb">3</b></div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Chat</div>
    <div class="ra"><i data-i="AreaIconShift"></i>Shift</div>
  </nav>
  <aside class="panel">
    <div class="desk"><div class="desk-d">Sun, Dec 13 · Morning shift</div><div class="desk-c"><div><b>38</b><span>Arrivals</span></div><div><b>41</b><span>Departures</span></div><div><b>112</b><span>In house</span></div></div></div>
    <div class="pa-t">Service</div><div class="pa-s">Guest wishes and concerns</div>
    <div class="pl">
      <div class="pi on">Service requests <span class="cnt red">3</span></div>
      <div class="pi">Breakfast wishes</div>
      <div class="pi">Loan items</div>
      <div class="pi">Lost &amp; found</div>
      <div class="pi">Complaints</div>
    </div>
  </aside>
  <main class="mn">
    <header class="hd">
      <div><div class="hd-t">Service requests</div><div class="hd-s">Create, track, and manage guest requests</div></div>
      <span class="btn">+ New request</span>
    </header>
    <div class="bd">
      <div class="card flush">
        <table class="tbl">
          <thead><tr><th>Room</th><th>Type</th><th>Priority</th><th>Status</th><th>Assigned</th><th class="r">Actions</th></tr></thead>
          <tbody>
            <tr><td>Room 412</td><td>Extra Towels</td><td><span class="bdg urgent dk">Urgent</span></td><td>Claimed</td><td data-pin="B" data-at="in">Maria L.</td><td class="r"><span class="btn txt" data-pin="D" data-at="l">Cancel</span></td></tr>
            <tr><td>Room 208</td><td>Extra Pillow<div style="width:fit-content;margin-top:8px;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,.05);color:#E2E8F0;font-size:12px">Two pillows, please, by 6 pm</div></td><td><span class="bdg normal dk">Normal</span></td><td data-pin="A" data-at="in">Open</td><td>—</td><td class="r"><span class="row g8 end"><span class="btn out sm" data-pin="C" data-at="b">Escalate</span><span class="btn txt">Cancel</span></span></td></tr>
            <tr><td>Room 315</td><td>Room Cleaning</td><td><span class="bdg normal dk">Normal</span></td><td>In progress</td><td>Ana P.</td><td class="r"><span class="btn txt">Cancel</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: How far the request has got.
B: Who has claimed it.
C: Makes a normal request urgent.
D: Cancels the request.
```

| Status | Meaning |
| --- | --- |
| Open | Nobody has claimed the request yet. |
| Claimed | A room attendant is taking care of it. |
| In progress | A housekeeping supervisor has marked it as started. |

> **Important:** «Cancel» does not ask you to confirm. The request disappears at once from the list and from the room attendants' phones. Whoever had already claimed it gets a message.

## Completing a request on the phone

For room attendants: new requests arrive as a notification on your phone and are listed under «Requests». If you tap the notification, PrizeBern jumps straight to the request and outlines it for a moment.

1. **Open the request.** Tap the notification or «Requests» at the bottom.
2. **Claim.** Tap «Claim» next to the request (A). It is now under «My active tasks».
3. **Complete.** Bring the guest what they asked for, then tap «Mark as done» (B).

```screen
title: The «Requests» page on a room attendant's phone
device: phone
url: /h/requests
height: 680
---
<div class="ph-app">
  <div class="fo-top"><span class="fo-sign"></span><div class="fo-top-user"><span class="fo-photo">ML</span><div>Maria Lopez<small>Cleaner</small></div></div><span class="fo-tool"><span class="flag en"></span></span><span class="fo-tool"><i data-i="DuoSun"></i></span><span class="fo-tool"><i data-i="DuoBell"></i></span></div>
  <div class="hk-lists">
    <div><div class="t20 b">Requests</div><div class="t14 mut mt4">Claim open work or complete what you started.</div></div>
    <div>
      <div class="hk-h">Open<span class="hk-count">1</span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile"><i data-i="DuoService"></i></span><div><div class="hk-title">Room 208</div><div class="hk-line">Extra Pillow</div></div><span class="hk-button is-main" data-pin="A" data-at="l">Claim</span><div class="hk-note">Two pillows, please, by 6 pm</div></div>
      </div>
    </div>
    <div>
      <div class="hk-h">My active tasks<span class="hk-count">1</span></div>
      <div class="hk-card">
        <div class="hk-row"><span class="hk-tile is-red"><i data-i="DuoService"></i></span><div><div class="hk-title">Room 412</div><div class="hk-line">Extra Towels</div><div class="hk-labels"><span class="hk-label is-red">Urgent</span></div></div><div class="hk-actions"><span class="hk-button is-main" data-pin="B" data-at="in">Mark as done</span></div></div>
      </div>
    </div>
  </div>
  <div class="fo-tabs"><div class="fo-tab"><i data-i="DuoRooms"></i>Rooms</div><div class="fo-tab on"><i data-i="DuoService"></i>Requests</div><div class="fo-tab"><i data-i="DuoChat"></i>Chat</div></div>
</div>
---
A: You claim the request. The others then no longer see it as open.
B: Tells reception that everything is done.
```

If a colleague claims the request before you, it is no longer open for you.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| There is a red message in the form. | The room or the wish is still missing there. Fill it in and click «Create request» again. |
| Under «What is needed?» it says “No request types”. | Tell an admin. They set up the request types. |
| A warning appears when you tap «Claim». | A colleague was faster. Reload the page. |
| A room attendant did not get a notification. | Tell the person directly. Notifications must be allowed on their phone (see GRU-01). |
| The request has the wrong room. | Click «Cancel» and create it again. |

## Frequently asked questions

### Can I change a request later?

Only the priority, with «Escalate». For anything else, cancel the request and create a new one.

### Where do I see completed requests?

Not in your list any more. Housekeeping supervisors see all requests, including completed ones, on their «Requests» page.

### Can reception claim a request?

No. Only room attendants and housekeeping supervisors can claim and complete requests.
