/**
 * BernTicket activation codes in EMMA list surfaces:
 * - Check-in list: next to each reservation number
 * - Room status tiles: chip on occupied room tiles
 * - Room status detail panel (click room): large code display
 */
import { intlLocale } from '@housekeeping/shared';
import {
  clearBtCodeCache,
  normalizeBooking,
  peekBookingTicket,
  resolveBookingTicket,
  signInChanged,
  type BtLookup,
} from '../lib/bt-code-cache';
import {
  BT_ICON,
  bindCodeCopy,
  btBaseCss,
  chipHtml,
  codeButtonHtml,
  escapeHtml,
  ticketMeta,
  ticketTone,
} from '../lib/bt-emma-ui';
import { emmaLarge, emmaShows, emmaZoom, onEmmaDisplayChange } from '../lib/emma-display';
import {
  getMessages,
  loadExtensionLocale,
  watchExtensionLocale,
  type ExtensionMessages,
} from '../i18n';

let msgs: ExtensionMessages = getMessages('de');
let intl = intlLocale('de');

const STYLE_ID = 'prize-bt-list-style';
const CHIP_ATTR = 'data-prize-bt-chip';

let refreshTimer: number | null = null;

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

function findRoomStatusTiles(): HTMLElement[] {
  const found = new Set<HTMLElement>();
  const selectors = [
    '.sapMGT.roomTiles',
    '.sapMGT.roomTiles2',
    '.sapMGT[id*="roomstatus.roomsHBox"]',
    '.sapMGT[id*="RoomStatus"][id*="roomsHBox"]',
    '[id*="zey_rs_room_status"] .sapMGT',
    '[id*="---RoomStatus--"] .sapMGT',
    '[id*="RoomStatus--roomstatus"] .sapMGT',
  ];
  for (const sel of selectors) {
    try {
      for (const el of document.querySelectorAll<HTMLElement>(sel)) {
        // Prefer the tile root itself
        const tile = el.classList.contains('sapMGT') ? el : el.closest<HTMLElement>('.sapMGT');
        if (tile) found.add(tile);
      }
    } catch {
      // ignore invalid selectors
    }
  }
  return [...found];
}

function ensureStyles() {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.documentElement.appendChild(style);
  }
  if (style.dataset.v === '10') return;
  style.dataset.v = '10';
  style.textContent = `
    [${CHIP_ATTR}]{
      display:block !important;
      margin-top:0.12rem;
      line-height:1.15;
      max-width:100%;
      pointer-events:auto;
      z-index:5;
      position:relative;
    }
    /* Check-in list: BELOW reservation number — do not sit in the number hbox */
    [${CHIP_ATTR}][data-surface="list"]{
      zoom:${emmaZoom('btList')};
      display:flex !important;
      align-items:center;
      gap:0.3rem;
      margin:0.2rem 0 0 0 !important;
      max-width:100%;
      flex-shrink:0;
    }
    .sapUiTableCellInner:has([${CHIP_ATTR}]),
    .sapUiTableDataCell:has([${CHIP_ATTR}]),
    .sapMVBox:has([${CHIP_ATTR}]),
    .sapMHBox:has([${CHIP_ATTR}]){
      overflow:visible !important;
    }
    /* Enlarged: the row grows with the chip, and "eingelöst …" moves below instead of cutting off the code */
    ${emmaLarge('btList')} .sapUiTableCellInner:has([${CHIP_ATTR}][data-surface="list"]){
      max-height:none !important;
    }
    ${emmaLarge('btList')} [${CHIP_ATTR}][data-surface="list"]{flex-wrap:wrap}
    /* Room Status: chip on tile root so SAP content re-renders do not wipe it */
    .sapMGT.roomTiles,
    .sapMGT.roomTiles2,
    .sapMGT[id*="roomsHBox"]{
      position:relative !important;
      overflow:visible !important;
    }
    [${CHIP_ATTR}][data-surface="room"]{
      zoom:${emmaZoom('btRooms')};
      position:absolute !important;
      left:0.4rem;
      bottom:0.35rem;
      margin:0 !important;
      z-index:30;
      max-width:calc(100% - 0.8rem);
    }
    /* Room Status detail panel (click a room): flat card like the check-in toolbar */
    [${CHIP_ATTR}][data-surface="room-detail"]{
      zoom:${emmaZoom('btRooms')};
      display:flex !important;
      flex-direction:column;
      align-items:flex-start;
      gap:0.45rem;
      margin:0.65rem 0.75rem 0.35rem !important;
      padding:0.7rem 0.85rem;
      background:#F7F8FA;
      border:1px solid #E4E8EE;
      border-radius:0.625rem;
      box-shadow:none;
      position:relative !important;
      left:auto !important;
      bottom:auto !important;
      max-width:min(100%, 20rem);
      z-index:10;
    }
    [${CHIP_ATTR}][data-surface="room-detail"] .pb-bt-code{font-size:1.25rem}
    [${CHIP_ATTR}][data-surface="room-detail"] .pb-bt-meta{white-space:normal}
    ${btBaseCss(`[${CHIP_ATTR}]`)}
  `;
}

