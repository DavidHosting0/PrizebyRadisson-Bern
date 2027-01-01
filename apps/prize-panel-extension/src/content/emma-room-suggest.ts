/**
 * Room suggestions in EMMA:
 * - a card under the empty Room field of an open reservation / check-in (this file)
 * - chips in the Room column of the check-in list and "assign all" (emma-room-list.ts)
 * What is suggested, being assigned or done is kept in emma-room-desk.ts.
 */
import {
  floorFromRoomNumber,
  roomWriteBlock,
  type RoomAutoRoomDto,
  type RoomSuggestion,
} from '@housekeeping/shared';
import { api } from '../lib/api';
import { signInChanged } from '../lib/bt-code-cache';
import { addDaysIso, isDateToday, localTodayIso, parseEmmaDate } from '../lib/emma-dates';
import { emmaShows, onEmmaDisplayChange } from '../lib/emma-display';
import {
  RA_ASSIGN_ALL_ID,
  RA_ASSIGN_WHICH_ID,
  RA_ATTR as ROW_ATTR,
  RA_HOST_ID as HOST_ID,
  emmaRoomText,
  roomCardHtml,
  roomSuggestCss,
} from '../lib/ra-emma-ui';
import { EmmaRefusedError, assignEmmaRoom, emmaToken, readEmmaArrivals, readEmmaRoom } from './emma-room-assign';
import { createRoomDesk, type RoomPlan, type RoomPlanItem } from './emma-room-desk';
import { startRoomList } from './emma-room-list';
import {
  getMessages,
  interpolate,
  loadExtensionLocale,
  watchExtensionLocale,
  type ExtensionMessages,
} from '../i18n';

let msgs: ExtensionMessages = getMessages('de');

const STYLE_ID = 'prize-ra-style';

