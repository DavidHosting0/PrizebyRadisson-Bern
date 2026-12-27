/**
 * Parking and breakfast buttons at the top right while EMMA's folio management is open.
 * A click opens a card with everything preset for the whole stay; its confirm button lies
 * on the button that opened it, so the usual case is two clicks without moving the mouse.
 *
 * Reading the reservation and booking happen in emma-folio-charges-page.ts (page world).
 */
import { intlLocale, type SupportedLocale } from '@housekeeping/shared';
import { getMessages, interpolate, loadExtensionLocale, watchExtensionLocale, type ExtensionMessages } from '../i18n';
import { escapeHtml } from '../lib/bt-emma-ui';
import {
  CHARGE_CONCEPT,
  CHARGE_MAX_COUNT,
  CHARGE_PRICES,
  breakfastDays,
  breakfastLines,
  clampCount,
  formatChf,
  freeSpotRight,
  linesTotal,
  parkingLines,
  stayNights,
  type AddChargesResult,
  type ChargeLine,
  type FolioReservation,
} from '../lib/emma-charges';
import { localTodayIso } from '../lib/emma-dates';
import { emmaShows, emmaZoom, onEmmaDisplayChange } from '../lib/emma-display';
import { EMMA_HOTEL_ID } from '../lib/emma-odata';
import { FC_CSS, FC_ICON, FC_KINDS, folioButtonHtml, type FcKind } from '../lib/fc-emma-ui';

const HOST_ID = 'prize-folio-charges';
const TICK_MS = 800;
const DONE_MS = 2500;
/** A double click on "Parking" must not confirm the card that opens under the mouse. */
const DOUBLE_CLICK_MS = 450;
/** The page script gives up after 60 s; this only covers a page script that is gone. */
const ANSWER_MS = 65_000;
const EDGE_PX = 12;
/** The buttons stay below the open PrizeBern panel, a card lies above it. */
const Z_BUTTONS = '2147483000';
const Z_CARD = '2147483647';

let msgs: ExtensionMessages = getMessages('de');
let intl = intlLocale('de');

/** 'edit' = can be changed and booked, 'busy' = EMMA is booking, 'closed' = only a message is left to read. */
type Phase = 'edit' | 'busy' | 'closed';

type Card = {
  kind: FcKind;
  reservation: FolioReservation;
  openedAt: number;
  phase: Phase;
  error: string | null;
  nights: number;
  /** null = whole stay */
  days: Set<string> | null;
  adults: number;
  children: number;
};

let host: HTMLElement | null = null;
let ui: HTMLElement | null = null;
let shown: FolioReservation | null = null;
let card: Card | null = null;
let doneTimer = 0;

/* ---------- Page script ---------- */

let requests = 0;

function askPage<T>(event: string, key: string, detail: Record<string, unknown>, timeoutMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    const requestId = `${Date.now()}-${(requests += 1)}`;
    const finish = (value: T | null) => {
      document.removeEventListener(`${event}-done`, onDone);
      window.clearTimeout(timer);
      resolve(value);
    };
    const onDone = (e: Event) => {
      const answer = (e as CustomEvent<Record<string, unknown>>).detail;
      if (answer?.requestId === requestId) finish((answer[key] as T | undefined) ?? null);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    document.addEventListener(`${event}-done`, onDone);
    document.dispatchEvent(new CustomEvent(event, { detail: { requestId, ...detail } }));
  });
}

async function readReservation(): Promise<FolioReservation | null> {
  const concepts = Object.values(CHARGE_CONCEPT);
  const found = await askPage<FolioReservation>('prize-folio-read', 'reservation', { concepts }, 1000);
  // Prices and charge codes are Bern's.
  return found?.hotelId === EMMA_HOTEL_ID ? found : null;
}

/* ---------- What will be booked ---------- */

function cardLines(c: Card): ChargeLine[] {
  const { arrival, departure } = c.reservation;
  if (c.kind === 'parking') return parkingLines(c.reservation, c.nights, localTodayIso());
  return breakfastLines(c.days ? [...c.days] : breakfastDays(arrival, departure), c.adults, c.children);
}

function dayLabel(iso: string, weekday = true): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(intl, {
    ...(weekday ? { weekday: 'short' } : {}),
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  });
}

