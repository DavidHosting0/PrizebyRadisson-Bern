/**
 * Room-assignment suggestion chip in EMMA:
 * - Inline in the empty Room field (Reservation / Check-in detail) — not in the header
 * - Compact chip in Check-in list Room column
 * Only when arrival is today and no fixed room is assigned.
 */
import { floorFromRoomNumber, formatFloorLabel } from '@housekeeping/shared';
import { api } from '../lib/api';
import { isDateToday, parseEmmaDate } from '../lib/emma-dates';
import { assignEmmaRoom } from './emma-room-assign';
import {
  getMessages,
  interpolate,
  loadExtensionLocale,
  watchExtensionLocale,
  type ExtensionMessages,
} from '../i18n';

let msgs: ExtensionMessages = getMessages('de');

const HOST_ID = 'prize-ra-host';
const STYLE_ID = 'prize-ra-style';
const ASSIGN_ALL_ID = 'prize-ra-assign-all';
const ASSIGN_COUNT_ID = 'prize-ra-assign-count';
const ROW_ATTR = 'data-prize-room-assign';

type ApiRoomSuggestion = {
  reservationId: string;
  roomNumber: string;
  floor: number | null;
  category: string;
  bookedCategory: string;
  readyNow: boolean;
  roomStatus?: string;
  reasons: string[];
};

function isLikelyEmmaPage(): boolean {
  if (/ReservationId=/i.test(window.location.hash)) return true;
  if (document.querySelector('.sapUiBody, .sapMShell, [data-sap-ui-area]')) return true;
  return /emma|radisson|sapui5|fiori/i.test(window.location.hostname + window.location.href);
}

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

function isKnownHotelRoom(raw: string): boolean {
  const n = normalizeRoomNumber(raw);
  return floorFromRoomNumber(n) != null;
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

function detailEligible(): boolean {
  if (scrapeAssignedRoom()) return false;
  const arrival = scrapeDetailArrivalIso();
  if (!arrival) return true;
  return isDateToday(arrival);
}

function formatRoomForEmma(roomNumber: string, sample?: string | null): string {
  const n = normalizeRoomNumber(roomNumber);
  if (!n) return roomNumber;
  const width = sample && /^\d+$/.test(sample.trim()) ? sample.trim().length : 4;
  return n.padStart(Math.max(width, n.length), '0');
}

const CACHE_MS = 20_000;

type PlanList = {
  at: number;
  items: Array<{ reservationId: string; suggestion: ApiRoomSuggestion | null }>;
  error: string | null;
};
let planList: PlanList | null = null;
let planInflight: Promise<PlanList> | null = null;
let listPaintFrame = 0;
let listDirty = false;
const detailInflight = new Set<string>();
let suggestion: ApiRoomSuggestion | null = null;
let suggestionLoading = false;
let assigning = false;

function reasonLine(reasons: string[]): string {
  const labels: Record<string, string> = {
    vip: msgs.emmaRoom.reasonVip,
    premium: msgs.emmaRoom.reasonPremium,
    repeat: msgs.emmaRoom.reasonRepeat,
    one_night: msgs.emmaRoom.reasonOneNight,
    long_stay: msgs.emmaRoom.reasonLongStay,
    three_pax: msgs.emmaRoom.reasonThreePax,
    no_basement: msgs.emmaRoom.reasonNoBasement,
    not_ready: msgs.emmaRoom.reasonNotReady,
    category_not_ready: msgs.emmaRoom.reasonCategoryNotReady,
    overbook_view: msgs.emmaRoom.reasonOverbookView,
    overbook_corner: msgs.emmaRoom.reasonOverbookCorner,
    overbook_standard: msgs.emmaRoom.reasonOverbookStandard,
    wheelchair: msgs.emmaRoom.reasonWheelchair,
  };
  return reasons
    .map((reason) => labels[reason])
    .filter((label): label is string => Boolean(label))
    .slice(0, 3)
    .join(' · ');
}

function sameReservation(a: string, b: string): boolean {
  const strip = (value: string) => value.replace(/^0+/, '') || value;
  return a === b || strip(a) === strip(b);
}

function suggestionErrorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/401|unauthorized|invalid token|jwt/i.test(raw)) return msgs.emmaRoom.signInRequired;
  return msgs.emmaRoom.loadFailed;
}

async function loadPlanList(): Promise<PlanList> {
  const freshFor = planList?.error ? 5_000 : CACHE_MS;
  if (planList && Date.now() - planList.at < freshFor) return planList;
  if (planInflight) return planInflight;
  planInflight = (async () => {
    let next: PlanList;
    try {
      const res = await api<{ items: PlanList['items'] }>('/reservations/room-suggestions');
      next = { at: Date.now(), items: res.items ?? [], error: null };
    } catch (err) {
      next = { at: Date.now(), items: [], error: suggestionErrorText(err) };
    }
    planList = next;
    return next;
  })().finally(() => {
    planInflight = null;
  });
  return planInflight;
}

function reservationKey(id: string): string {
  return id.replace(/^0+/, '') || id;
}

/** EMMA shows no room, but the server may still have the last assignment. Ask once, then retry slowly. */
async function reportUnassigned(ids: string[]): Promise<boolean> {
  const now = Date.now();
  const fresh = [...new Set(ids.map(reservationKey))].filter(
    (id) => now - (unassignedReportedAt.get(id) ?? 0) > 15_000,
  );
  if (!fresh.length) return false;
  for (const id of fresh) unassignedReportedAt.set(id, now);
  try {
    const res = await api<{ items: PlanList['items'] }>('/reservations/room-suggestions/unassigned', {
      method: 'POST',
      body: JSON.stringify({ reservationIds: fresh }),
    });
    planList = { at: Date.now(), items: res.items ?? [], error: null };
    return true;
  } catch {
    for (const id of fresh) unassignedReportedAt.delete(id);
    return false;
  }
}

function suggestionForReservation(items: PlanList['items'], reservationId: string): ApiRoomSuggestion | null {
  return items.find((item) => sameReservation(item.reservationId, reservationId))?.suggestion ?? null;
}

function roomNumberText(cell: HTMLElement): HTMLElement | null {
  for (const el of cell.querySelectorAll<HTMLElement>('.sapMText, a.sapMLnk')) {
    if (el.closest(`[${ROW_ATTR}]`)) continue;
    return el;
  }
  return null;
}