function bookingFromTexts(root: HTMLElement): string | null {
  for (const el of root.querySelectorAll('.sapMText, a.sapMLnk, .sapMLabel bdi')) {
    if (el.closest(`[${CHIP_ATTR}]`)) continue;
    const t = (el.textContent || '').trim();
    if (/^\d{6,}$/.test(t)) return normalizeBooking(t);
  }
  return null;
}

function bookingFromCell(cell: HTMLElement): string | null {
  return bookingFromTexts(cell);
}

function bookingFromRoomTile(tile: HTMLElement): string | null {
  // Guest/reservation lives in tile content — ignore room number labels (4 digits).
  const content =
    tile.querySelector<HTMLElement>('.sapMTileCntContent') ||
    tile.querySelector<HTMLElement>('.sapMGTContent') ||
    tile.querySelector<HTMLElement>('[class*="appInfo"]') ||
    tile;
  return bookingFromTexts(content);
}

/**
 * Mount on the tile root (.sapMGT), not inside .sapMGTContent.
 * SAP frequently re-renders tile body and would wipe chips mounted there.
 */
function ensureRoomTileChip(tile: HTMLElement, booking: string): HTMLElement {
  // Prefer direct child of tile root (survives content refresh)
  let host = tile.querySelector<HTMLElement>(`:scope > [${CHIP_ATTR}]`);
  if (!host) {
    // Migrate old chips that were injected into content
    const nested = tile.querySelector<HTMLElement>(`[${CHIP_ATTR}]`);
    if (nested) {
      host = nested;
      tile.appendChild(host);
    }
  }
  if (host) {
    if (host.dataset.booking !== booking) {
      host.dataset.booking = booking;
      host.dataset.state = '';
      host.dataset.view = '';
      host.innerHTML = '';
    }
    host.dataset.surface = 'room';
    if (host.parentElement !== tile) tile.appendChild(host);
    return host;
  }

  host = document.createElement('div');
  host.setAttribute(CHIP_ATTR, '1');
  host.dataset.booking = booking;
  host.dataset.surface = 'room';
  tile.appendChild(host);
  return host;
}

function tileLooksOccupied(tile: HTMLElement): boolean {
  return Boolean(
    tile.querySelector(
      '.sapFAvatar, .sapMAvatar, [class*="Avatar"], .roomTitle, .sapMObjStatus',
    ),
  );
}

function reservationCellFromRow(row: HTMLElement): HTMLElement | null {
  // Exact -col0 (avoid matching -col10 via loose selectors)
  const re = /-col0$/;
  for (const el of row.querySelectorAll<HTMLElement>('[id*="-col"]')) {
    if (re.test(el.id)) return el;
  }
  return (
    row.querySelector<HTMLElement>('td.sapUiTableCellFirst') ||
    row.querySelector<HTMLElement>('td.sapUiTableDataCell')
  );
}

/**
 * Mount under the reservation number (not inside the number hbox — that shifts/wraps the id).
 */