function nightsLabel(n: number): string {
  return n === 1 ? msgs.emmaCharges.nightsOne : interpolate(msgs.emmaCharges.nights, { count: n });
}

/** Same charge already on a folio, so nobody books it twice without noticing. */
function alreadyBooked(c: Card): string | null {
  const perDay = new Map<string, number>();
  let total = 0;
  for (const b of c.reservation.booked) {
    if (b.concept !== CHARGE_CONCEPT[c.kind]) continue;
    total += b.quantity;
    if (b.date) perDay.set(b.date, (perDay.get(b.date) ?? 0) + b.quantity);
  }
  if (total <= 0) return null;
  const list =
    c.kind === 'parking'
      ? `${total}×`
      : [...perDay]
          .filter(([, n]) => n > 0)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([day, n]) => `${dayLabel(day, false)} (${n}×)`)
          .join(', ') || `${total}×`;
  return interpolate(msgs.emmaCharges.alreadyOnFolio, { list });
}

/* ---------- Card ---------- */

function pillHtml(action: string, label: string, pressed: boolean, extra = ''): string {
  return `<button type="button" class="pb-fc-pill" data-do="${action}" aria-pressed="${pressed}"${extra}>${escapeHtml(label)}</button>`;
}

function stepperHtml(name: 'nights' | 'adults' | 'children', value: number, text: string, label: string, min: number, wide = false): string {
  const t = msgs.emmaCharges;
  const button = (action: 'less' | 'more', off: boolean) =>
    `<button type="button" data-do="${action}" data-count="${name}" aria-label="${escapeHtml(interpolate(t[action], { what: label }))}"` +
    `${off ? ' disabled' : ''}>${action === 'less' ? FC_ICON.minus : FC_ICON.plus}</button>`;
  return (
    `<div class="pb-fc-step"${wide ? ' data-wide' : ''}>${button('less', value <= min)}` +
    `<output aria-live="polite">${escapeHtml(text)}</output>${button('more', value >= CHARGE_MAX_COUNT)}</div>`
  );
}

function parkingHtml(c: Card): string {
  const t = msgs.emmaCharges;
  const stay = Math.max(1, stayNights(c.reservation.arrival, c.reservation.departure));
  return (
    `<div class="pb-fc-line">${pillHtml('wholeStay', t.wholeStay, c.nights === stay)}` +
    `${stepperHtml('nights', c.nights, nightsLabel(c.nights), t.parking, 1, true)}</div>`
  );
}

function breakfastHtml(c: Card): string {
  const t = msgs.emmaCharges;
  const { arrival, departure, adults, children } = c.reservation;
  const days = breakfastDays(arrival, departure)
    .map((day) => pillHtml('day', dayLabel(day), c.days?.has(day) ?? false, ` data-day="${day}"${c.days ? '' : ' data-in'}`))
    .join('');
  const person = (name: 'adults' | 'children', label: string, price: number) =>
    `<div class="pb-fc-line"><span>${escapeHtml(label)} <span class="pb-fc-price">${formatChf(price)}</span></span>` +
    `${stepperHtml(name, c[name], String(c[name]), label, 0)}</div>`;
  return (
    `<div class="pb-fc-sec"><div class="pb-fc-line"><span class="pb-fc-label">${escapeHtml(t.days)}</span>` +
    `${pillHtml('wholeStay', t.wholeStay, c.days === null)}</div><div class="pb-fc-days">${days}</div></div>` +
    `<div class="pb-fc-sec"><div class="pb-fc-line"><span class="pb-fc-label">${escapeHtml(t.guests)}</span>` +
    `${pillHtml('allGuests', t.allGuests, c.adults === adults && c.children === children)}</div>` +
    person('adults', t.adults, CHARGE_PRICES.breakfastAdult) +
    person('children', t.children, CHARGE_PRICES.breakfastChild) +
    `</div>`
  );
}

function goHtml(c: Card): string {
  const t = msgs.emmaCharges;
  if (c.phase === 'busy') return escapeHtml(t.adding);
  return `${FC_ICON.plus}<span>${escapeHtml(t.add)} · ${formatChf(linesTotal(cardLines(c)))}</span>`;
}

