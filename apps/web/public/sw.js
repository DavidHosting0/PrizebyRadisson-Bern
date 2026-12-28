const CACHE = 'hk-shell-v4';
const SHELL = ['/manifest.json', '/icons/app-180.png', '/icons/app-192.png', '/icons/app-512.png'];

/** Where the API is; components/ServiceWorkerRegister.tsx passes it on. */
const API = new URL(self.location.href).searchParams.get('api') || '/api/v1';
/** The iPhone shows title and text only: no pictures, no buttons, and every message on its own. */
const RICH = 'actions' in Notification.prototype;
/** In a cellar with bad reception, a message without its photo is better than a late one. */
const PICTURE_WAIT_MS = 5000;
/** Chat messages in one notification. */
const MAX_LINES = 5;
const BADGE = '/icons/notifications/badge.png';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io')) {
    return;
  }
  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(fetch(event.request));
});

// ─── Pictures ────────────────────────────────────────────────────────────────

/** A request with the token of the push. A push has no login of its own. */
function call(path, token, init) {
  return fetch(API + path, { ...init, headers: { ...init?.headers, Authorization: `Push ${token}` } });
}

async function loadPicture(path, token, width) {
  if (!path) return null;
  try {
    const res = await call(path, token, { signal: AbortSignal.timeout(PICTURE_WAIT_MS) });
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob(), { resizeWidth: width, resizeQuality: 'medium' });
  } catch {
    return null;
  }
}

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Fills the box with the middle of the picture. */
function drawCover(ctx, picture, x, y, width, height) {
  const scale = Math.max(width / picture.width, height / picture.height);
  const w = width / scale;
  const h = height / scale;
  ctx.drawImage(picture, (picture.width - w) / 2, (picture.height - h) / 2, w, h, x, y, width, height);
}

function circle(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
}

function drawText(ctx, text, x, y, font, color) {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

/** Profile picture or initials. */
function drawFace(ctx, person, face, x, y, radius) {
  ctx.save();
  circle(ctx, x, y, radius);
  ctx.clip();
  if (face) {
    drawCover(ctx, face, x - radius, y - radius, 2 * radius, 2 * radius);
  } else {
    ctx.fillStyle = person.background;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
    drawText(ctx, person.initials, x, y + radius * 0.04, `600 ${Math.round(radius * 0.76)}px sans-serif`, person.color);
  }
  ctx.restore();
}

/** A gap around the small circle in the corner, in any colour behind it. */
function cutCorner(ctx, x, y, radius) {
  ctx.globalCompositeOperation = 'destination-out';
  circle(ctx, x, y, radius);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

/** The person, with a pink @ when they mean the reader, or the photo with the person in its corner. */
async function makeIcon(person, face, photo) {
  const canvas = new OffscreenCanvas(192, 192);
  const ctx = canvas.getContext('2d');
  if (photo && !person?.mention) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, 176, 176, 40);
    ctx.clip();
    drawCover(ctx, photo, 0, 0, 176, 176);
    ctx.restore();
    if (person) {
      cutCorner(ctx, 146, 146, 46);
      drawFace(ctx, person, face, 146, 146, 40);
    }
  } else {
    drawFace(ctx, person, face, 88, 88, 88);
    if (person.mention) {
      cutCorner(ctx, 148, 148, 44);
      circle(ctx, 148, 148, 37);
      ctx.fillStyle = '#E62E8A';
      ctx.fill();
      drawText(ctx, '@', 148, 146, '700 46px sans-serif', '#fff');
    }
  }
  return toDataUrl(await canvas.convertToBlob({ type: 'image/png' }));
}

/** Android shows a large picture twice as wide as high. */
async function makeImage(photo) {
  const canvas = new OffscreenCanvas(1024, 512);
  drawCover(canvas.getContext('2d'), photo, 0, 0, 1024, 512);
  return toDataUrl(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 }));
}

async function makePictures({ person, photo: photoPath, token }) {
  if (!person && !photoPath) return {};
  const [face, photo] = await Promise.all([
    loadPicture(person?.picture, token, 192),
    loadPicture(photoPath, token, 1024),
  ]);
  if (!person && !photo) return {};
  return { icon: await makeIcon(person, face, photo), ...(photo ? { image: await makeImage(photo) } : {}) };
}