function ensureListRowChip(cell: HTMLElement, booking: string): HTMLElement {
  let bookingEl: HTMLElement | null = null;
  for (const el of cell.querySelectorAll<HTMLElement>('.sapMText, a.sapMLnk')) {
    if (el.closest(`[${CHIP_ATTR}]`)) continue;
    if (/^\d{6,}$/.test((el.textContent || '').trim())) {
      bookingEl = el;
      break;
    }
  }

  // Vertical stack: the VBox that holds the reservation row
  const vbox =
    (bookingEl?.closest('.sapMVBox') as HTMLElement | null) ||
    cell.querySelector<HTMLElement>('.sapMVBox') ||
    cell.querySelector<HTMLElement>('.sapUiTableCellInner') ||
    cell;

  // Insert after the hbox that contains the reservation number
  const after =
    (bookingEl?.closest('.sapMHBox') as HTMLElement | null) ||
    vbox.querySelector<HTMLElement>(':scope > .sapMHBox');

  let host = cell.querySelector<HTMLElement>(`[${CHIP_ATTR}]`);
  if (host) {
    if (host.dataset.booking !== booking) {
      host.dataset.booking = booking;
      host.dataset.state = '';
      host.dataset.view = '';
      host.innerHTML = '';
    }
    host.dataset.surface = 'list';
    if (host.parentElement !== vbox) {
      if (after && after.parentElement === vbox) {
        after.insertAdjacentElement('afterend', host);
      } else {
        vbox.appendChild(host);
      }
    } else if (after && host.previousElementSibling !== after) {
      after.insertAdjacentElement('afterend', host);
    }
    return host;
  }

  host = document.createElement('div');
  host.setAttribute(CHIP_ATTR, '1');
  host.dataset.booking = booking;
  host.dataset.surface = 'list';
  if (after && after.parentElement === vbox) {
    after.insertAdjacentElement('afterend', host);
  } else {
    vbox.appendChild(host);
  }
  return host;
}

function isCheckInListPage(): boolean {
  return Boolean(
    document.querySelector(
      '[id*="CheckInList"], [id*="checkInList.table"], [id*="tms.checkInList"]',
    ),
  );
}

type ChipView = BtLookup | { kind: 'loading' };

/** Compact text of what a chip shows, so a re-scan only repaints when it changed. */
function viewKey(view: ChipView): string {
  if (view.kind !== 'ticket') return view.kind;
  const t = view.ticket;
  return ['ticket', t.code ?? '', ticketTone(t), ticketMeta(t, msgs, intl, true)].join('|');
}

function brandHtml(): string {
  return `<span class="pb-bt-brand">${BT_ICON.ticket}<span>${escapeHtml(msgs.emmaBt.brand)}</span></span>`;
}

/**
 * Paints one surface. The check-in list says "kein Ticket" and names redeemed or
 * cancelled tickets; room tiles stay quiet unless there is a code; the room
 * detail card always says what it knows.
 */
function paintChip(host: HTMLElement, booking: string, view: ChipView) {
  host.setAttribute(CHIP_ATTR, '1');
  host.dataset.booking = booking;
  host.dataset.state = view.kind;
  host.dataset.view = viewKey(view);
  const surface = host.dataset.surface;

  if (surface === 'room-detail') {
    let body: string;
    if (view.kind === 'loading') {
      body = `<span class="pb-bt-skel" role="status" aria-label="${escapeHtml(msgs.emmaBt.loading)}"></span>`;
    } else if (view.kind === 'ticket' && view.ticket.code) {
      const t = view.ticket;
      body =
        codeButtonHtml(t.code!, ticketTone(t), msgs) +
        `<span class="pb-bt-meta">${escapeHtml(ticketMeta(t, msgs, intl, true))}</span>`;
    } else {
      const text =
        view.kind === 'ticket'
          ? msgs.bernticket.noActivationCode
          : view.kind === 'none'
            ? msgs.emmaBt.noTicket
            : view.kind === 'signedOut'
              ? msgs.emmaBt.loginHint
              : msgs.emmaBt.unreachable;
      body = `<span class="pb-bt-muted">${escapeHtml(text)}</span>`;
    }
    host.innerHTML = brandHtml() + body;
  } else if (view.kind === 'loading') {
    host.innerHTML = `<span class="pb-bt-chip-skel" role="status" aria-label="${escapeHtml(msgs.emmaBt.loading)}"></span>`;
  } else if (view.kind === 'ticket' && view.ticket.code) {
    const t = view.ticket;
    const tone = ticketTone(t);
    const meta = ticketMeta(t, msgs, intl, true);
    const note = surface === 'list' && tone !== 'open' ? `<span class="pb-bt-chip-note">${escapeHtml(ticketMeta(t, msgs, intl))}</span>` : '';
    host.innerHTML = chipHtml(t.code!, tone, `${meta} · ${msgs.emmaBt.clickToCopy}`, msgs) + note;
  } else if (view.kind === 'none' && surface === 'list') {
    host.innerHTML = `<span class="pb-bt-chip-note">${escapeHtml(msgs.emmaBt.listNone)}</span>`;
  } else {
    host.innerHTML = '';
  }

  const codeBtn = host.querySelector<HTMLElement>('.pb-bt-code, .pb-bt-chip');
  if (codeBtn && view.kind === 'ticket' && view.ticket.code) bindCodeCopy(codeBtn, view.ticket.code, msgs);
}