function cardHtml(c: Card): string {
  const t = msgs.emmaCharges;
  const booked = c.error ? null : alreadyBooked(c);
  const number = c.reservation.reservationId.replace(/^0+/, '');
  return (
    `<div class="pb-fc-head"><div class="pb-fc-title"><b id="pb-fc-title">${escapeHtml(t[c.kind])}</b>` +
    `<span>${escapeHtml(t.folio)} · ${escapeHtml(number)}</span></div>` +
    `<button type="button" class="pb-fc-go" data-do="book"${c.phase !== 'edit' || cardLines(c).length === 0 ? ' disabled' : ''}>${goHtml(c)}</button></div>` +
    `<div class="pb-fc-body"><fieldset style="display:contents"${c.phase === 'edit' ? '' : ' disabled'}>` +
    `${c.kind === 'parking' ? parkingHtml(c) : breakfastHtml(c)}</fieldset>` +
    (booked ? `<p class="pb-fc-note">${escapeHtml(booked)}</p>` : '') +
    (c.error ? `<p class="pb-fc-error" role="alert">${escapeHtml(c.error)}</p>` : '') +
    `<button type="button" class="pb-fc-cancel" data-do="cancel"${c.phase === 'busy' ? ' disabled' : ''}>` +
    `${escapeHtml(c.phase === 'closed' ? t.close : t.cancel)}</button></div>`
  );
}

/** Redraws the open card. The keyboard focus stays on the same control unless `focus` names another. */
function paintCard(focus?: '.pb-fc-go' | '.pb-fc-cancel') {
  if (!ui || !host) return;
  host.style.zIndex = card ? Z_CARD : Z_BUTTONS;
  const root = ui.getRootNode() as ShadowRoot;
  const focused = root.activeElement as HTMLElement | null;
  const selector = focused?.dataset.do
    ? `[data-do="${focused.dataset.do}"]` +
      (focused.dataset.count ? `[data-count="${focused.dataset.count}"]` : '') +
      (focused.dataset.day ? `[data-day="${focused.dataset.day}"]` : '')
    : null;

  const scroll = ui.querySelector('.pb-fc-days')?.scrollTop ?? 0;
  ui.querySelector('.pb-fc-card')?.remove();
  if (!card) {
    delete ui.dataset.card;
    return;
  }
  ui.dataset.card = card.kind;
  const el = document.createElement('div');
  el.className = 'pb-fc-card';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-labelledby', 'pb-fc-title');
  el.innerHTML = cardHtml(card);
  ui.querySelector(`[data-slot="${card.kind}"]`)?.appendChild(el);
  const days = el.querySelector('.pb-fc-days');
  if (days) days.scrollTop = scroll;
  const target = focus ?? selector;
  if (target) el.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
}

function closeCard(returnFocus = false) {
  const kind = card?.kind;
  card = null;
  paintCard();
  if (returnFocus && kind) ui?.querySelector<HTMLElement>(`[data-open="${kind}"]`)?.focus({ preventScroll: true });
}

async function openCard(kind: FcKind) {
  // Read again: guests, dates or charges may have changed since the buttons were drawn.
  const reservation = await readReservation();
  if (!reservation?.canAdd) return;
  shown = reservation;
  card = {
    kind,
    reservation,
    openedAt: performance.now(),
    phase: 'edit',
    error: null,
    nights: clampCount(stayNights(reservation.arrival, reservation.departure), 1),
    days: null,
    adults: reservation.adults,
    children: reservation.children,
  };
  paintCard('.pb-fc-go');
}

function errorText(result: AddChargesResult | null): string {
  const t = msgs.emmaCharges;
  if (result?.error === 'reservation') return t.otherReservation;
  if (result?.error === 'rejected') return interpolate(t.rejected, { message: result.message ?? '' }).trim();
  return t.unknown;
}

function showDone(kind: FcKind) {
  const button = ui?.querySelector<HTMLButtonElement>(`[data-open="${kind}"]`);
  if (!button) return;
  button.dataset.done = '';
  button.disabled = true;
  button.innerHTML = `${FC_ICON.check}<span role="status">${escapeHtml(msgs.emmaCharges.added)}</span>`;
  window.clearTimeout(doneTimer);
  doneTimer = window.setTimeout(paintButtons, DONE_MS);
}

