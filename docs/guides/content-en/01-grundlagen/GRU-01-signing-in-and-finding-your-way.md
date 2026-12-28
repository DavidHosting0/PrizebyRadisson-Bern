---
code: GRU-01
title: Signing in and finding your way
subtitle: How to sign in to PrizeBern and find your way around on the computer, the tablet and the phone.
topic: grundlagen
audience: Reception, Housekeeping, Kitchen, Maintenance
where: prizebern.com
device: Computer, Tablet, Phone
version: 1.0
updated: 2026-12-28
keywords: sign in, log in, login, password, username, e-mail, sign out, log out, sidebar, areas, navigation, search, Ctrl+K, language, English, notifications, bell, profile photo, Profile & settings, Mobile view, Desktop view, install app, home screen, push
related: GRU-03, GST-01, GST-03
---

PrizeBern is the hotel's website for reception, housekeeping, kitchen and maintenance. You sign in with your e-mail address and go straight to your work area. This guide shows how to sign in and where to find things.

## In short

- You sign in on prizebern.com with your e-mail address and your password.
- On the computer, you choose an area in the left sidebar and then a page next to it.
- On the phone and the tablet, you change pages with the bar at the bottom.

## Where you use PrizeBern

PrizeBern runs in the browser. You do not need to install anything. How the pages look depends on the device:

| Device | Who mostly works with it | How you change pages |
| --- | --- | --- |
| Computer | Reception, supervisors | Left sidebar |
| Tablet | Kitchen | Bar at the bottom, in the middle |
| Phone | Housekeeping, maintenance | Bar at the bottom |

## Signing in

1. **Open the page.** Open prizebern.com in the browser. You see the sign-in page.
2. **Enter your e-mail address.** Type your e-mail address in the «Username» field (A).
3. **Enter your password.** Type your password in the «Password» field.
4. **Sign in.** Click «Sign in» (C). You land on the first page of your area.

```screen
title: The PrizeBern sign-in page
url: /login
width: 1100
height: 600
---
<div class="row" style="min-height:600px;align-items:stretch">
  <div style="width:44%;flex:none;padding:40px;display:flex;flex-direction:column;justify-content:space-between;background:linear-gradient(0deg,#1a2332 0%,rgba(26,35,50,.8) 45%,rgba(26,35,50,.45) 100%),linear-gradient(135deg,#6b7f99 0%,#3c4e66 45%,#25344a 100%)">
    <div class="ph-logo">prize<small>BY RADISSON</small></div>
    <div><div style="font-size:32px;font-weight:600;line-height:1.2;color:#fff">Prize by Radisson Bern</div><div class="t16 mut mt16" style="max-width:340px;line-height:1.5">Staff sign-in for housekeeping, reception, and operations.</div></div>
    <div class="t12 mut">Secure access for authorized personnel only.</div>
  </div>
  <div class="grow" style="background:var(--pn);display:flex;align-items:center;justify-content:center">
    <div style="width:400px">
      <div class="t13 b mut" style="letter-spacing:.14em;text-transform:uppercase">Beta</div>
      <div style="font-size:26px;font-weight:600;color:#fff;margin-top:24px">Sign in</div>
      <div class="t14 mut mt8">Welcome back</div>
      <div class="field" style="margin-top:32px"><span class="t14 mut">Username</span><div class="inp" data-pin="A" data-at="in" style="min-height:48px;background:rgba(255,255,255,.05)">lea.beispiel@example.com</div></div>
      <div class="field" style="margin-top:20px"><span class="t14 mut">Password</span><div class="inp" style="min-height:48px;background:rgba(255,255,255,.05);letter-spacing:.2em">••••••••</div></div>
      <div class="row between" style="margin-top:20px"><span class="chk on mut" data-pin="B" data-at="r">Remember username</span><span class="t14" style="color:rgba(148,163,184,.7)">Contact admin for access</span></div>
      <span class="btn full" data-pin="C" data-at="in" style="min-height:50px;margin-top:24px">Sign in</span>
      <div class="t12 mut" style="margin-top:24px;text-decoration:underline">App auf dem Handy installieren</div>
    </div>
  </div>
</div>
---
A: Your e-mail address goes here.
B: Remembers your e-mail address on this device.
C: Signs you in.
```