function placeRowHost(cell: HTMLElement, host: HTMLElement) {
  const text = roomNumberText(cell);
  if (text) {
    if (text.nextElementSibling !== host) text.insertAdjacentElement('afterend', host);
    return;
  }
  const inner = cell.querySelector<HTMLElement>('.sapUiTableCellInner') || cell;
  if (host.parentElement !== inner) inner.appendChild(host);
}

function ensureRowNote(cell: HTMLElement, text: string, isError: boolean): HTMLElement {
  const textEl = roomNumberText(cell);
  let host = cell.querySelector<HTMLElement>(`[${ROW_ATTR}="row"]`);
  const placed = textEl
    ? textEl.nextElementSibling === host
    : host?.parentElement === (cell.querySelector('.sapUiTableCellInner') || cell);
  if (host && placed && host.dataset.note === text && host.dataset.error === (isError ? '1' : '0')) {
    return host;
  }
  if (!host) {
    host = document.createElement('div');
    host.setAttribute(ROW_ATTR, 'row');
  }
  placeRowHost(cell, host);
  host.dataset.error = isError ? '1' : '0';
  host.dataset.booking = '';
  host.dataset.room = '';
  host.dataset.note = text;
  host.innerHTML = '';
  const note = document.createElement('span');
  note.className = `pb-ra-row-note${isError ? ' is-error' : ''}`;
  note.textContent = text;
  note.title = text;
  host.appendChild(note);
  return host;
}

async function rememberAcceptedRoom(row: ApiRoomSuggestion): Promise<string> {
  planList = null;
  await api(`/reservations/${encodeURIComponent(row.reservationId)}/room-suggestion/accept`, {
    method: 'POST',
    body: JSON.stringify({ roomNumber: row.roomNumber }),
  });
  planList = null;
  return row.roomNumber;
}

/** Check-in list: the reservation is not open, so the OData assignment can take the lock. */
async function acceptSuggestion(row: ApiRoomSuggestion): Promise<string> {
  await assignEmmaRoom(row.reservationId, row.roomNumber);
  return rememberAcceptedRoom(row);
}

/** Open reservation already holds the EMMA lock. Write the room into that screen. */
async function acceptOpenReservation(row: ApiRoomSuggestion): Promise<string> {
  const room = formatRoomForEmma(row.roomNumber, findRoomInput()?.value);
  await fillOpenReservationRoom(room);
  const shown = normalizeRoomNumber(findRoomInput()?.value ?? '');
  if (shown !== normalizeRoomNumber(room)) throw new Error('room field');
  return rememberAcceptedRoom(row);
}

async function requestArrivingNow(reservationId: string): Promise<ApiRoomSuggestion | null> {
  planList = null;
  const res = await api<{ suggestion: ApiRoomSuggestion | null }>(
    `/reservations/${encodeURIComponent(reservationId)}/room-suggestion/arriving-now`,
    { method: 'POST' },
  );
  planList = null;
  return res.suggestion;
}

async function requestShift(reservationId: string, direction: 'up' | 'down'): Promise<ApiRoomSuggestion | null> {
  planList = null;
  const res = await api<{ suggestion: ApiRoomSuggestion | null }>(
    `/reservations/${encodeURIComponent(reservationId)}/room-suggestion/shift`,
    { method: 'POST', body: JSON.stringify({ direction }) },
  );
  planList = null;
  return res.suggestion;
}