async function book(c: Card) {
  const lines = cardLines(c);
  if (c.phase !== 'edit' || lines.length === 0) return;
  c.phase = 'busy';
  c.error = null;
  paintCard();

  const { reservationId } = c.reservation;
  const result = await askPage<AddChargesResult>('prize-folio-add', 'result', { reservationId, lines }, ANSWER_MS);

  if (result && !result.error) {
    const expected = linesTotal(lines);
    if (result.amount === null || Math.abs(result.amount - expected) < 0.005) {
      closeCard();
      showDone(c.kind);
      return;
    }
    c.error = interpolate(msgs.emmaCharges.amountDiffers, {
      actual: formatChf(result.amount),
      expected: formatChf(expected),
    });
    c.phase = 'closed';
  } else {
    c.error = errorText(result);
    // Trying again is only safe when it is certain that nothing was booked.
    c.phase = result?.error === 'rejected' ? 'edit' : 'closed';
  }
  paintCard('.pb-fc-cancel');
}

function onClick(event: Event) {
  const button = (event.target as Element | null)?.closest<HTMLElement>('button');
  if (!button) return;
  if (button.dataset.open) {
    void openCard(button.dataset.open as FcKind);
    return;
  }
  const c = card;
  if (!c) return;
  const name = button.dataset.count as 'nights' | 'adults' | 'children' | undefined;
  switch (button.dataset.do) {
    case 'book':
      if (performance.now() - c.openedAt >= DOUBLE_CLICK_MS) void book(c);
      return;
    case 'cancel':
      closeCard(true);
      return;
    case 'wholeStay':
      c.days = null;
      c.nights = clampCount(stayNights(c.reservation.arrival, c.reservation.departure), 1);
      break;
    case 'allGuests':
      c.adults = c.reservation.adults;
      c.children = c.reservation.children;
      break;
    case 'day': {
      // From "whole stay" a click picks this one day; after that, days are added or removed.
      const day = button.dataset.day!;
      const days = c.days ?? new Set<string>();
      if (!days.delete(day)) days.add(day);
      c.days = days;
      break;
    }
    case 'less':
    case 'more':
      if (name) c[name] = clampCount(c[name] + (button.dataset.do === 'more' ? 1 : -1), name === 'nights' ? 1 : 0);
      break;
    default:
      return;
  }
  c.error = null;
  paintCard();
}

function onKeyDown(event: KeyboardEvent) {
  // Holding Enter would open the card and then confirm it.
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  event.stopPropagation(); // EMMA has its own shortcuts
}

/** Works wherever the focus is; EMMA must not react to the same key press. */
function onEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !card || card.phase === 'busy') return;
  event.preventDefault();
  event.stopPropagation();
  closeCard(true);
}

function onPointerDownOutside(event: Event) {
  if (!card || card.phase === 'busy' || (host && event.composedPath().includes(host))) return;
  // A message that must be read stays until it is closed.
  if (card.phase === 'closed') return;
  closeCard();
}

/* ---------- Buttons ---------- */

function paintButtons() {
  if (!ui) return;
  window.clearTimeout(doneTimer);
  doneTimer = 0;
  const canAdd = shown?.canAdd !== false;
  for (const kind of FC_KINDS) {
    const slot = ui.querySelector(`[data-slot="${kind}"]`);
    if (!slot) continue;
    slot.querySelector('.pb-fc-open')?.remove();
    slot.insertAdjacentHTML('afterbegin', folioButtonHtml(kind, msgs));
    const button = slot.querySelector<HTMLButtonElement>('.pb-fc-open')!;
    button.disabled = !canAdd;
    if (!canAdd) button.title = msgs.emmaCharges.notAllowed;
  }
}

function mount(): boolean {
  if (host?.isConnected) return true;
  // A second installed copy of the extension already shows its buttons.
  if (document.getElementById(HOST_ID)) return false;
  host = document.createElement('div');
  host.id = HOST_ID;
  Object.assign(host.style, { position: 'fixed', zIndex: Z_BUTTONS });
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    `<style>:host{all:initial}${FC_CSS}.pb-fc{zoom:${emmaZoom('folioCharges')}}</style>` +
    `<div class="pb-fc">${FC_KINDS.map((kind) => `<div class="pb-fc-slot" data-slot="${kind}"></div>`).join('')}</div>`;
  ui = root.querySelector<HTMLElement>('.pb-fc')!;
  ui.addEventListener('click', onClick);
  ui.addEventListener('keydown', onKeyDown);
  document.documentElement.appendChild(host);
  paintButtons();
  return true;
}

