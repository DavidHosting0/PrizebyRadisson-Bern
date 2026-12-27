/**
 * Injects BernTicket into EMMA check-in footer toolbar (centered).
 * When that leiste is missing (e.g. reservation detail), shows a small fixed
 * chip at the bottom so the activation code is always visible for a booking.
 */
import { intlLocale } from '@housekeeping/shared';
import {
  clearBtCodeCache,
  forgetBooking,
  signInChanged,
  peekBookingTicket,
  putBookingTicket,
  resolveBookingTicket,
  type BtLookup,
} from '../lib/bt-code-cache';
import type { BtTicket } from '../lib/bernticket-api';
import {
  BT_ICON,
  bindCodeCopy,
  btBaseCss,
  codeButtonHtml,
  escapeHtml,
  ticketMeta,
  ticketTone,
} from '../lib/bt-emma-ui';
import { addDaysIso, localTodayIso, parseEmmaDate } from '../lib/emma-dates';
import { emmaLarge, emmaShows, emmaZoom, onEmmaDisplayChange, type EmmaPlace } from '../lib/emma-display';
import { fetchEmmaStayDefaults, isPlaceholderGuestName } from '../lib/emma-odata';
import { HRS_ID, hrsAddressCss } from '../lib/hrs-emma-ui';
import { showHrsAddress } from './emma-hrs-address';
import {
  DIALOG_ID,
  closeCreateDialog,
  openCreateDialog,
  openDialogBooking,
  type CreateDefaults,
  type FieldSource,
} from './emma-bernticket-dialog';
import {
  getMessages,
  loadExtensionLocale,
  watchExtensionLocale,
  type ExtensionMessages,
} from '../i18n';

let msgs: ExtensionMessages = getMessages('de');
let intl = intlLocale('de');

const HOST_ID = 'prize-bt-checkin-host';
const STYLE_ID = 'prize-bt-checkin-style';
const FALLBACK_ID = 'prize-bt-fallback-bar';
/** Holds the bottom chips when the toolbar is absent: HRS address, BernTicket. */
const DOCK_ID = 'prize-emma-dock';

function isListSurfaceWithoutSingleBooking(): boolean {
  // Pages that show many reservation numbers — do not pick the first for the detail chip.
  return Boolean(
    document.querySelector(
      [
        '[id*="CheckInList"][id*="checkInList.table"]',
        '[id*="tms.checkInList.table"]',
        '[id*="RoomStatus"]',
        '[id*="room_status"]',
        '[id*="roomstatus.roomsHBox"]',
        '.sapMGT.roomTiles',
        '.sapMGT.roomTiles2',
        '[id*="zey_rs_room_status"]',
      ].join(', '),
    ),
  );
}

function getBookingFromUrl(): string | null {
  const haystack = `${window.location.hash}\n${window.location.href}\n${document.title}`;
  const patterns = [
    /ReservationId='(\d+)'/i,
    /ReservationId=(\d+)/i,
    /reservationId[=:]['"]?(\d+)/i,
  ];
  for (const re of patterns) {
    const m = haystack.match(re);
    if (m) return m[1].replace(/^0+/, '') || m[1];
  }
  return null;
}

function getBookingNumber(): string | null {
  const fromUrl = getBookingFromUrl();
  if (fromUrl) return fromUrl;

  // Check-in list / room status: many reservation numbers — per-row/tile injectors handle those.
  if (isListSurfaceWithoutSingleBooking()) return null;

  for (const a of document.querySelectorAll(
    'a.sapMLnk, span.sapMText, span.sapMObjStatusText, .sapMTitle, .sapMObjStatusTitle',
  )) {
    const t = (a.textContent || '').trim();
    if (/^\d{6,}$/.test(t)) return t.replace(/^0+/, '') || t;
  }

  const title = document.querySelector(
    '.sapUxAPObjectPageHeaderContent .sapMTitle, .sapFDynamicPageTitleMain .sapMTitle, .sapFDynamicPageTitleMainHeading .sapMTitle',
  );
  const tm = (title?.textContent || '').match(/\b(\d{6,})\b/);
  if (tm) return tm[1].replace(/^0+/, '') || tm[1];

  return null;
}

/** SAP busy / loading overlay — keep bottom chip visible during transitions. */
function isEmmaBusy(): boolean {
  return Boolean(
    document.querySelector(
      [
        '.sapUiLocalBusyIndicator:not([style*="display: none"])',
        '.sapUiBusy',
        '.sapMBusyDialog',
        '.sapUiBlockLayer',
        '.sapUiBLy',
        '.sapUiLocalBusyIndicatorAnimation',
        '[class*="BusyIndicator"]:not([style*="display: none"])',
      ].join(', '),
    ),
  );
}

/** Only the real check-in footer — not generic ObjectPage footers on reservation detail. */
function findCheckinToolbar(): HTMLElement | null {
  const selectors = [
    '[id$="tms.checkinToolbar"]',
    '[id*="tms.checkinToolbar"]',
    '[id*="CheckInDetail"][id*="checkinToolbar" i]',
    '[id*="CheckInDetail"][id*="CheckinToolbar" i]',
    '[id*="checkinToolbar"]',
  ];
  for (const sel of selectors) {
    try {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) return el;
    } catch {
      // some engines reject "i" in attribute selectors
    }
  }
  return null;
}