function ensureStyles() {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.documentElement.appendChild(style);
  }
  if (style.dataset.v === '13') return;
  style.dataset.v = '13';
  const font = 'var(--sapFontFamily,"72","72full",Arial,Helvetica,sans-serif)';
  style.textContent = `
    /* Detail: one calm group under the Room field, in the document flow.
       Same family as the BernTicket toolbar group (muted label, chip, ghost / primary buttons). */
    #${HOST_ID}{
      box-sizing:border-box;
      position:static;
      display:flex;
      flex-flow:row wrap;
      align-items:center;
      gap:0.375rem 0.5rem;
      flex:1 0 100%;
      width:100%;
      max-width:100%;
      min-height:2.5rem;
      margin:0.375rem 0 0 0;
      padding:0.3125rem 0.3125rem 0.3125rem 0.625rem;
      font-family:${font};
      font-size:0.875rem;
      line-height:1.25;
      color:#1F2A37;
      background:#F7F8FA;
      border:1px solid #E4E8EE;
      border-radius:0.625rem;
      box-shadow:none;
      z-index:auto;
      pointer-events:auto;
    }
    #${HOST_ID}:has(> .pb-ra-note){padding-right:0.625rem;}
    #${HOST_ID}:has(> .pb-ra-main){justify-content:flex-end;}
    #${HOST_ID} *{box-sizing:border-box;}
    #${HOST_ID} svg{display:block;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
    #${HOST_ID} .pb-ra-main{display:contents;}
    #${HOST_ID} .pb-ra-info{
      order:0;flex:1 1 auto;min-width:0;
      display:flex;align-items:center;flex-wrap:wrap;gap:0.25rem 0.5rem;
    }
    #${HOST_ID} .pb-ra-label{
      font-size:0.8125rem;font-weight:400;white-space:nowrap;
      color:#5B6B7F !important;
    }
    #${HOST_ID} .pb-ra-room{
      display:inline-flex;align-items:center;
      height:1.5rem;padding:0 0.5rem;
      font-family:${font};font-size:0.875rem;font-weight:500;line-height:1;
      font-variant-numeric:tabular-nums;letter-spacing:0.02em;white-space:nowrap;
      color:#1F3A57 !important;-webkit-text-fill-color:#1F3A57 !important;
      background:#EEF4FA;border:1px solid #CFDFEE;border-radius:7px;
    }
    #${HOST_ID} .pb-ra-meta{
      margin:0;min-width:0;
      font-size:0.8125rem;font-weight:400;
      color:#6A7686 !important;
    }
    #${HOST_ID} .pb-ra-now{
      order:1;
      appearance:none;cursor:pointer;margin:0;
      display:inline-flex;align-items:center;
      height:1.75rem;padding:0 0.7rem;border-radius:7px;
      font-family:${font};font-size:0.8125rem;font-weight:600;line-height:1;white-space:nowrap;
      color:#3B6FA0 !important;-webkit-text-fill-color:#3B6FA0 !important;
      background:#fff !important;border:1px solid #C9D8E7 !important;
      transition:background-color .15s,border-color .15s;
    }
    #${HOST_ID} .pb-ra-now:hover{background:#EDF3F8 !important;}
    #${HOST_ID} .pb-ra-actions{
      order:2;display:flex;align-items:center;gap:0.375rem;flex-shrink:0;margin:0;
    }
    #${HOST_ID} .pb-ra-nudge{display:inline-flex;align-items:center;}
    #${HOST_ID} .pb-ra-btn{
      appearance:none;cursor:pointer;margin:0;padding:0;
      display:inline-flex;align-items:center;justify-content:center;
      width:1.75rem;height:1.75rem;border-radius:7px;
      color:#3B6FA0 !important;
      background:#fff !important;border:1px solid #C9D8E7 !important;
      transition:background-color .15s,border-color .15s;
    }
    #${HOST_ID} .pb-ra-btn:hover{background:#EDF3F8 !important;}
    #${HOST_ID} .pb-ra-btn svg{width:0.875rem;height:0.875rem;}
    #${HOST_ID} .pb-ra-nudge .pb-ra-btn{width:1.625rem;}
    #${HOST_ID} .pb-ra-nudge .pb-ra-up{border-radius:7px 0 0 7px;}
    #${HOST_ID} .pb-ra-nudge .pb-ra-down{border-radius:0 7px 7px 0;margin-left:-1px;}
    #${HOST_ID} .pb-ra-btn.pb-ra-accept{
      width:2rem;
      color:#fff !important;
      background:#3B6FA0 !important;border-color:#3B6FA0 !important;
    }
    #${HOST_ID} .pb-ra-btn.pb-ra-accept:hover{background:#335F8A !important;border-color:#335F8A !important;}
    #${HOST_ID} .pb-ra-btn:focus-visible,
    #${HOST_ID} .pb-ra-now:focus-visible{outline:2px solid #3B6FA0;outline-offset:2px;position:relative;z-index:1;}
    #${HOST_ID} .pb-ra-status{
      order:3;flex:1 0 100%;
      font-size:0.75rem;font-weight:500;
      color:#2F7A53 !important;
    }
    #${HOST_ID} .pb-ra-status.pb-ra-warn{color:#9A6A22 !important;}
    #${HOST_ID} .pb-ra-note{
      font-size:0.8125rem;font-weight:400;line-height:1.25;
      color:#5B6B7F !important;
    }
    #${HOST_ID} .pb-ra-top{display:flex;align-items:center;justify-content:space-between;gap:0.5rem;}
    #${HOST_ID} .pb-ra-title{
      display:inline-flex;align-items:center;gap:0.375rem;
      font-size:0.8125rem;font-weight:400;color:#5B6B7F;
    }
    #${HOST_ID} .pb-ra-dot{width:0.375rem;height:0.375rem;border-radius:999px;background:#3B6FA0;}
    #${HOST_ID} .pb-ra-badge{
      font-size:0.6875rem;font-weight:500;color:#5B6B7F;background:#EEF2F6;
      border-radius:999px;padding:0.0625rem 0.375rem;white-space:nowrap;
    }
    #${HOST_ID} .pb-ra-menu{
      order:4;flex:1 0 100%;
      display:flex;flex-direction:column;gap:1px;
      margin-top:0.125rem;padding-top:0.25rem;border-top:1px solid #E4E8EE;
    }
    #${HOST_ID} .pb-ra-menu.pb-ra-hidden{display:none;}
    #${HOST_ID} .pb-ra-opt{
      appearance:none;cursor:pointer;width:100%;margin:0;
      padding:0.375rem 0.5rem;border-radius:6px;text-align:left;
      font-family:${font};font-size:0.8125rem;font-weight:400;line-height:1.25;
      color:#1F2A37 !important;background:transparent !important;border:0 !important;
    }
    #${HOST_ID} .pb-ra-opt:hover{background:#EEF2F6 !important;}

    /* Check-in list Room column — one line, same height as an EMMA room number */
    .sapUiTableDataCell:has([${ROW_ATTR}="row"]) .sapUiTableCellInner,
    .sapUiTableDataCell:has([${ROW_ATTR}="row"]) .sapMVBox{
      overflow:visible !important;
      max-height:none !important;
    }
    [${ROW_ATTR}="row"]{
      display:inline-flex !important;
      align-items:center;
      gap:0.25rem;
      margin:0;
      height:1.5rem;
      line-height:1;
      max-width:100%;
      flex-shrink:0;
      position:relative;
      z-index:20;
      pointer-events:auto;
      vertical-align:middle;
    }
    /* Same proportions as the BernTicket list chip (.pb-bt-chip); blue = ready, amber = not ready yet */
    [${ROW_ATTR}="row"] .pb-ra-row-code{
      box-sizing:border-box;
      display:inline-flex;
      align-items:center;
      gap:0.25rem;
      padding:0.0625rem 0.375rem;
      border-radius:0.3125rem;
      font-family:${font};
      font-size:0.6875rem;
      font-weight:600;
      line-height:1.25;
      letter-spacing:0.04em;
      font-variant-numeric:tabular-nums;
      white-space:nowrap;
      color:#1F3A57 !important;-webkit-text-fill-color:#1F3A57 !important;
      background:#EEF4FA !important;
      border:1px solid #CFDFEE !important;
    }
    [${ROW_ATTR}="row"] .pb-ra-row-code::before{
      content:"";
      width:0.375rem;
      height:0.375rem;
      border-radius:999px;
      background:#4E9A72;
      flex:0 0 auto;
    }
    [${ROW_ATTR}="row"] .pb-ra-row-code.pb-ra-dirty{
      color:#7A5418 !important;-webkit-text-fill-color:#7A5418 !important;
      background:#FBF4E8 !important;
      border-color:#EFDDBF !important;
    }
    [${ROW_ATTR}="row"] .pb-ra-row-code.pb-ra-dirty::before{background:#C98A2E;}
    [${ROW_ATTR}="row"] .pb-ra-row-note{
      display:inline-block;
      max-width:8.5rem;
      font-family:${font};
      font-size:0.6875rem;
      font-weight:500;
      line-height:1.25;
      color:#9A6A22 !important;
      white-space:nowrap;
      overflow:hidden;
      text-overflow:ellipsis;
    }
    [${ROW_ATTR}="row"] .pb-ra-row-note.is-error{color:#9E2F2F !important;}
    [${ROW_ATTR}="row"] .pb-ra-row-accept{
      box-sizing:border-box;
      appearance:none;cursor:pointer;margin:0;padding:0;
      display:inline-flex;align-items:center;justify-content:center;
      width:1.125rem;height:1.125rem;
      border-radius:0.3125rem;
      color:#3B6FA0 !important;
      background:#fff !important;
      border:1px solid #C9D8E7 !important;
      transition:background-color .15s,border-color .15s,color .15s;
    }
    [${ROW_ATTR}="row"] .pb-ra-row-accept:hover{
      color:#fff !important;background:#3B6FA0 !important;border-color:#3B6FA0 !important;
    }
    [${ROW_ATTR}="row"] .pb-ra-row-accept:focus-visible{outline:2px solid #3B6FA0;outline-offset:1px;}
    [${ROW_ATTR}="row"] .pb-ra-row-accept svg{
      width:0.6875rem;height:0.6875rem;display:block;
      fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;
    }
    #${ASSIGN_ALL_ID}{margin-inline-end:0.25rem;}
    #${ASSIGN_COUNT_ID}{
      display:inline-flex;align-items:center;
      margin-inline-end:0.5rem;
      font-family:var(--sapFontFamily,"72",Arial,Helvetica,sans-serif);
      font-size:0.875rem;font-weight:600;
      color:var(--sapTextColor,#1d2d3e);
      white-space:nowrap;
    }
  `;
}