function unmount() {
  host?.remove();
  host = null;
  ui = null;
  shown = null;
  card = null;
  window.clearTimeout(doneTimer);
  doneTimer = 0;
}

/** EMMA's top bar; its icons may sit in shadow roots, depending on the UI5 release. */
function topBar(): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(
    '#shell-header, .sapUshellShellHeader, .sapUshellShellHead, ui5-shellbar',
  )) {
    if (el.getClientRects().length > 0 && el.getBoundingClientRect().height > 0) return el;
  }
  return null;
}

function takenSpots(root: ParentNode): DOMRect[] {
  const rects: DOMRect[] = [];
  const range = document.createRange();
  for (const el of root.querySelectorAll('*')) {
    if (el.shadowRoot) rects.push(...takenSpots(el.shadowRoot));
    if (getComputedStyle(el).visibility === 'hidden') continue;
    if (el.matches('button, a, input, img, svg, [role="button"]')) rects.push(el.getBoundingClientRect());
    for (const node of el.childNodes) {
      // The text itself: its box can be as wide as the whole bar.
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
      range.selectNodeContents(node);
      rects.push(range.getBoundingClientRect());
    }
  }
  return rects.filter((rect) => rect.width > 0 && rect.height > 0);
}

/** In EMMA's top bar, left of its icons, where nothing of the folio is covered. Below it when the bar is full. */
function place() {
  if (!host || !ui || card) return; // the card must not move under the mouse
  const size = ui.getBoundingClientRect();
  const bar = topBar();
  const barRect = bar?.getBoundingClientRect();
  const edge = bar && barRect ? freeSpotRight(barRect, takenSpots(bar), size.width, EDGE_PX) : null;
  const top =
    edge !== null && barRect
      ? Math.max(4, barRect.top + (barRect.height - size.height) / 2)
      : (barRect?.bottom ?? 0) + EDGE_PX;
  const viewport = document.documentElement.clientWidth;
  host.style.top = `${Math.round(top)}px`;
  host.style.right = `${Math.round(viewport - (edge ?? viewport - EDGE_PX))}px`;
}

/** EMMA has a dialog of its own open, for example "Add charges". */
function emmaDialogOpen(): boolean {
  const layer = document.getElementById('sap-ui-blocklayer-popup');
  if (!layer) return false;
  const style = getComputedStyle(layer);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

let ticking = false;

async function tick() {
  if (ticking || document.hidden) return;
  ticking = true;
  try {
    // While EMMA books, and until a result has been read, the card stays whatever the page does.
    if (card && card.phase !== 'edit') return;
    const reservation = emmaShows('folioCharges') ? await readReservation() : null;
    if (card && card.phase !== 'edit') return;
    if (!reservation) {
      unmount();
      return;
    }
    if (!mount()) return;
    const other = shown?.reservationId !== reservation.reservationId;
    const changed = other || shown?.canAdd !== reservation.canAdd;
    shown = reservation;
    if (changed) {
      closeCard();
      if (other || !doneTimer) paintButtons();
    }
    host!.style.visibility = !card && emmaDialogOpen() ? 'hidden' : '';
    place();
  } finally {
    ticking = false;
  }
}

export function startEmmaFolioChargesWatcher() {
  const applyLocale = (locale: SupportedLocale) => {
    msgs = getMessages(locale);
    intl = intlLocale(locale);
    paintButtons();
    paintCard();
  };
  void loadExtensionLocale().then(applyLocale);
  watchExtensionLocale(applyLocale);
  onEmmaDisplayChange(() => void tick());
  document.addEventListener('pointerdown', onPointerDownOutside, true);
  document.addEventListener('keydown', onEscape, true);
  window.addEventListener('resize', place);
  window.setInterval(() => void tick(), TICK_MS);
  void tick();
}