> **Tip:** With «Remember username» (B), your e-mail address is already in the field next time. PrizeBern does not remember your password.

## On the computer: the left sidebar

On the computer, reception and the supervisors work with the left sidebar. On the far left are the areas. Next to them are the pages of the area you have open.

```screen
title: The reception sidebar with the «Guests» area
url: /r/arrivals
cover: yes
width: 1200
height: 640
---
<div class="shell">
  <nav class="rail">
    <div class="logo"></div>
    <div class="ra"><i data-i="AreaIconStart"></i>Home</div>
    <div class="ra on" data-pin="A"><i data-i="AreaIconGuests"></i>Guests</div>
    <div class="ra"><i data-i="AreaIconArrivalCheck"></i><span style="text-align:center;line-height:1.15">Arrival<br>Check</span></div>
    <div class="ra"><i data-i="AreaIconService"></i>Service<span class="rb">3</span></div>
    <div class="ra"><i data-i="AreaIconRooms"></i>Rooms</div>
    <div class="ra"><i data-i="AreaIconInbox"></i>Puzzel<span class="rb">2</span></div>
    <div class="ra"><i data-i="AreaIconShift"></i>Shift</div>
    <div class="rail-foot"><span class="sq"><i data-i="IconBell"></i></span><span class="sq"><i data-i="IconSettings"></i></span><span class="sq" style="background:none"><i data-i="IconChevronLeft"></i></span></div>
  </nav>
  <aside class="panel" style="position:relative">
    <div class="desk"><div class="desk-d">Sat, Dec 12 · Morning shift</div><div class="desk-c"><div><b>8</b><span>Arrivals</span></div><div><b>11</b><span>Departures</span></div><div><b>64</b><span>In house</span></div></div></div>
    <div class="pa-t">Guests</div><div class="pa-s">Arrivals, stays and bookings</div>
    <div class="pl" data-pin="C" data-at="r"><div class="pi on">Arrivals <span class="cnt">8</span></div><div class="pi">Room suggestions</div><div class="pi">In house <span class="cnt">64</span></div><div class="pi">Reservations</div></div>
    <div class="pu"><div class="pu-n">Lea Beispiel</div><div class="pu-e">lea.beispiel@example.com</div><div class="pu-o"><span data-pin="E" data-at="r">Sign out</span></div></div>
    <span data-pin="B" data-at="c" style="position:absolute;left:236px;top:46px"></span>
    <span data-pin="D" data-at="c" style="position:absolute;left:26px;top:520px"></span>
  </aside>
  <main class="mn">
    <header class="hd">
      <div style="padding-left:40px"><div class="hd-t">Arrivals</div><div class="hd-s">Last synced 07:42:10</div></div>
      <div class="row g8"><span class="btn out mut sm"><i data-i="IconSearch"></i></span><span class="lang">EN</span><span class="btn out mut sm">Mobile view</span><span class="btn">Sync now</span></div>
    </header>
    <div class="bd" style="padding-left:64px">
      <div class="row g12"><div class="card" style="min-width:120px;padding:12px 16px"><div class="flbl">Arrivals</div><div class="t24 b white mt4">8</div></div><div class="card" style="min-width:120px;padding:12px 16px"><div class="flbl">In list</div><div class="t24 b white mt4">8</div></div></div>
      <div class="card flush mt24">
        <div style="padding:12px 16px;border-bottom:1px solid var(--bd6)"><div class="inp ph" style="min-height:40px">Guest, res. no., room…</div></div>
        <table class="tbl">
          <thead><tr><th>Guest</th><th>Res.</th><th>Room</th><th>Arr. / Dep.</th><th>Type</th></tr></thead>
          <tbody>
            <tr><td>Anna Keller</td><td>0178123401</td><td style="color:#fff">208</td><td>2026-12-12 → 2026-12-14</td><td>Standard</td></tr>
            <tr><td>Emma Fischer</td><td>0178123402</td><td style="color:#fff">315</td><td>2026-12-12 → 2026-12-13</td><td>Standard</td></tr>
            <tr><td>Jonas Weber</td><td>0178123403</td><td style="color:#fff">—</td><td>2026-12-12 → 2026-12-15</td><td>Corner</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </main>
</div>
---
A: The areas. A red number means: something is waiting here.
B: Date, shift and today's numbers. Click a number to open the list.
C: The pages of the open area.
D: Notifications and «Profile & settings».
E: Signs you out.
```