function ensureChipHost(
  parent: HTMLElement,
  booking: string,
  mode: 'list' | 'room',
  after: HTMLElement | null = null,
): HTMLElement {
  let host = parent.querySelector<HTMLElement>(`:scope > [${CHIP_ATTR}]`);
  if (!host) {
    host = parent.querySelector<HTMLElement>(`[${CHIP_ATTR}]`);
  }
  if (host) {
    if (host.dataset.booking !== booking) {
      host.dataset.booking = booking;
      host.dataset.state = '';
      host.dataset.view = '';
      host.innerHTML = '';
    }
    host.dataset.surface = mode;
    if (after && after.parentElement === parent && host.previousElementSibling !== after) {
      after.insertAdjacentElement('afterend', host);
    }
    return host;
  }

  host = document.createElement('div');
  host.setAttribute(CHIP_ATTR, '1');
  host.dataset.booking = booking;
  host.dataset.surface = mode;

  if (after && after.parentElement === parent) {
    after.insertAdjacentElement('afterend', host);
  } else if (mode === 'list') {
    // Prefer after the reservation-number hbox so the chip sits under the id
    const firstRow =
      parent.querySelector(':scope > .sapMHBox') || parent.querySelector(':scope > .sapMFlexItem');
    if (firstRow?.parentElement === parent) {
      firstRow.insertAdjacentElement('afterend', host);
    } else {
      parent.appendChild(host);
    }
  } else {
    parent.appendChild(host);
  }
  return host;
}

async function hydrateChip(host: HTMLElement, booking: string) {
  const painted = host.dataset.booking === booking && Boolean(host.dataset.view) && host.dataset.state !== 'loading';
  const cached = peekBookingTicket(booking);

  if (cached) {
    if (!painted || host.dataset.view !== viewKey(cached)) paintChip(host, booking, cached);
    return;
  }

  // Nothing fresh in the cache: look it up. A chip that already shows something
  // keeps it until the answer is there (no flicker on SAP re-renders).
  if (!painted) paintChip(host, booking, { kind: 'loading' });
  const lookup = await resolveBookingTicket(booking);
  if (host.dataset.booking !== booking) return;
  if (!document.documentElement.contains(host)) return;
  if (host.dataset.view !== viewKey(lookup)) paintChip(host, booking, lookup);
}

function scanCheckInList() {
  const table = findCheckInListTable();
  if (!table) {
    if (!isCheckInListPage()) {
      document.querySelectorAll(`[${CHIP_ATTR}][data-surface="list"]`).forEach((el) => el.remove());
    }
    return;
  }

  const rows = table.querySelectorAll<HTMLElement>(
    'tbody tr.sapUiTableContentRow, tbody tr.sapUiTableTr',
  );
  const keep = new Set<HTMLElement>();
  const rowSet = new Set(rows);

  for (const row of rows) {
    const cell = reservationCellFromRow(row);
    if (!cell) continue;

    const booking = bookingFromCell(cell);
    const existing = cell.querySelector<HTMLElement>(`[${CHIP_ATTR}]`);

    if (!booking) {
      if (existing?.dataset.state === 'ticket') keep.add(existing);
      continue;
    }

    const host = ensureListRowChip(cell, booking);
    keep.add(host);
    void hydrateChip(host, booking);
  }

  document.querySelectorAll<HTMLElement>(`[${CHIP_ATTR}][data-surface="list"]`).forEach((el) => {
    if (keep.has(el)) return;
    const row = el.closest('tr.sapUiTableContentRow, tr.sapUiTableTr');
    if (!row || !rowSet.has(row as HTMLElement)) el.remove();
  });
}