function getBookingNumber(): string | null {
  const hash = window.location.hash || '';
  const patterns = [
    /ReservationId='(\d+)'/i,
    /ReservationId=(\d+)/i,
    /reservationId[=:]['"]?(\d+)/i,
  ];
  for (const re of patterns) {
    const m = hash.match(re);
    if (m) return m[1];
  }

  for (const el of document.querySelectorAll(
    '.sapMTitle, a.sapMLnk, [id*="ReservationDetail"] .sapMText, [id*="CheckInDetail"] .sapMText',
  )) {
    if (el.closest(`[${ROW_ATTR}]`)) continue;
    const t = (el.textContent || '').trim();
    if (/^\d{6,}$/.test(t)) return t;
  }
  return null;
}

function isVisibleEl(el: HTMLElement): boolean {
  if (el.classList.contains('sapUiHiddenPlaceholder')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2;
}

function normalizeRoomNumber(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return String(parseInt(digits, 10));
}

function scrapeAssignedRoom(): string | null {
  const selectors = [
    '[id*="ReservationDetail"][id*="tms.roomid.valuehelp-inner"]',
    '[id*="CheckInDetail"][id*="tms.checkin.roomid.valuehelp-inner"]',
    '[id*="tms.checkin.roomid.valuehelp-inner"]',
    '[id*="tms.roomid.valuehelp-inner"]',
    '[id*="roomid.valuehelp-inner"]',
    '[id*="roomid"] input.sapMInputBaseInner',
    '[id*="RoomId"] input.sapMInputBaseInner',
  ];
  for (const sel of selectors) {
    const input = document.querySelector<HTMLInputElement>(sel);
    const v = input?.value?.trim();
    if (v) {
      const n = normalizeRoomNumber(v);
      if (n) return n;
    }
  }
  return null;
}

function findRoomInput(): HTMLInputElement | null {
  const selectors = [
    '[id*="ReservationDetail"][id*="tms.roomid.valuehelp-inner"]',
    '[id*="CheckInDetail"][id*="tms.checkin.roomid.valuehelp-inner"]',
    '[id*="tms.checkin.roomid.valuehelp-inner"]',
    '[id*="tms.roomid.valuehelp-inner"]',
    '[id*="roomid.valuehelp-inner"]',
    '[id*="roomid"] input.sapMInputBaseInner',
    '[id*="RoomId"] input.sapMInputBaseInner',
  ];
  for (const sel of selectors) {
    const input = document.querySelector<HTMLInputElement>(sel);
    if (input && isVisibleEl(input)) return input;
  }
  for (const sel of selectors) {
    const input = document.querySelector<HTMLInputElement>(sel);
    if (input) return input;
  }
  return null;
}

/** Locate the EMMA Room smart-field control (where assigned room is shown). */
function findRoomFieldControl(): HTMLElement | null {
  const selectors = [
    '[id*="ReservationDetail"][id*="tms.roomid.valuehelp"]:not([id*="message"]):not([id*="-inner"])',
    '[id*="CheckInDetail"][id*="tms.checkin.roomid.valuehelp"]:not([id*="message"]):not([id*="-inner"])',
    '[id*="CheckInDetail"][id*="tms.roomid.valuehelp"]:not([id*="message"]):not([id*="-inner"])',
    '[id*="zey_tms_rs"][id*="tms.roomid.valuehelp"]:not([id*="message"]):not([id*="-inner"])',
    '[id$="tms.roomid.valuehelp"]',
    '[id$="tms.checkin.roomid.valuehelp"]',
  ];
  for (const sel of selectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el && isVisibleEl(el)) return el;
  }
  const input = findRoomInput();
  if (!input) return null;
  return (
    input.closest<HTMLElement>('[id*="roomid.valuehelp"]') ||
    input.closest<HTMLElement>('.sapUiCompSmartField') ||
    input.parentElement
  );
}

/** Column that holds only the Room field, so a line under it does not cover the assign button. */
function roomFieldColumn(): HTMLElement | null {
  const field = findRoomFieldControl();
  if (!field) return null;
  return (
    field.closest<HTMLElement>('.sapUiRFLContainer') ||
    field.closest<HTMLElement>('.sapUiFormCLContainer') ||
    field.closest<HTMLElement>('.sapUiFormElementFields') ||
    field.closest<HTMLElement>('.sapMFlexItem') ||
    field.parentElement
  );
}

function fieldTextNearLabel(root: ParentNode, labelRe: RegExp): string | null {
  const labels = root.querySelectorAll('.sapMLabel, label, .sapMLabelTextWrapper, bdi');
  for (const lab of labels) {
    const labText = (lab.textContent || '').trim().replace(/:\s*$/, '');
    if (!labelRe.test(labText)) continue;
    let scope: Element | null = lab instanceof Element ? lab : null;
    for (let i = 0; i < 6 && scope; i++) {
      const candidates = scope.querySelectorAll(
        '.sapUiCompSmartFieldValue, .sapMText, input.sapMInputBaseInner, input[type="text"]',
      );
      for (const c of candidates) {
        if (lab.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) {
          const v =
            c instanceof HTMLInputElement ? c.value : (c.textContent || '');
          const cleaned = v.trim();
          if (cleaned && !labelRe.test(cleaned)) return cleaned;
        }
      }
      scope = scope.parentElement;
    }
  }
  return null;
}

function scrapeDetailArrivalIso(): string | null {
  const roots: ParentNode[] = [
    document.querySelector('[id*="CheckInDetail"]') ||
      document.querySelector('[id*="ReservationDetail"]') ||
      document.body,
  ];
  const header =
    document.querySelector('[id*="checkinheaderContent"]') ||
    document.querySelector('[id*="reservationheaderContent"]');
  if (header) roots.unshift(header);

  for (const root of roots) {
    const raw =
      fieldTextNearLabel(root, /^Arrival\s*Date$/i) ||
      fieldTextNearLabel(root, /^Arrival$/i) ||
      fieldTextNearLabel(root, /^Anreise(datum)?$/i);
    if (!raw) continue;
    const iso = parseEmmaDate(raw);
    if (iso) return iso;
  }
  return null;
}

function detailEligible(booking: string): boolean {
  if (scrapeAssignedRoom()) return false;
  const arrival = scrapeDetailArrivalIso();
  if (!arrival || isDateToday(arrival)) return true;
  // After midnight the guests of last evening are still expected.
  return arrival === addDaysIso(localTodayIso(), -1) && desk.item(booking) !== null;
}

function formatRoomForEmma(roomNumber: string, sample?: string | null): string {
  const n = normalizeRoomNumber(roomNumber);
  if (!n) return roomNumber;
  const width = sample && /^\d+$/.test(sample.trim()) ? sample.trim().length : 4;
  return n.padStart(Math.max(width, n.length), '0');
}

/* ---------- Desk ---------- */

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
const planFrom = async (path: string, init?: RequestInit): Promise<RoomPlan> => {
  const answer = await api<{ items?: RoomPlanItem[]; auto?: { rooms: RoomAutoRoomDto[] } }>(`/reservations/${path}`, init);
  return { items: answer.items ?? [], auto: answer.auto?.rooms ?? [] };
};
const plan = (path: string, init?: RequestInit) => planFrom(`room-suggestions${path}`, init);
const suggestionFor = async (reservationId: string, path: string, init: RequestInit) =>
  (
    await api<{ suggestion: RoomSuggestion | null }>(
      `/reservations/${encodeURIComponent(reservationId)}/room-suggestion/${path}`,
      init,
    )
  ).suggestion;

function serverErrorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/401|unauthorized|invalid token|jwt/i.test(raw)) return msgs.emmaRoom.signInRequired;
  return msgs.emmaRoom.loadFailed;
}

