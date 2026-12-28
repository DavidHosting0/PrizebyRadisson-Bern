/*
 * Photo view of the chat. Close: click or tap beside the photo, the button, Esc, or pull the photo up or down.
 * Zoom: left click or wheel on the PC, two fingers or a double tap on the phone; a zoomed photo can be moved.
 * Works on the DOM directly, because the photo follows the finger on every frame.
 * The browser extension shows the same view (apps/prize-panel-extension/src/photos).
 */
import './photo-view.css';

const MAX = 5;
const STEP = 2.5;
const CALM_EASE = 'cubic-bezier(.2,.8,.2,1)';

export type PhotoViewItem = { src: string; video: boolean };
export type PhotoViewOptions = {
  items: PhotoViewItem[];
  index: number;
  /** The small picture the view was opened from; the photo grows out of it and shrinks back into it. */
  from?: HTMLElement | null;
  title: string;
  sub?: string;
  alt: string;
  labels: { close: string; prev: string; next: string };
  onClose: () => void;
};

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, html = ''): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  n.className = cls;
  n.innerHTML = html;
  if (n instanceof HTMLButtonElement) n.type = 'button';
  return n;
}

const arrow = (d: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

function media(item: PhotoViewItem, cls: string, alt: string): HTMLImageElement | HTMLVideoElement {
  if (item.video) {
    const v = make('video', cls);
    v.src = item.src;
    v.playsInline = true;
    v.ariaLabel = alt;
    return v;
  }
  const i = make('img', cls);
  i.src = item.src;
  i.alt = alt;
  i.draggable = false;
  return i;
}

/** Opens the view. `badge` is an empty place in its bar for the avatar; `destroy` removes it at once. */
export function openPhotoView({ items, index, from, title, sub = '', alt, labels, onClose }: PhotoViewOptions) {
  const root = make('div', 'pv');
  const stage = make('div', 'pv-stage');
  const bar = make('div', 'pv-bar');
  const badge = make('span', 'pv-badge');
  const name = make('b', '');
  const note = make('small', '');
  const info = make('span', 'pv-info');
  const shut = make('button', 'pv-close');
  const more = make('div', 'pv-more');
  const multi = items.length > 1;
  const group = from?.closest('[data-photos]');
  const small = (i: number) => (group ? group.querySelectorAll<HTMLElement>('[data-photo]')[i] : i === index0 ? from : null) ?? null;
  const index0 = index;
  const others = ([...document.body.children] as HTMLElement[]).filter((n) => !n.inert);
  const overflow = document.body.style.overflow;
  let img = media(items[index]!, 'pv-img', alt);
  let video = false;

  root.role = 'dialog';
  root.ariaModal = 'true';
  root.ariaLabel = title || alt;
  name.textContent = title;
  shut.textContent = labels.close;
  info.append(name, note);
  bar.append(badge, info, shut);
  stage.append(img);
  root.append(stage);
  if (multi) {
    root.classList.add('has-more');
    items.forEach((p, i) => {
      const b = make('button', p.video ? 'is-video' : '');
      b.ariaLabel = `${alt} ${i + 1}`;
      b.append(media(p, '', ''));
      b.onclick = () => show(i);
      more.append(b);
    });
    const prev = make('button', 'pv-step is-prev', arrow('M15 5l-7 7 7 7'));
    const next = make('button', 'pv-step is-next', arrow('M9 5l7 7-7 7'));
    prev.ariaLabel = labels.prev;
    next.ariaLabel = labels.next;
    prev.onclick = () => go(-1);
    next.onclick = () => go(1);
    root.append(prev, next, more);
  }
  root.append(bar);
  document.body.append(root);
  document.body.style.overflow = 'hidden';
  others.forEach((n) => { n.inert = true; });

  // --- position: z = zoom, x/y = shift from the resting place
  let z = 1, x = 0, y = 0, closing = false, gone = false;
  const base = () => ({ cx: img.offsetLeft + img.offsetWidth / 2, cy: img.offsetTop + img.offsetHeight / 2, w: img.offsetWidth, h: img.offsetHeight });
  function put([nz, nx, ny]: number[], moving = false) {
    z = nz!; x = nx!; y = ny!;
    img.classList.toggle('is-moving', moving);
    img.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    img.style.setProperty('--z', String(Math.max(z, 1)));
    root.classList.toggle('is-zoomed', z > 1.02);
  }
  // keep the photo on the screen; the lower edge may be pulled above the bar
  function hold([nz, nx, ny]: number[]): number[] {
    if (nz! <= 1) return [1, 0, 0];
    const b = base(), w = (b.w * nz!) / 2, h = (b.h * nz!) / 2, W = innerWidth, H = innerHeight - 96;
    const side = (c: number, half: number, size: number, s: number) =>
      half * 2 <= size ? 0 : Math.min(half - c, Math.max(size - half - c, s));
    return [nz!, side(b.cx, w, W, nx!), side(b.cy, h, H, ny!)];
  }
  function about(nz: number, px: number, py: number) { // the point under the finger or the mouse stays where it is
    const b = base(), k = nz / z;
    return [nz, px - b.cx - (px - b.cx - x) * k, py - b.cy - (py - b.cy - y) * k];
  }
  const toggle = (px: number, py: number) => put(z > 1.02 ? [1, 0, 0] : hold(about(STEP, px, py)));
  const fade = (v: number) => root.style.setProperty('--fade', String(v));

  function show(i: number, dir = Math.sign(i - index)) {
    index = i;
    const item = items[i]!;
    const next = media(item, 'pv-img', alt);
    img.replaceWith(next);
    img = next;
    video = item.video;
    if (img instanceof HTMLVideoElement) { img.controls = true; img.autoplay = true; }
    root.classList.toggle('is-video', video);
    put([1, 0, 0], true);
    fade(1);
    note.textContent = [multi ? `${i + 1} / ${items.length}` : '', sub].filter(Boolean).join(' · ');
    [...more.children].forEach((b, n) => (n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    more.children[i]?.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (dir && !calm()) img.animate([{ translate: `${dir * 60}px 0`, opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 220, easing: CALM_EASE });
  }
  const go = (d: number) => { if (multi) show((index + d + items.length) % items.length, d); };

  function smallPlace() {
    const el = small(index);
    if (!el || !img.offsetWidth) return null;
    const r = el.getBoundingClientRect(), b = base(), s = Math.max(r.width / b.w, r.height / b.h);
    if (!r.width || r.bottom < 60 || r.top > innerHeight - 60) return null;
    return {
      transform: `translate(${r.x + r.width / 2 - b.cx}px, ${r.y + r.height / 2 - b.cy}px) scale(${s})`,
      clipPath: `inset(${(b.h - r.height / s) / 2}px ${(b.w - r.width / s) / 2}px round ${12 / s}px)`,
    };
  }
  function destroy() {
    if (gone) return;
    gone = true;
    root.remove();
    others.forEach((n) => { n.inert = false; });
    document.body.style.overflow = overflow;
    removeEventListener('keydown', keys, true);
    removeEventListener('resize', settle);
  }
  function close() {
    if (closing) return;
    closing = true;
    const target = smallPlace();
    const done = () => {
      if (gone) return;
      destroy();
      (from ?? small(index))?.focus({ preventScroll: true });
      onClose();
    };
    if (calm()) return done();
    root.style.pointerEvents = 'none';
    const o: KeyframeAnimationOptions = { duration: 200, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' };
    img.classList.add('is-moving');
    img.animate(target ? [{ transform: img.style.transform, clipPath: 'inset(0px 0px round 16px)' }, target] : [{ opacity: 1 }, { opacity: 0 }], o);
    for (const n of root.children) if (n !== stage) n.animate([{ opacity: 0 }, { opacity: 0 }], o);
    stage.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], o).finished.then(done, done);
    root.classList.add('is-closing');
  }

  // --- fingers and mouse
  type Grip = { px: number; py: number; d: number; z: number; x: number; y: number; moved: boolean; axis: '' | 'x' | 'y'; onPhoto: boolean; pinch: boolean; vx: number; vy: number; lx: number; ly: number; lt: number };
  const down = new Map<number, { x: number; y: number }>();
  let grip: Grip | null = null;
  let lastTap: { t: number; x: number; y: number } | null = null;
  const spot = () => {
    const [a, b] = [...down.values()];
    return b ? { px: (a!.x + b.x) / 2, py: (a!.y + b.y) / 2, d: Math.hypot(a!.x - b.x, a!.y - b.y) } : { px: a!.x, py: a!.y, d: 0 };
  };
  const begin = (e: PointerEvent, moved: boolean, pinch = false) => {
    grip = { ...spot(), z, x, y, moved, axis: '', onPhoto: e.target === img, pinch, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: e.timeStamp };
  };
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (video && e.target === img)) return; // a video keeps its own controls
    e.preventDefault();
    shut.blur();
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.setPointerCapture(e.pointerId);
    begin(e, down.size > 1);
  });
  stage.addEventListener('pointermove', (e) => {
    const s = grip;
    if (!down.has(e.pointerId) || !s) return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const n = spot(), dx = n.px - s.px, dy = n.py - s.py;
    if (down.size > 1) {
      if (video) return;
      const nz = Math.min(MAX * 1.15, Math.max(0.6, (s.z * n.d) / (s.d || 1))), b = base(), k = nz / s.z;
      s.pinch = true;
      return put([nz, n.px - b.cx - (s.px - b.cx - s.x) * k, n.py - b.cy - (s.py - b.cy - s.y) * k], true);
    }
    if (!s.moved && Math.hypot(dx, dy) < 7) return;
    s.moved = true;
    const dt = Math.max(1, e.timeStamp - s.lt);
    s.vx = (e.clientX - s.lx) / dt; s.vy = (e.clientY - s.ly) / dt;
    s.lx = e.clientX; s.ly = e.clientY; s.lt = e.timeStamp;
    if (s.z > 1.02) return put(hold([s.z, s.x + dx, s.y + dy]), true);
    if (s.pinch || e.pointerType === 'mouse') return;
    s.axis ||= Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    if (s.axis === 'y') { put([1, 0, dy], true); fade(Math.max(0.25, 1 - Math.abs(dy) / 420)); } else if (multi) put([1, dx, 0], true);
  });
  const up = (e: PointerEvent) => {
    const s = grip;
    if (!down.delete(e.pointerId) || !s) return;
    if (down.size) return begin(e, true, s.pinch);
    const quick = e.type === 'pointerup';
    grip = null;
    if (z !== 1 || (s.moved && !s.axis)) {
      if (s.moved) return put(hold([Math.min(MAX, z < 1.08 ? 1 : z), x + s.vx * 130, y + s.vy * 130]));
    } else if (s.moved) {
      if (quick && s.axis === 'y' && (Math.abs(y) > 110 || Math.abs(s.vy) > 0.6)) return close();
      if (quick && s.axis === 'x' && multi && (Math.abs(x) > 70 || Math.abs(s.vx) > 0.5)) return go(x < 0 ? 1 : -1);
      fade(1);
      return put([1, 0, 0]);
    }
    if (!quick) return;
    if (!s.onPhoto) return close();
    if (e.pointerType === 'mouse') return toggle(e.clientX, e.clientY);
    if (lastTap && e.timeStamp - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
      lastTap = null;
      return toggle(e.clientX, e.clientY);
    }
    lastTap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  root.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (video) return;
    const nz = Math.min(MAX, Math.max(1, z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022))));
    put(hold(about(nz, e.clientX, e.clientY)), true);
  }, { passive: false });
  function keys(e: KeyboardEvent) {
    const act = { Escape: close, ArrowLeft: () => go(-1), ArrowRight: () => go(1) }[e.key];
    if (act) { e.preventDefault(); e.stopPropagation(); act(); return; }
    if (e.key !== 'Tab') return;
    // Tab stays inside the view
    const stops = [...root.querySelectorAll('button')].filter((b) => b.offsetWidth);
    const at = stops.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
  }
  const settle = () => put(hold([z, x, y]));
  addEventListener('keydown', keys, true);
  addEventListener('resize', settle);
  shut.onclick = close;

  show(index, 0);
  shut.focus({ preventScroll: true });
  if (img instanceof HTMLImageElement && !calm()) {
    const first = img;
    first.decode().catch(() => undefined).then(() => {
      if (closing || gone || img !== first) return;
      const start = smallPlace(), o: KeyframeAnimationOptions = { duration: 260, easing: CALM_EASE };
      if (start) first.animate([start, { transform: 'none', clipPath: 'inset(0px 0px round 16px)' }], o);
      for (const n of root.children) if (n !== stage) n.animate([{ opacity: 0 }, { opacity: 1 }], o);
    });
  }
  return { badge, destroy };
}