function isRoomStatusPage(): boolean {
  return Boolean(
    document.querySelector(
      [
        '[id*="RoomStatus"]',
        '[id*="zey_rs_room_status"]',
        '[id*="roomstatus.roomsHBox"]',
        '.sapMGT.roomTiles',
        '.sapMGT.roomTiles2',
      ].join(', '),
    ),
  );
}

function scanRoomStatusTiles() {
  const tiles = findRoomStatusTiles();
  const tileSet = new Set(tiles);

  // Do not wipe chips when tile query briefly returns empty mid-render
  if (tiles.length === 0) {
    if (!isRoomStatusPage()) {
      document.querySelectorAll(`[${CHIP_ATTR}][data-surface="room"]`).forEach((el) => el.remove());
    }
    return;
  }

  const keep = new Set<HTMLElement>();

  for (const tile of tiles) {
    const booking = bookingFromRoomTile(tile);
    const existing = tile.querySelector<HTMLElement>(`[${CHIP_ATTR}]`);

    if (!booking) {
      // Mid-render: keep an already-resolved chip on occupied-looking tiles
      if (existing?.dataset.state === 'ticket' && tileLooksOccupied(tile)) {
        keep.add(existing);
        continue;
      }
      existing?.remove();
      continue;
    }

    const host = ensureRoomTileChip(tile, booking);
    keep.add(host);
    void hydrateChip(host, booking);
  }

  document.querySelectorAll<HTMLElement>(`[${CHIP_ATTR}][data-surface="room"]`).forEach((el) => {
    if (keep.has(el)) return;
    const tile = el.closest('.sapMGT');
    // Only drop orphans that are not on a live room tile
    if (!tile || !tileSet.has(tile as HTMLElement)) el.remove();
  });
}

/** Room detail side/panel that opens when clicking a room tile ("Room 0024", Reservation link). */
function findRoomDetailPanel(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(
    '.sapMPageEnableScrolling, section.sapMPageEnableScrolling, [id$="-cont"].sapUiScrollDelegate',
  );
  for (const panel of candidates) {
    // Skip main room-grid pages that are only the tile board
    if (panel.querySelector('.sapMGT.roomTiles, .sapMGT.roomTiles2')) continue;

    const titleEl = panel.querySelector('.sapMTitle, .sapMTitle-inner, [class*="sapMTitle"]');
    const title = (titleEl?.textContent || '').replace(/\s+/g, ' ').trim();
    const looksLikeRoom =
      /^room\s+\d+/i.test(title) ||
      /^zimmer\s+\d+/i.test(title) ||
      Boolean(
        [...panel.querySelectorAll('bdi, .sapMBtnContent')].some((el) =>
          /check\s*out|change\s*room\s*status/i.test((el.textContent || '').trim()),
        ),
      );
    if (!looksLikeRoom) continue;

    // Must have a reservation number (occupied) — vacant rooms get no chip
    if (bookingFromRoomDetail(panel)) return panel;
  }
  return null;
}

function bookingFromRoomDetail(root: HTMLElement): string | null {
  // Prefer the value next to the "Reservation" label
  for (const lab of root.querySelectorAll('.sapMLabel, .sapMLabel bdi')) {
    const t = (lab.textContent || '').replace(/\s+/g, ' ').trim().replace(/:$/, '');
    if (!/^(reservation|reservierung)$/i.test(t)) continue;
    const row =
      lab.closest('[class*="wrapperfor"]')?.parentElement ||
      lab.closest('.sapUiFormResGridCont') ||
      lab.closest('.sapUiRespGrid') ||
      root;
    for (const a of row.querySelectorAll('a.sapMLnk')) {
      const n = (a.textContent || '').trim();
      if (/^\d{6,}$/.test(n)) return normalizeBooking(n);
    }
  }
  for (const a of root.querySelectorAll('a.sapMLnk')) {
    const n = (a.textContent || '').trim();
    if (/^\d{6,}$/.test(n)) return normalizeBooking(n);
  }
  return null;
}