How to work with the bar:

- **Choose an area.** Click an area on the left (A). PrizeBern opens the page you last had open there.
- **Choose a page.** Click a page next to it (C). The light row is the page you are looking at.
- **Make more space.** The arrow at the bottom left hides the page list and shows it again.
- **Sign out.** Click «Sign out» at the bottom, under your name (E).

You only see the areas you need for your work. For reception, these are for example:

| Area | What you find there |
| --- | --- |
| «Home» | Today's overview and what is happening in Bern |
| «Guests» | Arrivals, guests in house and reservations (see GST-01) |
| «Arrival Check» | Checking reservations before arrival (see GST-02) |
| «Service» | Guest wishes and concerns |
| «Rooms» | Room status, floor plan and damage |
| «Chat» and «Puzzel» | Team chat and guest e-mails |
| «Shift» and «Guides» | Handover, tasks, roster and guides |
| {orange} «Backup» | Only appears when EMMA is down (see GST-05) |

The supervisors have the same bar with the areas «Home», «Chat», «Board», «Cleaning», «Rooms», «Service», «Team» and «Standards».

## At the top of every page

At the top right of every page you find the same buttons.

```screen
title: The buttons at the top right
url: /r/arrivals
width: 1000
height: 124
---
<header class="hd" style="height:84px">
  <div><div class="hd-t">Arrivals</div><div class="hd-s">Last synced 07:42:10</div></div>
  <div class="row g16"><span class="btn out mut sm" data-pin="A" data-at="l"><i data-i="IconSearch"></i></span><span class="lang" data-pin="B" data-at="b">EN</span><span class="btn out mut sm" data-pin="C" data-at="b">Mobile view</span><span class="btn">Sync now</span></div>
</header>
---
A: Searches for guests, rooms and pages.
B: Changes the language.
C: Shows PrizeBern like on the phone.
```

- **Search (A).** Finds guests, rooms and pages. It is faster with **Ctrl + K**.
- **Language (B).** There are seven languages, including German and English.
- **«Mobile view» (C).** Shows the pages like on the phone. «Desktop view» takes you back.

At the bottom left of the bar there are two more buttons:

- **Bell.** Your notifications, for example new requests or messages in the chat.
- **Gear.** Opens «Profile & settings» for your profile photo and the Chrome extension (see GST-03).

## On the phone and the tablet

Housekeeping, maintenance and kitchen mostly work on the phone or the tablet. At the top you see your name, the bell and the language. At the bottom you change pages with the buttons.

