/**
 * Injects BernTicket into EMMA check-in footer toolbar (centered).
 * When that leiste is missing (e.g. reservation detail), shows a small fixed
 * chip at the bottom so the activation code is always visible for a booking.
 */
import {
  clearBtCodeCache,
  peekCachedCode,
  putCachedCode,
  resolveActivationCode,
} from '../lib/bt-code-cache';
import {
  BERN_TICKET_2FA_REQUIRED,
  BtApiError,
  btCreateTicket,
  btComplete2fa,
  getActivationCode,
  getBtTokens,
  toDateInputValue,
} from '../lib/bernticket-api';
import { addDaysIso, localTodayIso, parseEmmaDate } from '../lib/emma-dates';
import { fetchEmmaStayDefaults, isPlaceholderGuestName } from '../lib/emma-odata';
import {
  getMessages,
  loadExtensionLocale,
  watchExtensionLocale,
  type ExtensionMessages,
} from '../i18n';

let msgs: ExtensionMessages = getMessages('de');

const HOST_ID = 'prize-bt-checkin-host';
const STYLE_ID = 'prize-bt-checkin-style';
const FALLBACK_ID = 'prize-bt-fallback-bar';
const DIALOG_ID = 'prize-bt-create-dialog';

function isLikelyEmmaPage(): boolean {
  if (/ReservationId=/i.test(window.location.hash)) return true;
  if (document.querySelector('.sapUiBody, .sapMShell, [data-sap-ui-area]')) return true;
  return /emma|radisson|sapui5|fiori/i.test(window.location.hostname + window.location.href);
}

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
    /^(CH|Child(ren)?|Kinder?)$/i,
    /^(IN|Infants?|Kleinkinder?)$/i,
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

type CreateDefaults = {
  guestName: string;
  bookingNumber: string;
  from: string;
  to: string;
  ticketsAmount: number;
};

/**
 * Read when "create" is clicked, not when the button is drawn: SAP fills the
 * page after the URL already names the booking, and reuses views across bookings.
 * EMMA's own reservation record first; the visible page only for what it lacks.
 */
async function collectCreateDefaults(bookingNumber: string): Promise<CreateDefaults> {
  const emma = await fetchEmmaStayDefaults(bookingNumber);
  const needsDom = !emma?.guestName || !emma.from || !emma.to || emma.pax == null;
  const domDates = needsDom ? scrapeDomStayDates() : { from: null, to: null };

  const from = emma?.from || domDates.from || localTodayIso();
  let to = emma?.to || domDates.to || addDaysIso(from, 1);
  if (to < from) to = addDaysIso(from, 1);

  return {
    guestName: emma?.guestName || (needsDom ? scrapeDomGuestName() : null) || '',
    bookingNumber,
    from,
    to,
    ticketsAmount: emma?.pax ?? (needsDom ? scrapeDomPax() : null) ?? 1,
  };
}