/**
 * SAP keeps earlier pages and apps in the DOM, hidden (NavContainer, launchpad).
 * Only what is on screen belongs to the booking being shown.
 */
function isShown(el: Element): boolean {
  return el.getClientRects().length > 0 && !el.closest('[data-prize-bernticket]');
}

function firstShown<T extends Element>(selector: string): T | null {
  for (const el of document.querySelectorAll<T>(selector)) {
    if (isShown(el)) return el;
  }
  return null;
}

function findCheckinHeader(): HTMLElement | null {
  return (
    firstShown<HTMLElement>('[id$="tms.checkinheaderContent"]') ||
    firstShown<HTMLElement>('[id*="checkinheaderContent"]') ||
    firstShown<HTMLElement>('[id*="CheckInDetail"][id*="headerContent"]')
  );
}

/** Elements that are a field label (also the end of the previous field). */
const REAL_LABEL = '.sapMLabel, label, .sapMObjectAttributeTitle';
const LABEL_TEXT = `${REAL_LABEL}, .sapMLabelTextWrapper, bdi`;
const VALUE_SELECTOR = [
  '.sapUiCompSmartFieldValue',
  '.sapMText',
  '.sapMObjectAttributeText',
  '.sapMObjStatusText',
  'a.sapMLnk',
  'input.sapMInputBaseInner',
  'input[type="text"]',
  'textarea',
].join(', ');

function labelText(el: Element): string {
  return (el.textContent || '').replace(/\s+/g, ' ').trim().replace(/\s*:\s*$/, '');
}

/**
 * Value of the visible field labelled `labelRe`. The value must sit after its
 * label and before the next label, so an empty field never yields its neighbour's value.
 */