```screen
title: PrizeBern on the phone in housekeeping
device: phone
url: /h
---
<div class="ph-app">
  <div class="ph-hd"><div><div class="ph-logo">prize<small>BY RADISSON</small></div><div class="ph-user">Mira Muster</div></div><div class="row g8"><span class="sq" data-pin="A" data-at="l"><i data-i="IconBell"></i></span><span class="lang" data-pin="B" data-at="b">EN</span></div></div>
  <div class="ph-bd">
    <div class="sh">My rooms</div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b white">Room 204</div><div class="t12 mut">Floor 2</div></div><span class="bdg s-dirty">Dirty</span></div>
      <div class="row g4 mt8"><span class="chip redd">Departure today</span><span class="chip green">Checked out</span></div>
      <div class="t14 mut mt12">Tap to finish cleaning</div>
    </div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b white">Room 207</div><div class="t12 mut">Floor 2</div></div><span class="bdg s-dirty">Dirty</span></div>
      <div class="t14 mut mt12">Tap to finish cleaning</div>
    </div>
    <div class="sh mt8">Restants</div>
    <div class="card">
      <div class="row between top"><div><div class="t18 b white">Room 311</div><div class="t12 mut">Floor 3</div></div><span class="btn xl">Done</span></div>
    </div>
  </div>
  <div class="tabbar"><div class="tb on" data-pin="C" data-at="t"><i data-i="IconRooms"></i>Rooms</div><div class="tb"><i data-i="IconRequests"></i>Requests</div><div class="tb"><i data-i="IconChat"></i>Chat</div></div>
</div>
---
A: Your notifications.
B: Changes the language.
C: The pages of your area.
```

Which buttons you see at the bottom depends on your work:

| Work | Buttons at the bottom |
| --- | --- |
| Housekeeping | «Rooms», «Requests», «Chat» |
| Maintenance | «Maintenance», «Rooms», «Rack», «Chat» |
| Kitchen | «Breakfast», «Forecast», «Chat». The bar is in the middle because the kitchen works with the tablet. |
| Reception with «Mobile view» | «Requests», «Rooms», «Chat», «Lost & found». «Desktop view» is at the top. |

## The bell

The number on the bell shows how many notifications you have not read yet. Click the bell to open the list.

- **«Tasks».** Requests, damage reports, found items and announcements.
- **«Chat».** Messages from the team chat.

Click a notification and PrizeBern jumps straight to the entry and highlights it for a moment. After 30 days, a notification disappears from the bell by itself.

## Getting the app on your phone

On the phone you can put PrizeBern on the home screen like an app. Then it opens without the browser bar, and you get notifications with sound.

- **iPhone.** Open prizebern.com in Safari and sign in. Tap «Share» (square with an arrow) and then «Add to Home Screen».
- **Android.** Open prizebern.com in Chrome. Tap «Install now» in the banner, or «Install app» in the ⋮ menu.

After that, a banner with «Enable notifications» appears at the top. Tap it and allow the notifications. Use ✕ to close the banner. If notifications are still off after a week, it comes back.

> **Note:** On the iPhone, sounds only come if you open PrizeBern from the home screen and allow the notifications there.

You can also find these steps on the sign-in page under «App auf dem Handy installieren». This page is only in German.

## If something goes wrong

| Problem | What you do |
| --- | --- |
| “Login failed. Check username and password.” | Check the e-mail address and whether Caps Lock is on. If it still does not work, ask an admin for a new password. |
| A message that the API cannot be reached. | Check the internet connection and reload the page. If the message stays, tell an admin. |
| The page shows only “Loading…” for a long time. | Reload the page. If that does not help, close the browser and open prizebern.com again. |
| An area or a page is missing. | You only see what you need for your work. If something is missing, ask your manager or an admin. |
| You get no notifications on the phone. | Put PrizeBern on the home screen as an app and allow the notifications there. If they are blocked, the banner at the top tells you where to allow them. |

## Frequently asked questions

### I forgot my password. What now?

An admin sets a new password for you. You cannot reset it yourself.

### Is my username my e-mail address?

Yes. In the «Username» field you type the e-mail address the admin used to create your account.

### Can I tick «Remember username» on a shared computer?

Yes. PrizeBern only remembers the e-mail address, not the password. Still, sign out when you leave the computer.

### Why does a click on «Guests» not always open the first page?

PrizeBern remembers which page you last had open in each area and opens that page again.

### Where do I change the language?

On the computer, use the language button at the top right, for example «EN». On the phone and the tablet, it is at the top right next to the bell.