function mountDetailHost(column: HTMLElement): HTMLElement {
  const field = findRoomFieldControl();
  let host = document.getElementById(HOST_ID) as HTMLElement | null;
  const placed = host?.parentElement === column && (!field || host.previousElementSibling === field || host.parentElement === column);
  if (host && placed && !host.closest('.sapMInputBase')) return host;
  const key = host?.dataset.key;
  host?.remove();
  host = document.createElement('div');
  host.id = HOST_ID;
  host.setAttribute(ROW_ATTR, 'detail');
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', msgs.emmaRoom.title);
  if (key) host.dataset.key = key;
  if (column.style.display.includes('flex') || column.classList.contains('sapUiRFLContainer')) {
    column.style.flexWrap = 'wrap';
  }
  if (field && field.parentElement === column) field.insertAdjacentElement('afterend', host);
  else column.appendChild(host);
  return host;
}

function placeDetailChip() {
  const host = document.getElementById(HOST_ID);
  if (!host) return;
  host.style.top = '';
  host.style.left = '';
}

function arrivingNowVisible(row: ApiRoomSuggestion): boolean {
  if (row.roomStatus === 'DIRTY' || row.roomStatus === 'CLEAN' || row.roomStatus === 'IN_PROGRESS') return true;
  if (row.roomStatus === 'INSPECTED' || row.roomStatus === 'OUT_OF_ORDER') return false;
  return !row.readyNow;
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

function iconCheck() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>`;
}

function iconArrow(direction: 'up' | 'down') {
  const path = direction === 'up' ? 'M6 14l6-6 6 6' : 'M6 10l6 6 6-6';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="${path}"/></svg>`;
}

let lastKey: string | null = null;
let refreshTimer: number | null = null;
let statusText = '';
let statusWarn = false;
let painting = false;
let tickRunning = false;
let tickQueued = false;
let awaitingUnassigned = false;
const unassignedReportedAt = new Map<string, number>();

function applyRoomToEmma(roomNumber: string): boolean {
  const input = findRoomInput();
  if (!input) return false;
  const sample = input.value;
  const value = formatRoomForEmma(roomNumber, sample);
  input.focus();
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  input.blur();
  return true;
}