const desk = createRoomDesk({
  emma: {
    readRoom: readEmmaRoom,
    readArrivals: () => readEmmaArrivals(localTodayIso()),
    assign: assignEmmaRoom,
    isRefusal: (err) => err instanceof EmmaRefusedError,
  },
  server: {
    plan: () => plan(''),
    reportRooms: (rooms, refused) =>
      plan('/emma-rooms', post(refused ? { rooms, refused: refused.map((row) => ({ ...row, message: row.message.slice(0, 200) })) } : { rooms })),
    accept: (items) => plan('/accept', post({ items })),
    keep: (id, roomNumber) =>
      planFrom(`${encodeURIComponent(id)}/room-suggestion/keep`, post({ roomNumber, keep: true })),
    shift: (id, direction) => suggestionFor(id, 'shift', post({ direction })),
    readyNow: (id) => suggestionFor(id, 'arriving-now', { method: 'POST' }),
  },
  onChange: () => schedulePaint(),
  onAssigned: (assigned) => {
    const rows = assigned.map(({ id, room }) => ({ id, room: emmaRoomText(room) }));
    document.dispatchEvent(new CustomEvent('prize-ra-refresh-rows', { detail: { rows } }));
  },
  texts: {
    notTaken: () => msgs.emmaRoom.notTaken,
    closed: () => msgs.emmaRoom.closed,
    checkedIn: () => msgs.emmaRoom.checkedIn,
    emmaFailed: (err) => (err instanceof EmmaRefusedError ? err.message : msgs.emmaRoom.assignFailed),
    serverFailed: serverErrorText,
  },
});

const list = startRoomList(desk, () => msgs.emmaRoom);

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = roomSuggestCss();
  document.documentElement.appendChild(style);
}

/* ---------- Open reservation ---------- */

function mountDetailHost(column: HTMLElement): HTMLElement {
  const field = findRoomFieldControl();
  let host = document.getElementById(HOST_ID);
  if (host?.parentElement === column) return host;
  host?.remove();
  host = document.createElement('div');
  host.id = HOST_ID;
  host.setAttribute(ROW_ATTR, 'detail');
  host.setAttribute('role', 'region');
  if (column.style.display.includes('flex') || column.classList.contains('sapUiRFLContainer')) {
    column.style.flexWrap = 'wrap';
  }
  if (field && field.parentElement === column) field.insertAdjacentElement('afterend', host);
  else column.appendChild(host);
  host.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-ra]');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    void onCardButton(button.dataset.ra as CardAction);
  });
  return host;
}

function fillOpenReservationRoom(room: string): Promise<void> {
  const requestId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      document.removeEventListener('prize-ra-fill-room-done', onDone);
      reject(new Error('room field'));
    }, 2500);
    const onDone = (event: Event) => {
      const detail = (event as CustomEvent<{ requestId: string; error: string | null }>).detail;
      if (!detail || detail.requestId !== requestId) return;
      window.clearTimeout(timer);
      document.removeEventListener('prize-ra-fill-room-done', onDone);
      if (detail.error) reject(new Error(detail.error));
      else resolve();
    };
    document.addEventListener('prize-ra-fill-room-done', onDone);
    document.dispatchEvent(new CustomEvent('prize-ra-fill-room', { detail: { room, requestId } }));
  });
}