function ensureStyles() {
  const existing = document.getElementById(STYLE_ID);
  if (existing) existing.remove();
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    /* Center BernTicket in the toolbar flex spacer */
    .sapMTBSpacer:has(#${HOST_ID}),
    .sapMTBSpacerFlex:has(#${HOST_ID}){
      display:flex !important;
      align-items:center !important;
      justify-content:center !important;
      min-width:0 !important;
    }

    /* Native-looking toolbar child — no extension “card” chrome */
    #${HOST_ID}.sapMBarChild,
    #${HOST_ID}{
      box-sizing:border-box;
      display:inline-flex !important;
      align-items:center !important;
      justify-content:center !important;
      gap:0.5rem !important;
      margin:0 !important;
      padding:0 !important;
      background:transparent !important;
      border:none !important;
      box-shadow:none !important;
      border-radius:0 !important;
      max-width:none !important;
      flex:0 0 auto !important;
      font-family:var(--sapFontFamily,"72",Arial,Helvetica,sans-serif);
      font-size:var(--sapFontSize,0.875rem);
      color:var(--sapContent_LabelColor,#6a6d70);
      vertical-align:middle;
      white-space:nowrap;
      pointer-events:auto;
      z-index:1;
    }
    #${HOST_ID} *{box-sizing:border-box;}
    #${HOST_ID} .pb-bt-label{
      font-family:inherit;font-size:inherit;font-weight:normal;
      color:var(--sapContent_LabelColor,#6a6d70);
      margin:0;padding:0;border:0;background:transparent;
    }
    #${HOST_ID} .pb-bt-code{
      appearance:none;cursor:pointer;
      font-family:var(--sapFontFamily,"72",Arial,Helvetica,sans-serif);
      font-size:1.35rem !important;font-weight:700;
      letter-spacing:.05em;line-height:1.15;
      color:#aa0808 !important;
      -webkit-text-fill-color:#aa0808 !important;
      background:#ffebeb !important;
      background-color:#ffebeb !important;
      border:1px solid #f5c1c1 !important;
      border-radius:0.3rem;
      padding:0.45rem 0.85rem;
      min-width:0;text-align:center;
    }
    #${HOST_ID} .pb-bt-code:hover{
      filter:brightness(0.97);
    }
    #${HOST_ID} .pb-bt-code.pb-bt-copied-flash{
      color:#256f3a !important;
      -webkit-text-fill-color:#256f3a !important;
      background:#f5fae5 !important;
      background-color:#f5fae5 !important;
      border-color:#99cc33 !important;
    }
    #${HOST_ID} .pb-bt-muted{
      font-size:inherit;color:var(--sapContent_LabelColor,#6a6d70);
    }
    /* SAP-like ghost / default toolbar button */
    #${HOST_ID} .pb-bt-btn{
      appearance:none;cursor:pointer;
      font-family:inherit;font-size:inherit;font-weight:600;
      height:2.25rem;padding:0 0.75rem;
      border-radius:0.375rem;
      border:1px solid var(--sapButton_Lite_BorderColor,#0854a0);
      background:var(--sapButton_Lite_Background,transparent);
      color:var(--sapButton_Lite_TextColor,#0854a0);
    }
    #${HOST_ID} .pb-bt-btn:hover{
      background:var(--sapButton_Lite_Hover_Background,#ebf5fe);
    }
    #${HOST_ID} .pb-bt-btn:disabled{opacity:.5;cursor:not-allowed}

    /* Compact bottom chip when check-in toolbar is absent (e.g. reservation detail) */
    #${FALLBACK_ID}{
      position:fixed;left:50%;bottom:0.65rem;transform:translateX(-50%);
      z-index:2147483000;
      display:inline-flex;align-items:center;gap:0.45rem;
      padding:0.35rem 0.6rem;
      font-family:var(--sapFontFamily,"72",Arial,Helvetica,sans-serif);
      font-size:0.875rem;
      line-height:1.2;
      color:#6a6d70;
      background:rgba(255,255,255,.96);
      border:1px solid #d9d9d9;
      border-radius:0.3rem;
      box-shadow:0 0.1rem 0.35rem rgba(0,0,0,.1);
      pointer-events:auto;
      white-space:nowrap;
    }
    #${FALLBACK_ID} .pb-bt-label{font-size:inherit;color:#6a6d70;}
    #${FALLBACK_ID} .pb-bt-muted{font-size:inherit;color:#6a6d70;}
    #${FALLBACK_ID} .pb-bt-code{
      appearance:none;cursor:pointer;font-weight:700;letter-spacing:.05em;
      font-size:1.25rem;line-height:1.15;
      color:#aa0808;background:#ffebeb;border:1px solid #f5c1c1;
      border-radius:0.3rem;padding:0.35rem 0.7rem;
    }
    #${FALLBACK_ID} .pb-bt-code.pb-bt-copied-flash{
      color:#256f3a;background:#f5fae5;border-color:#99cc33;
    }
    #${FALLBACK_ID} .pb-bt-btn{
      appearance:none;cursor:pointer;font-weight:600;
      font-size:0.75rem;height:1.55rem;padding:0 0.5rem;border-radius:0.25rem;
      border:1px solid #0854a0;background:transparent;color:#0854a0;
    }

    /* Create dialog — Fiori-like modal, not toolbar cramped form */
    #${DIALOG_ID}{
      position:fixed;inset:0;z-index:2147483646;
      display:flex;align-items:center;justify-content:center;
      padding:1rem;
      font-family:var(--sapFontFamily,"72",Arial,Helvetica,sans-serif);
    }
    #${DIALOG_ID} .pb-bt-dlg-backdrop{
      position:absolute;inset:0;background:rgba(0,0,0,.45);
    }
    #${DIALOG_ID} .pb-bt-dlg{
      position:relative;z-index:1;
      width:min(420px,100%);
      background:var(--sapGroup_ContentBackground,#fff);
      border:1px solid var(--sapGroup_ContentBorderColor,#d9d9d9);
      border-radius:0.5rem;
      box-shadow:0 0.625rem 1.875rem rgba(0,0,0,.25);
      overflow:hidden;
      color:var(--sapTextColor,#32363a);
    }
    #${DIALOG_ID} .pb-bt-dlg-head{
      display:flex;align-items:center;justify-content:space-between;
      gap:0.75rem;padding:0.75rem 1rem;
      background:var(--sapPageHeader_Background,#fff);
      border-bottom:1px solid var(--sapPageHeader_BorderColor,#d9d9d9);
    }
    #${DIALOG_ID} .pb-bt-dlg-head h2{
      margin:0;font-size:1rem;font-weight:700;color:var(--sapPageHeader_TextColor,#32363a);
    }
    #${DIALOG_ID} .pb-bt-dlg-x{
      appearance:none;border:0;background:transparent;cursor:pointer;
      font-size:1.25rem;line-height:1;color:#6a6d70;padding:0.15rem 0.35rem;
    }
    #${DIALOG_ID} .pb-bt-dlg-body{padding:1rem;display:flex;flex-direction:column;gap:0.75rem;}
    #${DIALOG_ID} .pb-bt-dlg-field{display:flex;flex-direction:column;gap:0.25rem;}
    #${DIALOG_ID} .pb-bt-dlg-field label{
      font-size:0.75rem;font-weight:600;color:var(--sapContent_LabelColor,#6a6d70);
    }
    #${DIALOG_ID} .pb-bt-dlg-field input{
      height:2.25rem;padding:0 0.5rem;font-size:0.875rem;
      border:1px solid var(--sapField_BorderColor,#89919a);
      border-radius:0.25rem;background:var(--sapField_Background,#fff);
      color:var(--sapField_TextColor,#32363a);
    }
    #${DIALOG_ID} .pb-bt-dlg-row{display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;}
    #${DIALOG_ID} .pb-bt-dlg-err{font-size:0.8125rem;color:#aa0808;}
    #${DIALOG_ID} .pb-bt-dlg-foot{
      display:flex;justify-content:flex-end;gap:0.5rem;
      padding:0.75rem 1rem;border-top:1px solid #d9d9d9;
      background:#f7f7f7;
    }
    #${DIALOG_ID} .pb-bt-dlg-foot .pb-bt-btn-ghost{
      appearance:none;cursor:pointer;height:2.25rem;padding:0 0.9rem;
      border-radius:0.375rem;font-weight:600;font-size:0.875rem;
      border:1px solid #0854a0;background:#fff;color:#0854a0;
    }
    #${DIALOG_ID} .pb-bt-dlg-foot .pb-bt-btn-accept{
      appearance:none;cursor:pointer;height:2.25rem;padding:0 0.9rem;
      border-radius:0.375rem;font-weight:600;font-size:0.875rem;
      border:1px solid #256f3a;background:#256f3a;color:#fff;
    }
    #${DIALOG_ID} .pb-bt-dlg-foot .pb-bt-btn-accept:disabled{opacity:.55;cursor:not-allowed;}
  `;
  document.documentElement.appendChild(style);
}

function closeCreateDialog() {
  document.getElementById(DIALOG_ID)?.remove();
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

  // Prefer flex spacer so the control sits visually centered in the footer bar.
  const spacer =
    toolbar.querySelector<HTMLElement>('.sapMTBSpacer.sapMTBSpacerFlex') ||
    toolbar.querySelector<HTMLElement>('.sapMTBSpacer');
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
  document.documentElement.appendChild(host);
  return host;
}

function setHostHtml(host: HTMLElement, html: string) {
  host.innerHTML = html;
}

function shellToolbar(inner: string): string {
  return `<span class="pb-bt-label">${escapeHtml(msgs.emmaBt.brand)}</span>${inner}`;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ignore
  }
}

function bindCodeCopy(host: HTMLElement, code: string) {
  const btn = host.querySelector('.pb-bt-code') as HTMLButtonElement | null;
  btn?.addEventListener('click', () => {
    void copyText(code).then(() => {
      if (!btn.isConnected) return;
      const prev = btn.textContent;
      btn.textContent = msgs.emmaBt.copied;
      btn.classList.add('pb-bt-copied-flash');
      window.setTimeout(() => {
        if (!btn.isConnected) return;
        btn.textContent = prev;
        btn.classList.remove('pb-bt-copied-flash');
      }, 1000);
    });
  });
}

function openCreateDialog(
  host: HTMLElement,
  bookingNumber: string,
  defaults: CreateDefaults,
  onCreated: (code: string | null) => void,
) {
  closeCreateDialog();
  const root = document.createElement('div');
  root.id = DIALOG_ID;
  root.setAttribute('data-prize-bernticket', '1');
  root.innerHTML =
    `<div class="pb-bt-dlg-backdrop" data-close="1"></div>` +
    `<div class="pb-bt-dlg" role="dialog" aria-modal="true" aria-label="${escapeAttr(msgs.emmaBt.createDialogTitle)}">` +
    `<div class="pb-bt-dlg-head"><h2>${escapeHtml(msgs.emmaBt.createDialogTitle)}</h2>` +
    `<button type="button" class="pb-bt-dlg-x" data-close="1" aria-label="${escapeAttr(msgs.emmaBt.cancel)}">×</button></div>` +
    `<div class="pb-bt-dlg-body">` +
    `<div class="pb-bt-dlg-field"><label>${escapeHtml(msgs.emmaBt.bookingLabel)}</label>` +
    `<input class="pb-bt-dlg-booking" value="${escapeAttr(defaults.bookingNumber)}" readonly /></div>` +
    `<div class="pb-bt-dlg-field"><label>${escapeHtml(msgs.emmaBt.guestNamePlaceholder)}</label>` +
    `<input class="pb-bt-dlg-name" value="${escapeAttr(defaults.guestName)}" /></div>` +
    `<div class="pb-bt-dlg-row">` +
    `<div class="pb-bt-dlg-field"><label>${escapeHtml(msgs.emmaBt.arrival)}</label>` +
    `<input class="pb-bt-dlg-from" type="date" value="${escapeAttr(defaults.from)}" /></div>` +
    `<div class="pb-bt-dlg-field"><label>${escapeHtml(msgs.emmaBt.departure)}</label>` +
    `<input class="pb-bt-dlg-to" type="date" value="${escapeAttr(defaults.to)}" /></div>` +
    `</div>` +
    `<div class="pb-bt-dlg-field"><label>${escapeHtml(msgs.emmaBt.persons)}</label>` +
    `<input class="pb-bt-dlg-amt" type="number" min="1" value="${defaults.ticketsAmount}" /></div>` +
    `<div class="pb-bt-dlg-err" hidden></div>` +
    `</div>` +
    `<div class="pb-bt-dlg-foot">` +
    `<button type="button" class="pb-bt-btn-ghost" data-close="1">${escapeHtml(msgs.emmaBt.cancel)}</button>` +
    `<button type="button" class="pb-bt-btn-accept pb-bt-dlg-submit">${escapeHtml(msgs.emmaBt.create)}</button>` +
    `</div></div>`;

  document.documentElement.appendChild(root);

  const errEl = root.querySelector('.pb-bt-dlg-err') as HTMLElement;
  const submit = root.querySelector('.pb-bt-dlg-submit') as HTMLButtonElement;

  root.querySelectorAll('[data-close="1"]').forEach((el) => {
    el.addEventListener('click', () => closeCreateDialog());
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeCreateDialog();
      window.removeEventListener('keydown', onKey);
    }
  };
  window.addEventListener('keydown', onKey);

  submit.addEventListener('click', () => {
    void (async () => {
      const nameEl = root.querySelector('.pb-bt-dlg-name') as HTMLInputElement;
      const fromEl = root.querySelector('.pb-bt-dlg-from') as HTMLInputElement;
      const toEl = root.querySelector('.pb-bt-dlg-to') as HTMLInputElement;
      const amtEl = root.querySelector('.pb-bt-dlg-amt') as HTMLInputElement;
      const guestName = nameEl?.value.trim() || '';
      if (!guestName) {
        errEl.hidden = false;
        errEl.textContent = msgs.emmaBt.guestNameMissing;
        return;
      }
      submit.disabled = true;
      submit.textContent = msgs.common.ellipsis;
      errEl.hidden = true;
      try {
        const created = await btCreateTicket({
          guestName,
          bookingNumber,
          validFrom: toDateInputValue(fromEl?.value || defaults.from),
          validTo: toDateInputValue(toEl?.value || defaults.to),
          ticketsAmount: Math.max(
            1,
            parseInt(amtEl?.value || String(defaults.ticketsAmount), 10) || defaults.ticketsAmount,
          ),
        });
        closeCreateDialog();
        onCreated(getActivationCode(created));
      } catch (e) {
        if (e instanceof BtApiError && e.code === BERN_TICKET_2FA_REQUIRED) {
          const fa = window.prompt(msgs.emmaBt.twoFaPrompt);
          if (fa) {
            try {
              await btComplete2fa(fa);
              submit.disabled = false;
              submit.textContent = msgs.emmaBt.create;
              submit.click();
              return;
            } catch (e2) {
              errEl.hidden = false;
              errEl.textContent = e2 instanceof Error ? e2.message : msgs.emmaBt.twoFaFailed;
              submit.disabled = false;
              submit.textContent = msgs.emmaBt.create;
              return;
            }
          }
        }
        errEl.hidden = false;
        errEl.textContent = e instanceof Error ? e.message : msgs.emmaBt.error;
        submit.disabled = false;
        submit.textContent = msgs.emmaBt.create;
      }
    })();
  });

  // Keep host button available; dialog is independent of cramped toolbar.
  void host;
}

let lastBooking: string | null = null;
/** Keep showing code during SAP busy/loading when booking briefly disappears from DOM. */
let stickyBooking: string | null = null;
let refreshTimer: number | null = null;
let renderGen = 0;

async function renderForBooking(host: HTMLElement, bookingNumber: string, _compact: boolean) {
  const gen = ++renderGen;
  const tokens = await getBtTokens();
  if (gen !== renderGen) return;

  if (!tokens.access) {
    setHostHtml(
      host,
      shellToolbar(`<span class="pb-bt-muted">${escapeHtml(msgs.emmaBt.loginHint)}</span>`),
    );
    host.dataset.fetched = '1';
    return;
  }

  const copyTitle = msgs.bernticket.copyCode;
  const paintCode = (code: string) => {
    setHostHtml(
      host,
      shellToolbar(
        `<button type="button" class="pb-bt-code" title="${escapeAttr(copyTitle)}">${escapeHtml(code)}</button>`,
      ),
    );
    bindCodeCopy(host, code);
    host.dataset.fetched = '1';
  };

  // Instant paint from cache — never re-hit the API while TTL is warm
  const cached = peekCachedCode(bookingNumber);
  if (cached?.code) {
    paintCode(cached.code);
    return;
  }

  // Already rendered UI for this booking (create / muted) — skip reload flash + search
  if (
    host.dataset.bound === bookingNumber &&
    host.dataset.fetched === '1' &&
    host.querySelector('.pb-bt-code, .pb-bt-open-create, .pb-bt-muted')
  ) {
    return;
  }

  setHostHtml(
    host,
    shellToolbar(`<span class="pb-bt-muted">${escapeHtml(msgs.emmaBt.loading)}</span>`),
  );

  try {
    const code = await resolveActivationCode(bookingNumber);
    if (gen !== renderGen) return;

    if (code) {
      paintCode(code);
      return;
    }

    setHostHtml(
      host,
      shellToolbar(
        `<button type="button" class="pb-bt-btn pb-bt-open-create">${escapeHtml(msgs.emmaBt.openCreate)}</button>`,
      ),
    );
    host.dataset.fetched = '1';
    const openBtn = host.querySelector<HTMLButtonElement>('.pb-bt-open-create');
    openBtn?.addEventListener('click', () => {
      if (openBtn.disabled) return;
      openBtn.disabled = true;
      openBtn.textContent = msgs.common.ellipsis;
      void collectCreateDefaults(bookingNumber).then((defaults) => {
        openBtn.disabled = false;
        openBtn.textContent = msgs.emmaBt.openCreate;
        // The page moved on to another booking while EMMA answered.
        if (!openBtn.isConnected || host.dataset.bound !== bookingNumber) return;
        openCreateDialog(host, bookingNumber, defaults, (newCode) => {
          if (newCode) {
            putCachedCode(bookingNumber, newCode);
            paintCode(newCode);
          } else {
            host.dataset.fetched = '';
            lastBooking = null;
            void renderForBooking(host, bookingNumber, true);
          }
        });
      });
    });
  } catch (e) {
    if (gen !== renderGen) return;
    setHostHtml(
      host,
      shellToolbar(
        `<span class="pb-bt-muted">${escapeHtml(e instanceof Error ? e.message : msgs.emmaBt.error)}</span>` +
          `<button type="button" class="pb-bt-btn pb-bt-retry">${escapeHtml(msgs.emmaBt.retry)}</button>`,
      ),
    );
    host.dataset.fetched = '1';
    host.querySelector('.pb-bt-retry')?.addEventListener('click', () => {
      clearBtCodeCache();
      host.dataset.fetched = '';
      lastBooking = null;
      void renderForBooking(host, bookingNumber, true);
    });
  }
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
  if (!isLikelyEmmaPage()) {
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(FALLBACK_ID)?.remove();
    closeCreateDialog();
    lastBooking = null;
    stickyBooking = null;
    return;
  }

  ensureStyles();
  const busy = isEmmaBusy();
  let booking = getBookingNumber();
  if (booking) stickyBooking = booking;
  else if (busy && stickyBooking) booking = stickyBooking;
  else if (!busy && !getBookingFromUrl()) stickyBooking = null;

  // Pure list/room-status boards: per-row chips only — no center FALLBACK
  if (!busy && isListSurfaceWithoutSingleBooking() && !getBookingFromUrl()) {
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(FALLBACK_ID)?.remove();
    lastBooking = null;
    return;
  }

  if (!booking) {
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
        await renderForBooking(migrated, booking, true);
      }
    }
    return;
  }

  const toolbar = busy ? null : findCheckinToolbar();
  const host = toolbar ? mountInToolbar(toolbar) : mountFallbackBar();
  lastBooking = booking;
  host.dataset.bound = booking;
  await renderForBooking(host, booking, Boolean(toolbar));
}

export function startEmmaBernTicketWatcher() {
  void loadExtensionLocale().then((l) => {
    msgs = getMessages(l);
    lastBooking = null;
    scheduleRefresh();
  });
  watchExtensionLocale((l) => {
    msgs = getMessages(l);
    lastBooking = null;
    scheduleRefresh();
  });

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
      if (changes.btAccessToken || changes.btRefreshToken) {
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
    if (refreshTimer) window.clearTimeout(refreshTimer);
    document.getElementById(HOST_ID)?.remove();
    document.getElementById(FALLBACK_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    closeCreateDialog();
  };
}