function fieldTextNearLabel(root: ParentNode, labelRe: RegExp): string | null {
  let boundaries: Element[] | null = null;
  const tried = new Set<Element>();
  for (const el of root.querySelectorAll(LABEL_TEXT)) {
    if (el.closest('button, .sapMBtn')) continue;
    const lab = el.closest(REAL_LABEL) || el;
    if (tried.has(lab)) continue;
    tried.add(lab);
    if (!isShown(lab) || !labelRe.test(labelText(lab))) continue;

    boundaries ??= [...document.querySelectorAll(REAL_LABEL)].filter(isShown);
    const next =
      boundaries.find(
        (b) =>
          b !== lab &&
          !lab.contains(b) &&
          !b.contains(lab) &&
          Boolean(lab.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING),
      ) || null;

    let scope: Element | null = lab;
    for (let i = 0; i < 6 && scope; i++) {
      for (const c of scope.querySelectorAll(VALUE_SELECTOR)) {
        if (lab.contains(c)) continue;
        if (!(lab.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        if (next && !(next.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_PRECEDING)) continue;
        if (!isShown(c)) continue;
        const raw =
          c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement
            ? c.value
            : c.textContent || '';
        const cleaned = raw.replace(/\s+/g, ' ').trim();
        if (cleaned && !labelRe.test(cleaned)) return cleaned;
      }
      scope = scope.parentElement;
    }
  }
  return null;
}

function scrapeDomStayDates(): { from: string | null; to: string | null } {
  const root = findCheckinHeader() || document.body;
  const arrivalRaw = fieldTextNearLabel(root, /^(Arrival(\s*Date)?|Anreise(datum)?|Ankunft)$/i);
  const departureRaw = fieldTextNearLabel(root, /^(Departure(\s*Date)?|Abreise(datum)?)$/i);
  return {
    from: arrivalRaw ? parseEmmaDate(arrivalRaw) : null,
    to: departureRaw ? parseEmmaDate(departureRaw) : null,
  };
}

function scrapeDomPax(): number | null {
  const paxRoot =
    firstShown<HTMLElement>('[id*="FolioPaxTypes"]') || findCheckinHeader() || document.body;

  // Adults + children + infants, each pax type counted once.
  let total = 0;
  let found = false;
  for (const re of [
    /^(AD|Adults?|Erwachsene)$/i,
    /^(CH|Child(ren)?|Kind(er)?)$/i,
    /^(IN|Infants?|Kleinkind(er)?)$/i,
  ]) {
    const raw = fieldTextNearLabel(paxRoot, re);
    const n = raw == null ? NaN : parseInt(raw.replace(/[^\d]/g, ''), 10);
    if (Number.isFinite(n)) {
      total += n;
      found = true;
    }
  }

  if (!found) {
    for (const input of paxRoot.querySelectorAll<HTMLInputElement>(
      '.numPax input, [class*="numPax"] input',
    )) {
      if (!isShown(input)) continue;
      const n = parseInt((input.value || '').trim(), 10);
      if (Number.isFinite(n)) {
        total += n;
        found = true;
      }
    }
  }

  return found && total > 0 ? total : null;
}

function looksLikeName(v: string): boolean {
  return (
    v.length >= 2 &&
    v.length < 90 &&
    /\p{L}/u.test(v) &&
    !/^\d+$/.test(v) &&
    !isPlaceholderGuestName(v)
  );
}

const SHELL_CHROME = '.sapUshellShellHead, .sapUshellShellHeader, .sapFShellBar, [id^="shell-header"]';

/**
 * EMMA's check-in page heading is the guest ("LASTNAME, Firstname"):
 * CheckInDetail--tms.checkinHeader. Other detail pages use the same DynamicPage heading.
 */
const GUEST_HEADINGS = [
  '[id*="tms.checkinHeader"] .sapFDynamicPageTitleMainHeading .sapMTitle',
  '.sapUxAPObjectPageHeaderTitle .sapFDynamicPageTitleMainHeading .sapMTitle',
  '.sapFDynamicPageTitleMainHeading .sapMTitle',
];
// Whole words only: "Broomfield", "Meurer" or "Paxton" are guests.
const NOT_A_GUEST =
  /\b(check.?in|please|complete|reservation|reservierung|zimmer|room|folio|arrival|departure|pax|nights|status|chf|eur)\b/i;

function scrapeDomGuestName(): string | null {
  for (const sel of GUEST_HEADINGS) {
    const el = firstShown(sel);
    if (!el || el.closest(SHELL_CHROME)) continue;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    // "WEB GUEST": EMMA does not know the guest yet. Leave the field empty rather
    // than take some other title or link (amounts, section names) from the page.
    if (isPlaceholderGuestName(t)) return null;
    if (looksLikeName(t) && !NOT_A_GUEST.test(t)) return t;
    break;
  }

  const header = findCheckinHeader() || document.body;
  for (const re of [
    /^Guest\s*Name$/i,
    /^(Main|Primary)\s*Guest$/i,
    /^Guest$/i,
    /^Gast(name)?$/i,
    /^Hauptgast$/i,
    /^Name$/i,
  ]) {
    const v = fieldTextNearLabel(header, re);
    if (v && looksLikeName(v)) return v;
  }

  for (const sel of [
    '[id*="guestName" i] input',
    '[id*="GuestName" i] input',
    '[id*="guest.name" i] input',
  ]) {
    try {
      const el = firstShown<HTMLInputElement>(sel);
      const v = (el?.value || '').replace(/\s+/g, ' ').trim();
      if (v.length >= 3 && looksLikeName(v)) return v;
    } catch {
      // some browsers reject "i" flag in selectors — ignore
    }
  }
  return null;
}

/**
 * Read when "create" is clicked, not when the button is drawn: SAP fills the
 * page after the URL already names the booking, and reuses views across bookings.
 * EMMA's own reservation record first; the visible page only for what it lacks.
 * Each field reports its source so the dialog can say what to check.
 */
async function collectCreateDefaults(bookingNumber: string): Promise<CreateDefaults> {
  const emma = await fetchEmmaStayDefaults(bookingNumber);

  let guestName = emma?.guestName || null;
  let nameSource: FieldSource | null = guestName ? 'emma' : null;
  if (!guestName) {
    guestName = scrapeDomGuestName();
    if (guestName) nameSource = 'page';
  }

  const emmaDates = Boolean(emma?.from && emma.to);
  const domDates = emmaDates ? { from: null, to: null } : scrapeDomStayDates();
  const knownFrom = emma?.from || domDates.from;
  const knownTo = emma?.to || domDates.to;
  const from = knownFrom || localTodayIso();
  let to = knownTo || addDaysIso(from, 1);
  let datesGuessed = !knownFrom || !knownTo;
  if (to < from) {
    to = addDaysIso(from, 1);
    datesGuessed = true;
  }

  let pax = emma?.pax ?? null;
  let paxSource: FieldSource = 'emma';
  if (pax == null) {
    pax = scrapeDomPax();
    paxSource = pax != null ? 'page' : 'guess';
  }

  return {
    guestName: guestName ?? '',
    bookingNumber,
    from,
    to,
    ticketsAmount: pax ?? 1,
    sources: {
      guestName: nameSource,
      dates: datesGuessed ? 'guess' : emmaDates ? 'emma' : 'page',
      pax: paxSource,
    },
    guestPlaceholder: Boolean(emma?.guestPlaceholder),
  };
}

function ensureStyles() {
  const existing = document.getElementById(STYLE_ID);
  if (existing?.dataset.v === '5') return;
  existing?.remove();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.dataset.v = '5';
  /** Room left for padding when a group is enlarged: EMMA's footer bar does not grow. */
  const footerPad = (place: EmmaPlace, share: number) => {
    const pad = `clamp(0px, calc((42px / ${emmaZoom(place)} - 25.6px) * ${share}), ${share}rem)`;
    return `padding-top:${pad} !important;padding-bottom:${pad} !important`;
  };
  style.textContent = `
    /* Center the groups in the toolbar flex spacer, side by side */
    .sapMTBSpacer:has(#${HOST_ID}),
    .sapMTBSpacerFlex:has(#${HOST_ID}),
    .sapMTBSpacer:has(#${HRS_ID}){
      display:flex !important;
      align-items:center !important;
      justify-content:center !important;
      gap:.5rem !important;
      min-width:0 !important;
    }

    /* One calm group in the footer: label, code, short info */
    #${HOST_ID}.sapMBarChild,
    #${HOST_ID},
    #${HRS_ID}{
      box-sizing:border-box;
      display:inline-flex !important;
      align-items:center !important;
      gap:.6rem !important;
      margin:0 !important;
      padding:.2rem .25rem .2rem .7rem !important;
      background:#F7F8FA !important;
      border:1px solid #E4E8EE !important;
      border-radius:.625rem !important;
      box-shadow:none !important;
      max-width:none !important;
      flex:0 0 auto !important;
      font-size:.875rem;
      line-height:1.2;
      vertical-align:middle;
      white-space:nowrap;
      pointer-events:auto;
      z-index:1;
    }
    #${HRS_ID},
    #${HOST_ID}[data-state="ticket"],
    #${HOST_ID}[data-state="signedOut"],
    #${HOST_ID}[data-state="loading"]{padding-right:.7rem !important}
    #${HOST_ID}[data-state="ticket"][data-closed="1"]{padding-right:.25rem !important}

    /* Floating chips when the check-in toolbar is absent (e.g. reservation detail) */
    #${DOCK_ID}{
      position:fixed;left:.75rem;right:.75rem;bottom:.75rem;
      z-index:2147483000;
      display:flex;align-items:center;justify-content:center;gap:.5rem;
      pointer-events:none;
    }
    #${DOCK_ID} #${HRS_ID}{
      padding:.25rem .75rem !important;
      background:rgba(255,255,255,.97) !important;border-radius:.75rem !important;
      box-shadow:0 6px 20px rgba(15,23,42,.12),0 1px 3px rgba(15,23,42,.08) !important;
    }
    #${FALLBACK_ID}{
      flex:none;
      box-sizing:border-box;
      display:inline-flex;align-items:center;gap:.6rem;
      padding:.25rem .3rem .25rem .75rem;
      font-size:.875rem;
      line-height:1.2;
      background:rgba(255,255,255,.97);
      border:1px solid #E4E8EE;
      border-radius:.75rem;
      box-shadow:0 6px 20px rgba(15,23,42,.12),0 1px 3px rgba(15,23,42,.08);
      pointer-events:auto;
      white-space:nowrap;
    }
    #${FALLBACK_ID}[data-state="ticket"],
    #${FALLBACK_ID}[data-state="signedOut"],
    #${FALLBACK_ID}[data-state="loading"]{padding-right:.75rem}
    #${FALLBACK_ID}[data-state="ticket"][data-closed="1"]{padding-right:.3rem}
    ${btBaseCss(`#${HOST_ID}, #${FALLBACK_ID}, #${HRS_ID}`)}
    ${hrsAddressCss(`#${HRS_ID}`)}

    /* Size from the panel. Enlarged, a footer group gives up padding and then the side texts, never the code. */
    #${HOST_ID}, #${FALLBACK_ID}{zoom:${emmaZoom('btReservation')}}
    #${HRS_ID}{zoom:${emmaZoom('hrsReservation')}}
    ${emmaLarge('btReservation')} #${HOST_ID}{max-width:100% !important}
    #${HOST_ID}{${footerPad('btReservation', 0.2)}}
    #${HOST_ID} .pb-bt-code{flex:none;${footerPad('btReservation', 0.3)}}
    .sapMTB #${HRS_ID}{${footerPad('hrsReservation', 0.2)}}
    .sapMTB #${HRS_ID} .pb-bt-code{${footerPad('hrsReservation', 0.3)}}
    #${HOST_ID} .pb-bt-btn{flex:none;height:min(2rem, calc(40px / ${emmaZoom('btReservation')}))}
    #${HOST_ID} .pb-bt-brand, #${HOST_ID} .pb-bt-meta{min-width:0;overflow:hidden;text-overflow:ellipsis}
    #${HOST_ID} .pb-bt-meta{flex-shrink:4}
    /* The address takes the room BernTicket leaves: first the town gets shorter, then the company. */
    #${HRS_ID}{flex:0 1 auto !important;min-width:0}
    #${HRS_ID} .pb-bt-brand{flex:none}
    #${HRS_ID} .pb-bt-meta{flex-shrink:9999;min-width:0;overflow:hidden;text-overflow:ellipsis}
    @media (max-width:1200px){#${HRS_ID} .pb-bt-brand span{display:none}}
    /* Side by side they are equally high, also while BernTicket shows no code. */
    #${HRS_ID} + #${HOST_ID}{min-height:min(2.6rem, calc(42px / ${emmaZoom('btReservation')}))}
    #${HRS_ID} + #${FALLBACK_ID}{min-height:2.7rem}
  `;
  document.documentElement.appendChild(style);
}

/** Prefer the flex spacer, so our chips sit visually centered in the footer bar. */
function toolbarSpacer(toolbar: HTMLElement): HTMLElement | null {
  return (
    toolbar.querySelector<HTMLElement>('.sapMTBSpacer.sapMTBSpacerFlex') ||
    toolbar.querySelector<HTMLElement>('.sapMTBSpacer')
  );
}

function ensureDock(): HTMLElement {
  let dock = document.getElementById(DOCK_ID);
  if (!dock) {
    dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.setAttribute('data-prize-bernticket', '1');
    document.documentElement.appendChild(dock);
  }
  return dock;
}

/** Where the HRS address goes; null while EMMA loads, then it stays where it is. */
function hrsPlace(): HTMLElement | null {
  if (isEmmaBusy()) return null;
  const toolbar = findCheckinToolbar();
  return toolbar ? toolbarSpacer(toolbar) || toolbar : ensureDock();
}

function mountInToolbar(toolbar: HTMLElement): HTMLElement {
  document.getElementById(FALLBACK_ID)?.remove();
  let host = document.getElementById(HOST_ID) as HTMLElement | null;
  if (host && toolbar.contains(host)) return host;
  host?.remove();
  host = document.createElement('div');
  host.id = HOST_ID;
  host.setAttribute('data-prize-bernticket', '1');
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', msgs.emmaBt.brand);

  const spacer = toolbarSpacer(toolbar);
  if (spacer) {
    spacer.appendChild(host);
  } else {
    host.className = 'sapMBarChild';
    const checkIn =
      toolbar.querySelector('.sapMBtnAccept')?.closest('.sapMBtn, button') ||
      [...toolbar.querySelectorAll('button.sapMBtn, .sapMBtn')].find((b) =>
        /check\s*in/i.test(b.textContent || ''),
      );
    if (checkIn && checkIn.parentElement === toolbar) {
      toolbar.insertBefore(host, checkIn);
    } else {
      toolbar.appendChild(host);
    }
  }
  return host;
}

function mountFallbackBar(): HTMLElement {
  document.getElementById(HOST_ID)?.remove();
  let host = document.getElementById(FALLBACK_ID) as HTMLElement | null;
  if (host) return host;
  host = document.createElement('div');
  host.id = FALLBACK_ID;
  host.setAttribute('data-prize-bernticket', '1');
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', msgs.emmaBt.brand);
  ensureDock().appendChild(host);
  return host;
}

function setHostHtml(host: HTMLElement, html: string) {
  host.innerHTML = html;
}

function brandHtml(text: string = msgs.emmaBt.brand, tone?: 'warn', title?: string): string {
  const icon = tone === 'warn' ? BT_ICON.alert : BT_ICON.ticket;
  return (
    `<span class="pb-bt-brand"${tone ? ` data-tone="${tone}"` : ''}${title ? ` title="${escapeHtml(title)}"` : ''}>` +
    `${icon}<span>${escapeHtml(text)}</span></span>`
  );
}

let lastBooking: string | null = null;
/** Keep showing code during SAP busy/loading when booking briefly disappears from DOM. */
let stickyBooking: string | null = null;
let refreshTimer: number | null = null;
let renderGen = 0;

/** Opens the create dialog at once; EMMA's guest data fills it when it arrives. */
function openCreate(host: HTMLElement, bookingNumber: string, button: HTMLElement) {
  const dialog = openCreateDialog({
    bookingNumber,
    msgs,
    returnFocus: button,
    onCreated: (ticket: BtTicket | null) => {
      if (ticket?.activationCode) {
        putBookingTicket(bookingNumber, ticket);
        if (host.isConnected && host.dataset.bound === bookingNumber) paintLookup(host, bookingNumber, peekBookingTicket(bookingNumber)!);
      } else {
        forgetBooking(bookingNumber);
        host.dataset.fetched = '';
        lastBooking = null;
        void renderForBooking(host, bookingNumber);
      }
    },
  });
  void collectCreateDefaults(bookingNumber).then((defaults) => {
    // The page moved on to another booking while EMMA answered.
    if (!host.isConnected || host.dataset.bound !== bookingNumber) {
      dialog.close();
      return;
    }
    dialog.setDefaults(defaults);
  });
}

function paintLookup(host: HTMLElement, bookingNumber: string, lookup: BtLookup) {
  host.dataset.state = lookup.kind;
  host.dataset.fetched = '1';
  delete host.dataset.closed;

  if (lookup.kind === 'signedOut') {
    setHostHtml(host, brandHtml() + `<span class="pb-bt-muted">${escapeHtml(msgs.emmaBt.loginHint)}</span>`);
    return;
  }

  if (lookup.kind === 'error') {
    setHostHtml(
      host,
      brandHtml(msgs.emmaBt.unreachable, 'warn', lookup.message || msgs.emmaBt.error) +
        `<button type="button" class="pb-bt-btn pb-bt-retry" data-variant="ghost">${BT_ICON.refresh}<span>${escapeHtml(msgs.emmaBt.retry)}</span></button>`,
    );
    host.querySelector('.pb-bt-retry')?.addEventListener('click', () => {
      forgetBooking(bookingNumber);
      host.dataset.fetched = '';
      lastBooking = null;
      void renderForBooking(host, bookingNumber);
    });
    return;
  }

  if (lookup.kind === 'none') {
    setHostHtml(
      host,
      brandHtml(msgs.emmaBt.noTicket) +
        `<button type="button" class="pb-bt-btn pb-bt-open-create">${BT_ICON.plus}<span>${escapeHtml(msgs.emmaBt.openCreate)}</span></button>`,
    );
  } else {
    const t = lookup.ticket;
    const tone = ticketTone(t);
    const code = t.code
      ? codeButtonHtml(t.code, tone, msgs)
      : `<span class="pb-bt-muted">${escapeHtml(msgs.bernticket.noActivationCode)}</span>`;
    const again =
      tone === 'closed'
        ? `<button type="button" class="pb-bt-btn pb-bt-open-create" data-variant="ghost">${BT_ICON.plus}<span>${escapeHtml(msgs.emmaBt.newTicket)}</span></button>`
        : '';
    if (tone === 'closed') host.dataset.closed = '1';
    setHostHtml(host, brandHtml() + code + `<span class="pb-bt-meta">${escapeHtml(ticketMeta(t, msgs, intl))}</span>` + again);
    const codeBtn = host.querySelector<HTMLElement>('.pb-bt-code');
    if (codeBtn && t.code) bindCodeCopy(codeBtn, t.code, msgs);
  }

  const createBtn = host.querySelector<HTMLButtonElement>('.pb-bt-open-create');
  createBtn?.addEventListener('click', () => openCreate(host, bookingNumber, createBtn));
}

async function renderForBooking(host: HTMLElement, bookingNumber: string) {
  const gen = ++renderGen;

  // Instant paint from cache — never re-hit the API while TTL is warm
  const cached = peekBookingTicket(bookingNumber);
  if (cached) {
    paintLookup(host, bookingNumber, cached);
    return;
  }

  // Already showing a final state for this booking — skip reload flash + search
  if (host.dataset.bound === bookingNumber && host.dataset.fetched === '1' && host.dataset.state !== 'loading') {
    return;
  }

  host.dataset.state = 'loading';
  setHostHtml(host, brandHtml() + `<span class="pb-bt-skel" role="status" aria-label="${escapeHtml(msgs.emmaBt.loading)}"></span>`);

  const lookup = await resolveBookingTicket(bookingNumber);
  if (gen !== renderGen) return;
  paintLookup(host, bookingNumber, lookup);
}

function scheduleRefresh() {
  if (refreshTimer) window.clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => {
    void tick();
  }, 700);
}

function hostStillMounted(host: HTMLElement): boolean {
  return document.documentElement.contains(host);
}

async function tick() {
  ensureStyles();
  const busy = isEmmaBusy();
  let booking = getBookingNumber();
  if (booking) stickyBooking = booking;
  else if (busy && stickyBooking) booking = stickyBooking;
  else if (!busy && !getBookingFromUrl()) stickyBooking = null;

  // The user moved on to another booking or the list: a dialog left open goes away.
  const dialogBooking = openDialogBooking();
  if (dialogBooking && !busy && booking !== dialogBooking) closeCreateDialog();

  // Pure list/room-status boards: per-row chips only — no center FALLBACK
  if (!busy && isListSurfaceWithoutSingleBooking() && !getBookingFromUrl()) {
    showHrsAddress(null, hrsPlace, msgs);
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(FALLBACK_ID)?.remove();
    lastBooking = null;
    return;
  }

  showHrsAddress(emmaShows('hrsReservation') ? booking : null, hrsPlace, msgs);

  // No booking on screen, or switched off in the panel.
  if (!booking || !emmaShows('btReservation')) {
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(FALLBACK_ID)?.remove();
    lastBooking = null;
    return;
  }

  // Prefer keeping the current host for this booking (avoids FALLBACK↔toolbar thrash + re-fetch)
  const existing =
    (document.getElementById(HOST_ID) as HTMLElement | null) ||
    (document.getElementById(FALLBACK_ID) as HTMLElement | null);
  if (
    booking === lastBooking &&
    existing &&
    hostStillMounted(existing) &&
    existing.dataset.bound === booking &&
    existing.dataset.fetched === '1'
  ) {
    // Optionally migrate FALLBACK → toolbar once when toolbar is ready (no API)
    const toolbar = busy ? null : findCheckinToolbar();
    if (toolbar && existing.id === FALLBACK_ID && !busy) {
      const migrated = mountInToolbar(toolbar);
      if (migrated !== existing) {
        migrated.dataset.bound = booking;
        migrated.dataset.fetched = '';
        existing.remove();
        lastBooking = booking;
        await renderForBooking(migrated, booking);
      }
    }
    return;
  }

  const toolbar = busy ? null : findCheckinToolbar();
  const host = toolbar ? mountInToolbar(toolbar) : mountFallbackBar();
  lastBooking = booking;
  host.dataset.bound = booking;
  await renderForBooking(host, booking);
}

export function startEmmaBernTicketWatcher() {
  void loadExtensionLocale().then((l) => {
    msgs = getMessages(l);
    intl = intlLocale(l);
    lastBooking = null;
    scheduleRefresh();
  });
  watchExtensionLocale((l) => {
    msgs = getMessages(l);
    intl = intlLocale(l);
    lastBooking = null;
    scheduleRefresh();
  });
  const stopDisplay = onEmmaDisplayChange(() => void tick());

  void tick();

  window.addEventListener('hashchange', () => {
    lastBooking = null;
    if (!getBookingFromUrl()) stickyBooking = null;
    const host = document.getElementById(HOST_ID) || document.getElementById(FALLBACK_ID);
    if (host instanceof HTMLElement) host.dataset.fetched = '';
    scheduleRefresh();
  });

  const obs = new MutationObserver((mutations) => {
    let relevant = false;
    for (const m of mutations) {
      const t = m.target;
      if (!(t instanceof Element)) continue;
      if (
        t.id === HOST_ID ||
        t.id === FALLBACK_ID ||
        t.id === STYLE_ID ||
        t.id === DIALOG_ID ||
        t.closest(`[data-prize-bernticket]`) ||
        t.closest(`#${HOST_ID}, #${FALLBACK_ID}, #${DIALOG_ID}`)
      ) {
        continue;
      }
      if (
        m.type === 'childList' &&
        [...m.addedNodes, ...m.removedNodes].length > 0 &&
        [...m.addedNodes, ...m.removedNodes].every(
          (n) =>
            n instanceof Element &&
            (n.id === HOST_ID ||
              n.id === FALLBACK_ID ||
              n.id === DIALOG_ID ||
              n.closest(`[data-prize-bernticket], #${HOST_ID}, #${FALLBACK_ID}`)),
        )
      ) {
        continue;
      }
      relevant = true;
      break;
    }
    if (!relevant) return;
    // Do NOT clear lastBooking here — that caused API search spam on every SAP DOM tick
    scheduleRefresh();
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (signInChanged(changes)) {
        lastBooking = null;
        clearBtCodeCache();
        const host = document.getElementById(HOST_ID) || document.getElementById(FALLBACK_ID);
        if (host instanceof HTMLElement) host.dataset.fetched = '';
        scheduleRefresh();
      }
    });
  } catch {
    // ignore
  }

  return () => {
    obs.disconnect();
    stopDisplay();
    if (refreshTimer) window.clearTimeout(refreshTimer);
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(DOCK_ID)?.remove();
    document.getElementById(HRS_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    closeCreateDialog();
  };
}