function applyRoomToEmma(value: string): boolean {
  const input = findRoomInput();
  if (!input) return false;
  input.focus();
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  input.blur();
  return true;
}

/** Why the open reservation must not get a room now; asked in EMMA, because this screen may be old. */
async function openReservationBlock(booking: string): Promise<string | null> {
  const m = msgs.emmaRoom;
  const state = await readEmmaRoom(booking);
  const room = state.room ?? scrapeAssignedRoom();
  if (room) return interpolate(m.applied, { room: emmaRoomText(room) });
  const why = roomWriteBlock(state, 'person');
  return why ? (why === 'checked_in' ? m.checkedIn : m.closed) : null;
}

/** An open reservation holds EMMA's lock, so the room goes into that screen instead of the service. */
async function fillOpenReservation(roomNumber: string): Promise<void> {
  const room = formatRoomForEmma(roomNumber, findRoomInput()?.value);
  await fillOpenReservationRoom(room);
  if (normalizeRoomNumber(findRoomInput()?.value ?? '') !== normalizeRoomNumber(room)) throw new Error('room field');
  applyRoomToEmma(room);
}

type CardAction = 'assign' | 'up' | 'down' | 'now';
type Card = {
  booking: string;
  busy: boolean;
  /** EMMA was asked whether the reservation has a room; until then the card says "loading". */
  checked: boolean;
  message: { text: string; warn: boolean } | null;
};
let card: Card | null = null;

async function onCardButton(action: CardAction) {
  const current = card;
  if (!current || current.busy) return;
  const m = msgs.emmaRoom;
  current.busy = true;
  current.message = null;
  paintDetail();
  try {
    if (action === 'assign') {
      const room = desk.item(current.booking)?.suggestion?.roomNumber;
      if (!room) return;
      const block = await openReservationBlock(current.booking);
      if (block) {
        current.message = { text: block, warn: true };
        void desk.load(true);
        return;
      }
      await fillOpenReservation(room);
      current.message = { text: interpolate(m.applied, { room: emmaRoomText(room) }), warn: false };
      void desk.noteAssigned(current.booking, room);
    } else {
      const next = await desk.change(current.booking, action);
      if (!next) {
        const text = action === 'up' ? m.noHigher : action === 'down' ? m.noLower : m.noReadyRoom;
        current.message = { text, warn: true };
      }
    }
  } catch (err) {
    current.message = { text: action === 'assign' ? m.assignFailed : serverErrorText(err), warn: true };
  } finally {
    current.busy = false;
    paintDetail();
    scheduleRefresh();
  }
}

function clearDetail() {
  document.getElementById(HOST_ID)?.remove();
  card = null;
}

function paintDetail() {
  const booking = emmaShows('roomReservation') ? getBookingNumber() : null;
  const column = booking ? roomFieldColumn() : null;
  if (!booking || !column || !detailEligible(booking)) {
    clearDetail();
    return;
  }
  if (card?.booking !== booking) card = { booking, busy: false, checked: false, message: null };
  const current = card;
  const m = msgs.emmaRoom;
  const suggestion = desk.item(booking)?.suggestion ?? null;
  const problem = desk.error();
  if (!suggestion && desk.loaded() && !problem && !current.checked) {
    // Not in the plan: it may have a room already, or be brand new.
    current.checked = true;
    void desk.check([booking]).finally(schedulePaint);
  }
  const waiting = !suggestion && !problem && !desk.loaded();
  const row = desk.row(booking);
  const message =
    current.message ??
    (problem
      ? { text: problem, warn: true }
      : suggestion
        ? null
        : row?.kind === 'done'
          ? { text: interpolate(m.applied, { room: emmaRoomText(row.room) }), warn: false }
          : { text: waiting ? m.loading : desk.item(booking) ? m.noSuggestion : m.notSynced, warn: false });
  const html = roomCardHtml(
    { suggestion, busy: current.busy, message, changeable: !problem && !waiting },
    m,
  );
  const host = mountDetailHost(column);
  host.setAttribute('aria-label', m.title);
  if (host.dataset.html === html) return;
  host.dataset.html = html;
  host.innerHTML = html;
}

/* ---------- When to look ---------- */

let refreshTimer: number | null = null;
let paintFrame = 0;
let observer: MutationObserver | null = null;