function renderHost(host: HTMLElement) {
  host.setAttribute('aria-label', msgs.emmaRoom.title);
  if (suggestionLoading && !suggestion) {
    host.innerHTML = `<div class="pb-ra-note">${escapeHtml(msgs.emmaRoom.loading)}</div>`;
    placeDetailChip();
    return;
  }
  if (!suggestion) {
    if (awaitingUnassigned && !statusText) {
      host.innerHTML = `<div class="pb-ra-note">${escapeHtml(msgs.emmaRoom.loading)}</div>`;
      placeDetailChip();
      return;
    }
    host.innerHTML =
      `<div class="pb-ra-note">${escapeHtml(statusText || msgs.emmaRoom.noSuggestion)}</div>`;
    placeDetailChip();
    return;
  }
  const floorLabel = formatFloorLabel(suggestion.floor ?? floorFromRoomNumber(suggestion.roomNumber));
  const readyLabel = suggestion.readyNow ? msgs.emmaRoom.ready : msgs.emmaRoom.dirty;
  const reasons = reasonLine(suggestion.reasons);
  const meta = [floorLabel, readyLabel, reasons].filter(Boolean).join(' · ');
  const statusHtml = statusText
    ? `<div class="pb-ra-status${statusWarn ? ' pb-ra-warn' : ''}">${escapeHtml(statusText)}</div>`
    : '';
  const accept = msgs.emmaRoom.accept;
  const higher = msgs.emmaRoom.higher;
  const lower = msgs.emmaRoom.lower;
  const arriving = msgs.emmaRoom.arrivingNow;
  const nowButton = arrivingNowVisible(suggestion)
    ? `<button type="button" class="pb-ra-now">${escapeHtml(arriving)}</button>`
    : '';
  host.innerHTML =
    `<div class="pb-ra-main">` +
    `<div class="pb-ra-info"><span class="pb-ra-label">${escapeHtml(msgs.emmaRoom.labelDefault)}</span>` +
    `<div class="pb-ra-room" title="${escapeAttr(msgs.emmaRoom.previewNote)}">${escapeHtml(suggestion.roomNumber.padStart(4, '0'))}</div>` +
    `<div class="pb-ra-meta">${escapeHtml(meta)}</div></div>` +
    `<div class="pb-ra-actions">` +
    `<div class="pb-ra-nudge">` +
    `<button type="button" class="pb-ra-btn pb-ra-up" title="${escapeAttr(higher)}" aria-label="${escapeAttr(higher)}">${iconArrow('up')}</button>` +
    `<button type="button" class="pb-ra-btn pb-ra-down" title="${escapeAttr(lower)}" aria-label="${escapeAttr(lower)}">${iconArrow('down')}</button>` +
    `</div>` +
    `<button type="button" class="pb-ra-btn pb-ra-accept" title="${escapeAttr(accept)}" aria-label="${escapeAttr(accept)}">${iconCheck()}</button>` +
    `</div></div>` +
    nowButton +
    statusHtml;
  placeDetailChip();

  const nudge = (direction: 'up' | 'down') => {
    const booking = getBookingNumber();
    if (!booking || !suggestion || assigning) return;
    const previous = suggestion;
    assigning = true;
    suggestionLoading = true;
    renderHost(host);
    void requestShift(booking, direction)
      .then((next) => {
        suggestion = next ?? previous;
        lastKey = null;
        statusText = next ? '' : direction === 'up' ? msgs.emmaRoom.noHigher : msgs.emmaRoom.noLower;
        statusWarn = !next;
      })
      .catch((err: unknown) => {
        suggestion = previous;
        statusText = suggestionErrorText(err);
        statusWarn = true;
      })
      .finally(() => {
        assigning = false;
        suggestionLoading = false;
        renderHost(host);
        scheduleRefresh();
      });
  };
  host.querySelector('.pb-ra-up')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    nudge('up');
  });
  host.querySelector('.pb-ra-down')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    nudge('down');
  });

  host.querySelector('.pb-ra-accept')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!suggestion || assigning) return;
    const current = suggestion;
    assigning = true;
    void acceptOpenReservation(current)
      .then((room) => {
        applyRoomToEmma(room);
        statusText = interpolate(msgs.emmaRoom.applied, { room });
        statusWarn = false;
        suggestion = null;
        lastKey = null;
      })
      .catch((err: unknown) => {
        statusText = err instanceof Error && err.message && err.message !== 'CSRF'
          ? `${msgs.emmaRoom.assignFailed}: ${err.message}`
          : msgs.emmaRoom.assignFailed;
        statusWarn = true;
      })
      .finally(() => {
        assigning = false;
        renderHost(host);
        scheduleRefresh();
      });
  });

  host.querySelector('.pb-ra-now')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const booking = getBookingNumber();
    if (!booking || assigning) return;
    assigning = true;
    suggestionLoading = true;
    renderHost(host);
    void requestArrivingNow(booking)
      .then((next) => {
        suggestion = next;
        lastKey = null;
        statusText = next ? '' : msgs.emmaRoom.noSuggestion;
        statusWarn = !next;
      })
      .catch((err: unknown) => {
        statusText = suggestionErrorText(err);
        statusWarn = true;
      })
      .finally(() => {
        assigning = false;
        suggestionLoading = false;
        renderHost(host);
        scheduleRefresh();
      });
  });
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(s: string) {
  return escapeHtml(s).replace(/'/g, '&#39;');
}

/* ---------- Check-in list ---------- */

function findCheckInListTable(): HTMLTableElement | null {
  const selectors = [
    'table[id*="CheckInList"][id*="checkInList.table-table"]',
    'table[id*="tms.checkInList.table-table"]',
    'table[id*="checkInList.table-table"]',
  ];
  for (const sel of selectors) {
    const el = document.querySelector<HTMLTableElement>(sel);
    if (el) return el;
  }
  return null;
}

type ColMap = { room: number; arrival: number };

function resolveListColumns(table: HTMLTableElement): ColMap {
  // Defaults from EMMA CheckInList layout (Reservation, Room, …, Arrival ≈ col7)
  let room = 1;
  let arrival = 7;

  const hdrTable = table
    .closest('.sapUiTableCnt')
    ?.querySelector('table.sapUiTableCHT, table[id*="-header"]');
  if (hdrTable) {
    const cells = [
      ...hdrTable.querySelectorAll('td[role="columnheader"], .sapUiTableHeaderDataCell'),
    ];
    cells.forEach((cell, i) => {
      const t = (cell.textContent || '').replace(/:/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (t === 'room' || t === 'zimmer') room = i;
      if (t === 'arrival' || t === 'anreise') arrival = i;
    });
  }

  return { room, arrival };
}

function cellByColIndex(row: HTMLElement, colIndex: number): HTMLElement | null {
  // Prefer exact col id suffix (avoid matching -col10 when looking for -col1)
  const re = new RegExp(`-col${colIndex}$`);
  for (const el of row.querySelectorAll<HTMLElement>('[id*="-col"]')) {
    if (re.test(el.id)) return el;
  }
  const cells = row.querySelectorAll<HTMLElement>('td.sapUiTableDataCell');
  return cells[colIndex] || null;
}

function bookingFromListRow(row: HTMLElement): string | null {
  const re = /-col0$/;
  let cell: HTMLElement | null = null;
  for (const el of row.querySelectorAll<HTMLElement>('[id*="-col"]')) {
    if (re.test(el.id)) {
      cell = el;
      break;
    }
  }
  if (!cell) {
    cell =
      row.querySelector<HTMLElement>('td.sapUiTableCellFirst') ||
      row.querySelector<HTMLElement>('td.sapUiTableDataCell');
  }
  if (!cell) return null;
  for (const el of cell.querySelectorAll('.sapMText, a.sapMLnk')) {
    if (el.closest(`[${ROW_ATTR}]`)) continue;
    const t = (el.textContent || '').trim();
    if (/^\d{6,}$/.test(t)) return t;
  }
  return null;
}

function roomFromListCell(cell: HTMLElement): string | null {
  // Only pure room numbers (e.g. 0028 / 410). Never scrape digits from codes like BSTD----1K.
  for (const el of cell.querySelectorAll('.sapMText, a.sapMLnk')) {
    if (el.closest(`[${ROW_ATTR}]`)) continue;
    const t = (el.textContent || '').trim();
    if (!/^\d{1,4}$/.test(t)) continue;
    if (isKnownHotelRoom(t)) return normalizeRoomNumber(t);
  }
  return null;
}

function arrivalFromListCell(cell: HTMLElement): string | null {
  // Prefer the date line (e.g. "Sep 26, 2026"), not the time ObjStatus
  for (const el of cell.querySelectorAll('.sapMText')) {
    const t = (el.textContent || '').trim();
    const iso = parseEmmaDate(t);
    if (iso) return iso;
  }
  return parseEmmaDate((cell.textContent || '').trim());
}

/** Prefer Arrival column; fall back to any parseable date in the row. */
function arrivalIsoFromRow(row: HTMLElement, arrivalCell: HTMLElement | null): string | null {
  if (arrivalCell) {
    const iso = arrivalFromListCell(arrivalCell);
    if (iso) return iso;
  }
  for (const el of row.querySelectorAll('.sapMText')) {
    if (el.closest(`[${ROW_ATTR}]`)) continue;
    const iso = parseEmmaDate((el.textContent || '').trim());
    if (iso) return iso;
  }
  return null;
}

function ensureRowChip(cell: HTMLElement, rowSuggestion: ApiRoomSuggestion): HTMLElement {
  const booking = rowSuggestion.reservationId;
  const roomNumber = rowSuggestion.roomNumber;

  let host = cell.querySelector<HTMLElement>(`[${ROW_ATTR}="row"]`);
  const text = roomNumberText(cell);
  if (
    host &&
    host.dataset.booking === booking &&
    host.dataset.room === roomNumber &&
    host.dataset.ready === String(rowSuggestion.readyNow) &&
    text?.nextElementSibling === host
  ) {
    return host;
  }
  if (!host) {
    host = document.createElement('div');
    host.setAttribute(ROW_ATTR, 'row');
  }
  placeRowHost(cell, host);
  host.dataset.booking = booking;
  host.dataset.room = roomNumber;
  host.dataset.ready = String(rowSuggestion.readyNow);

  host.innerHTML = '';
  const pill = document.createElement('span');
  pill.className = `pb-ra-row-code${rowSuggestion.readyNow ? '' : ' pb-ra-dirty'}`;
  const display = roomNumber.padStart(4, '0');
  pill.textContent = display;
  const reason = reasonLine(rowSuggestion.reasons);
  pill.title = [msgs.emmaRoom.title, display, rowSuggestion.readyNow ? msgs.emmaRoom.ready : msgs.emmaRoom.dirty, reason]
    .filter(Boolean)
    .join(' · ');
  const accept = document.createElement('button');
  accept.type = 'button';
  accept.className = 'pb-ra-row-accept';
  accept.innerHTML = iconCheck();
  accept.title = msgs.emmaRoom.accept;
  accept.setAttribute('aria-label', msgs.emmaRoom.accept);
  accept.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (assigning) return;
    assigning = true;
    void acceptSuggestion(rowSuggestion)
      .then(() => {
        const text = cell.querySelector<HTMLElement>('.sapMText, a.sapMLnk');
        if (text && !text.closest(`[${ROW_ATTR}]`)) text.textContent = display;
        host?.remove();
      })
      .catch(() => {
        pill.title = msgs.emmaRoom.assignFailed;
      })
      .finally(() => {
        assigning = false;
      });
  });
  host.appendChild(pill);
  host.appendChild(accept);
  return host;
}