function ensureRoomDetailChip(panel: HTMLElement, booking: string): HTMLElement {
  let host = panel.querySelector<HTMLElement>(`[${CHIP_ATTR}][data-surface="room-detail"]`);
  if (host) {
    if (host.dataset.booking !== booking) {
      host.dataset.booking = booking;
      host.dataset.state = '';
      host.dataset.view = '';
      host.innerHTML = '';
    }
    return host;
  }

  host = document.createElement('div');
  host.setAttribute(CHIP_ATTR, '1');
  host.dataset.booking = booking;
  host.dataset.surface = 'room-detail';
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', msgs.emmaBt.brand);

  // Place under the header (Room title + Check Out) and above the form
  const header = panel.querySelector<HTMLElement>(':scope > .sapMHBox');
  const form = panel.querySelector<HTMLElement>('.sapUiForm, [role="form"]');
  if (header?.parentElement === panel) {
    header.insertAdjacentElement('afterend', host);
  } else if (form) {
    form.insertAdjacentElement('beforebegin', host);
  } else {
    panel.insertBefore(host, panel.firstChild);
  }
  return host;
}

function scanRoomDetailPanel() {
  const panel = findRoomDetailPanel();
  if (!panel) {
    document
      .querySelectorAll(`[${CHIP_ATTR}][data-surface="room-detail"]`)
      .forEach((el) => el.remove());
    return;
  }

  const booking = bookingFromRoomDetail(panel);
  if (!booking) {
    document
      .querySelectorAll(`[${CHIP_ATTR}][data-surface="room-detail"]`)
      .forEach((el) => el.remove());
    return;
  }

  const host = ensureRoomDetailChip(panel, booking);
  void hydrateChip(host, booking);
}

function removeChips(surface: 'list' | 'room' | 'room-detail') {
  document.querySelectorAll(`[${CHIP_ATTR}][data-surface="${surface}"]`).forEach((el) => el.remove());
}

/** Places switched off in the panel get no chips, and their tickets are not looked up either. */
function scanAndMount() {
  ensureStyles();
  if (emmaShows('btList')) scanCheckInList();
  else removeChips('list');
  if (emmaShows('btRooms')) {
    scanRoomStatusTiles();
    scanRoomDetailPanel();
  } else {
    removeChips('room');
    removeChips('room-detail');
  }
}

function scheduleRefresh() {
  if (refreshTimer) window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => {
    scanAndMount();
  }, 280);
}

export function startEmmaBernTicketListWatcher() {
  const repaintAll = () => {
    document.querySelectorAll(`[${CHIP_ATTR}]`).forEach((el) => {
      if (el instanceof HTMLElement) el.dataset.view = '';
    });
    scheduleRefresh();
  };
  void loadExtensionLocale().then((l) => {
    msgs = getMessages(l);
    intl = intlLocale(l);
    repaintAll();
  });
  watchExtensionLocale((l) => {
    msgs = getMessages(l);
    intl = intlLocale(l);
    repaintAll();
  });
  const stopDisplay = onEmmaDisplayChange(scanAndMount);

  scanAndMount();

  window.addEventListener('hashchange', () => scheduleRefresh());

  const obs = new MutationObserver((mutations) => {
    for (const m of mutations) {
      const t = m.target;
      if (!(t instanceof Element)) continue;
      // Ignore our chips / style, and ignore mutations that only touch our chip subtrees
      if (t.id === STYLE_ID || t.closest(`[${CHIP_ATTR}]`)) continue;
      if (
        m.type === 'childList' &&
        [...m.addedNodes, ...m.removedNodes].every(
          (n) =>
            n instanceof Element &&
            (n.matches(`[${CHIP_ATTR}]`) || n.closest(`[${CHIP_ATTR}]`)),
        )
      ) {
        continue;
      }
      scheduleRefresh();
      return;
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (signInChanged(changes)) {
        clearBtCodeCache();
        repaintAll();
      }
    });
  } catch {
    // ignore
  }

  return () => {
    obs.disconnect();
    stopDisplay();
    if (refreshTimer) window.clearTimeout(refreshTimer);
    document.getElementById(STYLE_ID)?.remove();
    document.querySelectorAll(`[${CHIP_ATTR}]`).forEach((el) => el.remove());
  };
}