// ─── Messages ────────────────────────────────────────────────────────────────

/** Two chat messages at the same moment must not both take the place of the one before them. */
let queue = Promise.resolve();
function oneByOne(job) {
  queue = queue.then(job, job);
  return queue;
}

/** Ordinary chat messages that nobody has looked at yet become one, the newest at the top. */
async function joinChat(data, options) {
  const { title: groupTitle, author } = data.group;
  const [before] = await self.registration.getNotifications({ tag: options.tag });
  const { count = 0, lines = [], mixed = false } = before?.data?.group ?? {};
  const group = {
    count: count + 1,
    lines: [{ author, body: data.body }, ...lines].slice(0, MAX_LINES),
    // Stays, also when the lines of the others no longer fit in.
    mixed: mixed || lines.some((line) => line.author !== author),
  };
  options.data.group = group;
  if (!group.mixed) {
    // The title names the person already.
    options.body = group.lines.map((line) => line.body).join('\n');
    return data.title;
  }
  options.body = group.lines.map((line) => `${line.author}: ${line.body}`).join('\n');
  options.icon = data.icon;
  delete options.image;
  // Nobody could tell which message an answer belongs to.
  delete options.actions;
  return groupTitle.replace('{count}', group.count);
}

async function showPush(data) {
  // silent: false → OS plays the default notification sound (iOS/Android).
  // Custom sound files are not reliably supported for Web Push.
  const options = {
    body: data.body,
    icon: data.icon,
    // Status bar on Android: only the shape counts, so it has to be a cut-out.
    badge: BADGE,
    data: { id: data.id, linkPath: data.linkPath, token: data.token, buttons: data.buttons },
    tag: data.tag,
    renotify: true,
    silent: false,
    vibrate: [200, 100, 200],
    requireInteraction: false,
  };
  if (!RICH) return self.registration.showNotification(data.title, options);

  Object.assign(options, await makePictures(data).catch(() => ({})));
  options.actions = (data.buttons ?? []).map(({ action, title, placeholder }) => ({
    action,
    title,
    ...(placeholder ? { type: 'text', placeholder } : {}),
  }));
  return oneByOne(async () => {
    const title = data.group ? await joinChat(data, options) : data.title;
    return self.registration.showNotification(title, options);
  });
}

self.addEventListener('push', (event) => {
  let data = { title: 'PrizeBern', body: '', linkPath: '/', tag: 'housekeeping', icon: '/icons/app-192.png' };
  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch {
    /* use defaults */
  }

  const { title, body, tag, linkPath } = data;
  event.waitUntil(
    Promise.all([
      // Every push has to show something, otherwise the iPhone stops them.
      showPush(data).catch(() => self.registration.showNotification(title, { body, tag, data: { linkPath } })),
      typeof data.unread === 'number' && navigator.setAppBadge?.(data.unread).catch(() => undefined),
    ]),
  );
});

// ─── Taps ────────────────────────────────────────────────────────────────────

async function openPage(linkPath) {
  const url = new URL(linkPath, self.location.origin).href;
  const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clientList) {
    if ('focus' in client) {
      client.navigate(url);
      return client.focus();
    }
  }
  return self.clients.openWindow?.(url);
}

/** Sends what the button stands for and says what became of it. */
async function press({ title, body, icon, tag, data }, button, reply) {
  const res = await call(button.path, data.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reply ? { ...button.body, body: reply } : (button.body ?? {})),
  }).catch(() => null);
  if (res?.ok && !button.done) return;

  const [newTitle, newBody] = res?.ok
    ? [button.done, body]
    : reply
      ? [button.failed, reply]
      : [title, (res?.status === 409 && button.gone) || button.failed];
  const { id, linkPath } = data;
  await self.registration.showNotification(newTitle, {
    body: newBody,
    icon,
    badge: BADGE,
    tag,
    silent: true,
    data: { id, linkPath },
  });
}

self.addEventListener('notificationclick', (event) => {
  const { notification, action, reply } = event;
  notification.close();
  const button = notification.data?.buttons?.find((b) => b.action === action);
  // A device without a text field in its messages opens the chat instead.
  const canPress = button && (!button.placeholder || reply);
  event.waitUntil(
    canPress ? press(notification, button, reply) : openPage(notification.data?.linkPath ?? '/'),
  );
});