function findExpressCheckIn(): HTMLElement | null {
  const toolbar = document.querySelector<HTMLElement>('[id*="CheckInList"][id*="stickyToolbar"]');
  if (!toolbar) return null;
  for (const btn of toolbar.querySelectorAll<HTMLElement>('button')) {
    if (btn.id === ASSIGN_ALL_ID) continue;
    const label = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''}`.toLowerCase();
    if (/express\s*check/.test(label)) return btn;
  }
  return null;
}

function setAssignAllText(text: string) {
  const btn = document.getElementById(ASSIGN_ALL_ID);
  if (!btn) return;
  btn.title = text;
  btn.setAttribute('aria-label', text);
  const label = btn.querySelector('bdi');
  if (label) label.textContent = text;
}

function readCheckInRows(): Promise<Array<{ id: string; room: string }> | null> {
  const requestId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      document.removeEventListener('prize-ra-checkin-rows-done', onDone);
      resolve(null);
    }, 400);
    const onDone = (event: Event) => {
      const detail = (event as CustomEvent<{ requestId: string; rows: Array<{ id: string; room: string }> }>).detail;
      if (!detail || detail.requestId !== requestId) return;
      window.clearTimeout(timer);
      document.removeEventListener('prize-ra-checkin-rows-done', onDone);
      resolve(detail.rows ?? null);
    };
    document.addEventListener('prize-ra-checkin-rows-done', onDone);
    document.dispatchEvent(new CustomEvent('prize-ra-checkin-rows', { detail: { requestId } }));
  });
}

function readyRoomCounts(
  plan: PlanList,
  listed: Array<{ id: string; room: string }> | null,
): { ready: number; total: number } {
  const readyOf = (id: string) =>
    plan.items.some((entry) => sameReservation(entry.reservationId, id) && entry.suggestion?.readyNow === true);
  if (listed?.length) {
    const seen = new Set<string>();
    let total = 0;
    let ready = 0;
    for (const row of listed) {
      const key = reservationKey(row.id);
      if (seen.has(key)) continue;
      seen.add(key);
      total += 1;
      if (readyOf(row.id)) ready += 1;
    }
    return { ready, total };
  }
  return {
    total: plan.items.length,
    ready: plan.items.filter((item) => item.suggestion?.readyNow).length,
  };
}

function ensureAssignCount(ready: number, total: number, before: HTMLElement) {
  if (total <= 0) {
    document.getElementById(ASSIGN_COUNT_ID)?.remove();
    return;
  }
  let label = document.getElementById(ASSIGN_COUNT_ID);
  if (!label || label.nextElementSibling !== before) {
    label?.remove();
    label = document.createElement('span');
    label.id = ASSIGN_COUNT_ID;
    label.className = 'sapMBarChild';
    before.insertAdjacentElement('beforebegin', label);
  }
  label.textContent = interpolate(msgs.emmaRoom.assignAllAvailable, { ready, total });
}

function ensureAssignAllButton(ready = 0, total = 0) {
  const express = findExpressCheckIn();
  if (!express) {
    document.getElementById(ASSIGN_ALL_ID)?.remove();
    document.getElementById(ASSIGN_COUNT_ID)?.remove();
    return;
  }
  let btn = document.getElementById(ASSIGN_ALL_ID) as HTMLButtonElement | null;
  if (btn?.nextElementSibling === express) {
    if (btn.dataset.busy !== '1' && btn.dataset.hold !== '1') setAssignAllText(msgs.emmaRoom.assignAll);
    ensureAssignCount(ready, total, btn);
    return;
  }
  btn?.remove();
  btn = document.createElement('button');
  btn.id = ASSIGN_ALL_ID;
  btn.type = 'button';
  btn.className = 'sapMBtnBase sapMBtn sapMBarChild';
  btn.innerHTML =
    `<span class="sapMBtnInner sapMBtnHoverable sapMFocusable sapMBtnEmphasized">` +
    `<span class="sapMBtnContent"><bdi></bdi></span></span>`;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void assignAllSuggestions();
  });
  express.insertAdjacentElement('beforebegin', btn);
  setAssignAllText(msgs.emmaRoom.assignAll);
  ensureAssignCount(ready, total, btn);
}

function listRowForBooking(booking: string): HTMLElement | null {
  const table = findCheckInListTable();
  if (!table) return null;
  for (const row of table.querySelectorAll<HTMLElement>('tbody tr.sapUiTableContentRow, tbody tr.sapUiTableTr')) {
    const id = bookingFromListRow(row);
    if (id && sameReservation(id, booking)) return row;
  }
  return null;
}

function mirrorAssignedRoom(rowSuggestion: ApiRoomSuggestion) {
  const row = listRowForBooking(rowSuggestion.reservationId);
  const table = row?.closest('table');
  if (!row || !table) return;
  const cols = resolveListColumns(table);
  const cell = cellByColIndex(row, cols.room);
  if (!cell) return;
  const display = rowSuggestion.roomNumber.padStart(4, '0');
  const text = cell.querySelector<HTMLElement>('.sapMText, a.sapMLnk');
  if (text && !text.closest(`[${ROW_ATTR}]`)) text.textContent = display;
  cell.querySelector(`[${ROW_ATTR}]`)?.remove();
}

async function assignAllSuggestions() {
  const btn = document.getElementById(ASSIGN_ALL_ID) as HTMLButtonElement | null;
  if (!btn || assigning || btn.dataset.busy === '1') return;
  const plan = await loadPlanList();
  const todo = plan.items.filter((item) => {
    if (!item.suggestion) return false;
    const row = listRowForBooking(item.reservationId);
    const table = row?.closest('table');
    if (!row || !table) return true;
    const cols = resolveListColumns(table);
    const cell = cellByColIndex(row, cols.room);
    return !cell || !roomFromListCell(cell);
  });
  if (!todo.length) return;
  assigning = true;
  btn.dataset.busy = '1';
  btn.disabled = true;
  btn.classList.add('sapMBtnDisabled');
  let done = 0;
  let failed = 0;
  try {
    for (const item of todo) {
      const suggestion = item.suggestion;
      if (!suggestion) continue;
      setAssignAllText(interpolate(msgs.emmaRoom.assignAllBusy, { done: done + failed, total: todo.length }));
      try {
        await acceptSuggestion(suggestion);
        done += 1;
        mirrorAssignedRoom(suggestion);
      } catch {
        failed += 1;
      }
    }
  } finally {
    assigning = false;
    btn.dataset.busy = '0';
    btn.disabled = false;
    btn.classList.remove('sapMBtnDisabled');
    btn.dataset.hold = '1';
    setAssignAllText(
      failed
        ? interpolate(msgs.emmaRoom.assignAllPartial, { done, failed })
        : interpolate(msgs.emmaRoom.assignAllDone, { count: done }),
    );
    window.setTimeout(() => {
      btn.dataset.hold = '0';
      setAssignAllText(msgs.emmaRoom.assignAll);
    }, 4000);
    planList = null;
    scheduleRefresh();
  }
}

function isCheckInListPage(): boolean {
  return Boolean(
    document.querySelector(
      '[id*="CheckInList"], [id*="checkInList.table"], [id*="tms.checkInList"]',
    ),
  );
}

function paintCheckInRows(plan: PlanList, missing?: Set<string>) {
  const table = findCheckInListTable();
  if (!table) return;
  painting = true;
  try {
    const cols = resolveListColumns(table);
    const rows = table.querySelectorAll<HTMLElement>(
      'tbody tr.sapUiTableContentRow, tbody tr.sapUiTableTr',
    );
    const rowSet = new Set(rows);
    const seen = new Set<HTMLElement>();
    const usedRooms = new Set<string>();

    for (const row of rows) {
      const roomCell = cellByColIndex(row, cols.room);
      const booking = bookingFromListRow(row);
      if (!booking) {
        roomCell?.querySelector(`[${ROW_ATTR}="row"]`)?.remove();
        continue;
      }
      const arrivalCell = cellByColIndex(row, cols.arrival);
      if (!roomCell) continue;

      const fixed = roomFromListCell(roomCell);
      const existing = roomCell.querySelector<HTMLElement>(`[${ROW_ATTR}="row"]`);

      if (fixed) {
        unassignedReportedAt.delete(reservationKey(booking));
        existing?.remove();
        continue;
      }

      const arrivalIso = arrivalIsoFromRow(row, arrivalCell);
      if (arrivalIso && !isDateToday(arrivalIso)) {
        existing?.remove();
        continue;
      }

      if (plan.error) {
        seen.add(ensureRowNote(roomCell, plan.error, true));
        continue;
      }

      const item = plan.items.find((rowItem) => sameReservation(rowItem.reservationId, booking));
      const roomKey = item?.suggestion ? item.suggestion.roomNumber.replace(/^0+/, '') : '';
      if (!item?.suggestion || (roomKey && usedRooms.has(roomKey))) {
        if (!item) missing?.add(booking);
        if (item) seen.add(ensureRowNote(roomCell, msgs.emmaRoom.noSuggestion, false));
        else if (!awaitingUnassigned) existing?.remove();
        continue;
      }
      usedRooms.add(roomKey);

      seen.add(ensureRowChip(roomCell, item.suggestion));
    }

    document.querySelectorAll(`[${ROW_ATTR}="row"]`).forEach((el) => {
      if (!(el instanceof HTMLElement) || seen.has(el)) return;
      const row = el.closest('tr.sapUiTableContentRow, tr.sapUiTableTr');
      if (!row || !rowSet.has(row as HTMLElement)) el.remove();
    });
  } finally {
    queueMicrotask(() => {
      painting = false;
      if (!listDirty) return;
      listDirty = false;
      scheduleListPaint();
    });
  }
}

function scheduleListPaint() {
  if (listPaintFrame) return;
  listPaintFrame = window.requestAnimationFrame(() => {
    listPaintFrame = 0;
    if (!planList) {
      scheduleRefresh();
      return;
    }
    paintCheckInRows(planList);
  });
}

function mutationInCheckInList(record: MutationRecord): boolean {
  const nodes = [record.target, ...record.addedNodes, ...record.removedNodes];
  return nodes.some((node) => {
    const el = node instanceof Element ? node : node.parentElement;
    return Boolean(el?.closest('table[id*="checkInList"], [id*="CheckInList"][id*="table"]'));
  });
}

async function scanCheckInList(missing?: Set<string>) {
  const table = findCheckInListTable();
  if (!table) {
    if (!isCheckInListPage()) {
      document.querySelectorAll(`[${ROW_ATTR}="row"]`).forEach((el) => el.remove());
      document.getElementById(ASSIGN_ALL_ID)?.remove();
      document.getElementById(ASSIGN_COUNT_ID)?.remove();
    } else {
      ensureAssignAllButton(0, 0);
    }
    return;
  }

  const plan = await loadPlanList();
  paintCheckInRows(plan, missing);
  const listed = await readCheckInRows();
  const counts = readyRoomCounts(plan, listed);
  ensureAssignAllButton(counts.ready, counts.total);
}

function clearDetailHost() {
  document.getElementById(HOST_ID)?.remove();
  lastKey = null;
  suggestion = null;
  suggestionLoading = false;
  statusText = '';
  statusWarn = false;
}

async function tickDetail(missing?: Set<string>) {
  const booking = getBookingNumber();
  const column = roomFieldColumn();

  if (!column || !booking) {
    clearDetailHost();
    return;
  }

  if (!detailEligible()) {
    clearDetailHost();
    return;
  }

  const alreadyPlaced = document.getElementById(HOST_ID)?.parentElement === column;
  const host = mountDetailHost(column);
  placeDetailChip();
  const key = booking;
  if (!alreadyPlaced && host.dataset.key === key) renderHost(host);
  if (host.dataset.key === key || detailInflight.has(key)) return;
  detailInflight.add(key);
  const bookingChanged = lastKey !== key;
  lastKey = key;
  if (bookingChanged) {
    statusText = '';
    statusWarn = false;
  }
  suggestionLoading = true;
  renderHost(host);
  try {
    const plan = await loadPlanList();
    if (lastKey !== key) return;
    if (plan.error) {
      suggestion = null;
      statusText = plan.error;
      statusWarn = true;
    } else {
      suggestion = suggestionForReservation(plan.items, booking);
      if (!suggestion) {
        const inPlan = plan.items.some((rowItem) => sameReservation(rowItem.reservationId, booking));
        if (!inPlan) {
          missing?.add(booking);
          statusText = '';
          statusWarn = false;
        } else {
          statusText = msgs.emmaRoom.noSuggestion;
          statusWarn = true;
        }
      }
    }
    host.dataset.key = key;
  } catch (err) {
    if (lastKey !== key) return;
    suggestion = null;
    statusText = suggestionErrorText(err);
    statusWarn = true;
    host.dataset.key = key;
  } finally {
    suggestionLoading = false;
    detailInflight.delete(key);
  }
  if (lastKey === key) renderHost(host);
}

async function tick() {
  if (tickRunning) {
    tickQueued = true;
    return;
  }
  tickRunning = true;
  try {
    if (!isLikelyEmmaPage()) {
      clearDetailHost();
      document.querySelectorAll(`[${ROW_ATTR}="row"]`).forEach((el) => el.remove());
      return;
    }

    ensureStyles();
    const missing = new Set<string>();
    awaitingUnassigned = false;
    await scanCheckInList(missing);
    await tickDetail(missing);
    if (missing.size) {
      awaitingUnassigned = true;
      const host = document.getElementById(HOST_ID);
      if (host) renderHost(host);
      const updated = await reportUnassigned([...missing]);
      awaitingUnassigned = false;
      if (updated) {
        if (host) delete host.dataset.key;
        await scanCheckInList();
        await tickDetail();
      } else if (host) {
        renderHost(host);
      }
    }
  } finally {
    tickRunning = false;
    if (tickQueued) {
      tickQueued = false;
      scheduleRefresh();
    }
  }
}

function scheduleRefresh() {
  if (refreshTimer) window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => {
    void tick();
  }, 350);
}

export function startEmmaRoomSuggestWatcher() {
  void loadExtensionLocale().then((l) => {
    msgs = getMessages(l);
    lastKey = null;
    scheduleRefresh();
  });
  watchExtensionLocale((l) => {
    msgs = getMessages(l);
    lastKey = null;
    scheduleRefresh();
  });

  void tick();

  const place = () => {
    placeDetailChip();
    scheduleListPaint();
  };
  window.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);

  window.addEventListener('hashchange', () => {
    lastKey = null;
    suggestion = null;
    document.getElementById(HOST_ID)?.removeAttribute('data-key');
    scheduleRefresh();
  });

  const obs = new MutationObserver((mutations) => {
    if (painting) {
      listDirty = true;
      return;
    }
    let listChanged = false;
    for (const m of mutations) {
      const t = m.target;
      if (
        t instanceof Element &&
        (t.id === HOST_ID ||
          t.id === STYLE_ID ||
          t.id === ASSIGN_ALL_ID ||
          t.id === ASSIGN_COUNT_ID ||
          t.closest(`[${ROW_ATTR}]`) ||
          t.closest(`#${ASSIGN_ALL_ID}`) ||
          t.closest(`#${ASSIGN_COUNT_ID}`))
      ) {
        continue;
      }
      const added = [...m.addedNodes];
      if (
        added.length > 0 &&
        added.every(
          (node) =>
            node instanceof Element &&
            (node.id === HOST_ID ||
              node.id === STYLE_ID ||
              node.id === ASSIGN_ALL_ID ||
              node.id === ASSIGN_COUNT_ID ||
              node.hasAttribute(ROW_ATTR)),
        )
      ) {
        continue;
      }
      if (mutationInCheckInList(m)) {
        listChanged = true;
        continue;
      }
      scheduleRefresh();
      return;
    }
    if (listChanged) scheduleListPaint();
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });

  return () => {
    obs.disconnect();
    if (refreshTimer) window.clearTimeout(refreshTimer);
    clearDetailHost();
    document.querySelectorAll(`[${ROW_ATTR}="row"]`).forEach((el) => el.remove());
    document.getElementById(STYLE_ID)?.remove();
  };
}