/** Only while EMMA shows a list or a reservation; other EMMA pages need no suggestions. */
function onRoomPage(): boolean {
  return (
    (emmaShows('roomList') && document.querySelector('[id*="CheckInList"], [id*="checkInList.table"]') !== null) ||
    (emmaShows('roomReservation') && getBookingNumber() !== null && findRoomFieldControl() !== null)
  );
}

function paint() {
  ensureStyles();
  list.paint();
  paintDetail();
  // Our own changes are no reason to look again.
  observer?.takeRecords();
}

let listFrame = 0;
/** While scrolling only the chips can be on the wrong row. */
function schedulePaintList() {
  if (listFrame || paintFrame) return;
  listFrame = window.requestAnimationFrame(() => {
    listFrame = 0;
    list.paint();
    observer?.takeRecords();
  });
}

function schedulePaint() {
  if (paintFrame) return;
  paintFrame = window.requestAnimationFrame(() => {
    paintFrame = 0;
    paint();
  });
}

function scheduleRefresh() {
  if (refreshTimer) window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => {
    refreshTimer = null;
    if (onRoomPage()) void desk.load();
    schedulePaint();
  }, 350);
}

/** The first click should not have to wait for EMMA's security token. */
function warmUp(event: Event) {
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest(`[${ROW_ATTR}="row"], #${RA_ASSIGN_ALL_ID}, #${RA_ASSIGN_WHICH_ID}`)) {
    void emmaToken().catch(() => undefined);
  }
}

function isOurs(node: Node): boolean {
  const el = node instanceof Element ? node : node.parentElement;
  return Boolean(
    el &&
      (el.id === STYLE_ID || el.closest(`[${ROW_ATTR}], #${HOST_ID}, #${RA_ASSIGN_ALL_ID}, #${RA_ASSIGN_WHICH_ID}`)),
  );
}

function inCheckInList(node: Node): boolean {
  const el = node instanceof Element ? node : node.parentElement;
  return Boolean(el?.closest('table[id*="checkInList"], [id*="CheckInList"][id*="table"]'));
}

export function startEmmaRoomSuggestWatcher() {
  const setLocale = (locale: Parameters<typeof getMessages>[0]) => {
    msgs = getMessages(locale);
    scheduleRefresh();
  };
  void loadExtensionLocale().then(setLocale);
  watchExtensionLocale(setLocale);
  const stopDisplay = onEmmaDisplayChange(() => {
    // Off takes effect at once; on waits for the next pass like any other change.
    if (!emmaShows('roomList')) list.clear();
    if (!emmaShows('roomReservation')) clearDetail();
    scheduleRefresh();
  });
  try {
    chrome.storage.onChanged.addListener((changes) => {
      if (signInChanged(changes)) void desk.load(true);
    });
  } catch {
    // Signing in then shows with the next pass.
  }

  observer = new MutationObserver((mutations) => {
    let listChanged = false;
    for (const mutation of mutations) {
      if (isOurs(mutation.target)) continue;
      const added = [...mutation.addedNodes];
      if (added.length && added.every(isOurs)) continue;
      // EMMA has drawn its toolbar anew, without our button: put it back before anybody notices.
      if (inCheckInList(mutation.target) || [...mutation.removedNodes].some(isOurs)) listChanged = true;
      else if (mutation.type === 'childList') scheduleRefresh();
    }
    // Scrolling reuses rows: the chips must move along at once.
    if (listChanged) {
      schedulePaintList();
      if (!refreshTimer) scheduleRefresh();
    }
  });
  observer.observe(document.documentElement, { childList: true, characterData: true, subtree: true });

  window.addEventListener('scroll', schedulePaintList, true);
  window.addEventListener('resize', schedulePaint);
  window.addEventListener('hashchange', scheduleRefresh);
  window.addEventListener('pointerover', warmUp, { capture: true, passive: true });
  // The page can stay open for hours without any change of its own.
  const clock = window.setInterval(scheduleRefresh, 30_000);
  scheduleRefresh();

  return () => {
    observer?.disconnect();
    stopDisplay();
    window.clearInterval(clock);
    if (refreshTimer) window.clearTimeout(refreshTimer);
    clearDetail();
    list.stop();
    document.getElementById(STYLE_ID)?.remove();
  };
}
