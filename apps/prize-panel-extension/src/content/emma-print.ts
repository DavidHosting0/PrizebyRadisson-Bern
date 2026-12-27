/**
 * "Meldeschein" button while one reservation is open in EMMA: next to BernTicket in the
 * check-in footer, or at the bottom of the reservation page. Nowhere else: only the
 * address decides (lib/emma-address), never a number on the page.
 *
 * A click prints on the printer this browser used last, the arrow offers the others.
 * Without a sign-in, the permission to print or a printer there is no button.
 */
import { getMessages, interpolate, loadExtensionLocale, watchExtensionLocale, type ExtensionMessages } from '../i18n';
import { signInChanged } from '../lib/bt-code-cache';
import { escapeHtml } from '../lib/bt-emma-ui';
import { reservationInAddress } from '../lib/emma-address';
import { emmaShows, emmaZoom, onEmmaDisplayChange } from '../lib/emma-display';
import {
  fetchPrintJob,
  fetchPrinters,
  printErrorText,
  printRegistrationCard,
  printerForClick,
  type PrintJobDto,
  type PrintPrinterOption,
} from '../lib/print-api';
import { PR_ICON, printBaseCss, printButtonHtml, printPopoverCss, type PrTone } from '../lib/print-emma-ui';
import { STORAGE_KEYS, storageGet, storageSet } from '../lib/storage';
import { isInDock, placeInDock, placeInToolbar } from './emma-spots';

const HOST_ID = 'prize-print-host';
const POPOVER_ID = 'prize-print-popover';
const STYLE_ID = 'prize-print-style';

const PRINTERS_TTL_MS = 60_000;
const POLL_MS = 700;
const DONE_MS = 3000;
/** The server gives a job up after 6 minutes at the latest. */
const FOLLOW_MS = 7 * 60_000;
/** So many missed answers in a row (10 s and more) mean the connection is gone. */
const MAX_MISSED = 15;
/** Normally the print computer has a job at once. */
const SLOW_MS = 8000;

type Progress =
  | { kind: 'sending' }
  /** `message`: what it waits for, e.g. paper. */
  | { kind: 'printing'; message: string | null }
  | { kind: 'printed' }
  | { kind: 'failed'; message: string };

let msgs: ExtensionMessages = getMessages('de');
let host: HTMLElement | null = null;
let popover: { el: HTMLElement; kind: 'menu' | 'error' } | null = null;
let tickTimer = 0;

let printers: PrintPrinterOption[] = [];
let printersUntil = 0;
let printersLoading: Promise<void> | null = null;
let lastPrinter: string | null = null;

/** Per reservation, so that a colleague's next guest never shows the state of the one before. */
const progress = new Map<string, Progress>();
/** The newest job per reservation; an older one no longer changes the button. */
const newest = new Map<string, object>();

function openReservation(): string | null {
  return reservationInAddress(window.location.href);
}

/* ---------- Printers ---------- */

function loadPrinters(force = false): Promise<void> {
  if (printersLoading) return printersLoading;
  if (!force && Date.now() < printersUntil) return Promise.resolve();
  printersLoading = (async () => {
    const [list, stored] = await Promise.all([fetchPrinters(), storageGet([STORAGE_KEYS.lastPrinter])]);
    lastPrinter = stored.lastPrinter ?? null;
    // No answer: keep what was known and ask again in a while.
    if (list.kind !== 'error') printers = list.kind === 'ok' ? list.printers : [];
    // Not allowed to print: that only changes with another sign-in.
    printersUntil = list.kind === 'none' ? Infinity : Date.now() + PRINTERS_TTL_MS;
  })().finally(() => {
    printersLoading = null;
  });
  return printersLoading;
}

/* ---------- Printing ---------- */

function isRunning(p: Progress | undefined): boolean {
  return p?.kind === 'sending' || p?.kind === 'printing';
}

async function print(printerId: string) {
  const reservation = openReservation();
  // EMMA has moved on to another reservation under the mouse: print nothing.
  if (!reservation || reservation !== host?.dataset.reservation) return tick();

  const run = {};
  newest.set(reservation, run);
  const show = (p: Progress | null) => {
    if (newest.get(reservation) !== run) return;
    if (p) progress.set(reservation, p);
    else progress.delete(reservation);
    paint();
    if (p?.kind === 'failed' && host?.dataset.reservation === reservation) openError(p.message);
  };

  closePopover();
  show({ kind: 'sending' });
  try {
    const job = await printRegistrationCard(printerId, reservation);
    lastPrinter = printerId;
    void storageSet({ [STORAGE_KEYS.lastPrinter]: printerId });
    const end = await follow(job, show);
    if (end.status === 'FAILED') return show({ kind: 'failed', message: end.message ?? msgs.emmaPrint.noAnswer });
    show({ kind: 'printed' });
    window.setTimeout(() => show(null), DONE_MS);
  } catch (e) {
    show({ kind: 'failed', message: printErrorText(e) ?? msgs.emmaPrint.noAnswer });
  }
}

/** Asks until the job is over. A missed answer or two in between do not matter. */
async function follow(first: PrintJobDto, show: (p: Progress) => void): Promise<PrintJobDto> {
  let job = first;
  const start = Date.now();
  let missed = 0;
  while (job.status !== 'PRINTED' && job.status !== 'FAILED') {
    if (Date.now() - start > FOLLOW_MS) throw new Error('no end of the print job');
    if (job.status === 'PRINTING') show({ kind: 'printing', message: job.message });
    else show(Date.now() - start > SLOW_MS ? { kind: 'printing', message: msgs.emmaPrint.pcSilent } : { kind: 'sending' });
    await new Promise((resolve) => window.setTimeout(resolve, POLL_MS));
    try {
      job = await fetchPrintJob(job.id);
      missed = 0;
    } catch (e) {
      if ((missed += 1) >= MAX_MISSED) throw e;
    }
  }
  return job;
}

/* ---------- Button ---------- */

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  const zoom = emmaZoom('printReservation');
  const bar = '.sapMTBSpacer:has(> #' + HOST_ID + ')';
  style.textContent = `
    ${bar}{display:flex !important;align-items:center !important;justify-content:center !important;gap:.5rem !important;min-width:0 !important}
    #${HOST_ID}{display:inline-flex;align-items:center;flex:none;pointer-events:auto;font-size:.875rem;line-height:1.2;zoom:${zoom}}
    ${bar} > #${HOST_ID}, #${HOST_ID}[data-dock]{order:1}
    #${HOST_ID}[data-dock]{
      box-sizing:border-box;padding:.25rem .3rem;background:rgba(255,255,255,.97);border:1px solid #E4E8EE;border-radius:.75rem;
      box-shadow:0 6px 20px rgba(15,23,42,.12),0 1px 3px rgba(15,23,42,.08)}
    ${printBaseCss(`#${HOST_ID}`)}
    /* EMMA's footer bar does not grow with the button. */
    #${HOST_ID}:not([data-dock]) button{height:min(2rem, calc(40px / ${zoom}))}
    #${HOST_ID}[data-compact] .pb-pr-text{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    #${HOST_ID}[data-compact] .pb-pr-main{padding:0 .6rem}
    #${POPOVER_ID}{position:fixed;z-index:2147483600}
    #${POPOVER_ID} > .pb-pr-pop{zoom:${zoom}}
    ${printPopoverCss(`#${POPOVER_ID} > .pb-pr-pop`)}
  `;
  document.documentElement.appendChild(style);
}

/** EMMA keeps pages it has left in the document, hidden. Only a footer on screen counts. */
function shownCheckinToolbar(): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>('[id*="checkinToolbar"], [id*="CheckinToolbar"]')) {
    if (el.getClientRects().length > 0) return el;
  }
  return null;
}

function look(): { label: string; title: string; tone: PrTone } {
  const t = msgs.emmaPrint;
  const p = progress.get(host?.dataset.reservation ?? '');
  const printer = printerForClick(printers, lastPrinter);
  const title = printer ? interpolate(t.printOn, { printer: printer.name }) : t.choose;
  switch (p?.kind) {
    case 'sending':
      return { label: t.sending, title: t.sending, tone: 'busy' };
    case 'printing':
      return p.message ? { label: p.message, title: p.message, tone: 'wait' } : { label: t.printing, title: t.printing, tone: 'busy' };
    case 'printed':
      return { label: t.printed, title: t.printed, tone: 'done' };
    case 'failed':
      // Still the way to print: another click tries again.
      return { label: t.card, title: `${t.failed}: ${p.message}`, tone: 'failed' };
    default:
      return { label: t.card, title, tone: 'idle' };
  }
}

/** Writes only what changed: every write wakes the other watchers on this page. */
function paint() {
  if (!host) return;
  const html = printButtonHtml({ ...look(), choose: printers.length > 1 ? msgs.emmaPrint.choose : null });
  if (host.dataset.html !== html) {
    const focused = host.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.do : null;
    host.dataset.html = html;
    host.innerHTML = html;
    if (focused) host.querySelector<HTMLElement>(`[data-do="${focused}"]`)?.focus();
  }
  host.querySelector('[data-do="menu"]')?.setAttribute('aria-expanded', String(popover?.kind === 'menu'));
  fit();
}

/** Too little room in EMMA's footer: only the printer sign, never on top of EMMA's own buttons. */
function fit() {
  if (!host) return;
  delete host.dataset.compact;
  const bar = host.parentElement;
  if (!isInDock(host) && bar && bar.scrollWidth > bar.clientWidth + 1) host.dataset.compact = '1';
}

function unmount() {
  closePopover();
  host?.remove();
  host = null;
}

function mount(reservation: string) {
  if (!host) {
    host = document.createElement('div');
    host.id = HOST_ID;
    host.setAttribute('role', 'group');
    host.setAttribute('aria-label', msgs.emmaPrint.card);
    host.setAttribute('aria-live', 'polite');
    host.addEventListener('click', onClick);
  }
  if (host.dataset.reservation !== reservation) {
    closePopover();
    host.dataset.reservation = reservation;
  }
  const toolbar = shownCheckinToolbar();
  if (toolbar ? !toolbar.contains(host) : !isInDock(host) || !host.isConnected) {
    host.className = '';
    if (toolbar) placeInToolbar(toolbar, host);
    else placeInDock(host);
    host.toggleAttribute('data-dock', !toolbar);
  }
}

function tick() {
  const reservation = openReservation();
  if (!reservation || !emmaShows('printReservation')) return unmount();
  void loadPrinters().then(() => {
    // Meanwhile EMMA may show something else.
    if (openReservation() !== reservation || !emmaShows('printReservation')) return unmount();
    if (!printers.length) return unmount();
    ensureStyles();
    mount(reservation);
    paint();
  });
}

function onClick(e: MouseEvent) {
  const button = (e.target as Element).closest<HTMLElement>('button[data-do]');
  if (!button) return;
  e.preventDefault();
  e.stopPropagation();
  if (button.dataset.do === 'menu') {
    if (popover?.kind === 'menu') closePopover();
    else openMenu();
    return;
  }
  if (isRunning(progress.get(host?.dataset.reservation ?? ''))) return;
  const printer = printerForClick(printers, lastPrinter);
  if (printer) void print(printer.id);
  else openMenu();
}

/* ---------- Card above the button ---------- */

function closePopover() {
  if (!popover) return;
  popover.el.remove();
  popover = null;
  document.removeEventListener('pointerdown', onOutside, true);
  document.removeEventListener('keydown', onKey, true);
  host?.querySelector('[data-do="menu"]')?.setAttribute('aria-expanded', 'false');
}

function onOutside(e: Event) {
  const target = e.target as Node;
  if (!popover?.el.contains(target) && !host?.contains(target)) closePopover();
}

function onKey(e: KeyboardEvent) {
  if (!popover) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closePopover();
    host?.querySelector<HTMLElement>('button:last-of-type')?.focus();
    return;
  }
  if (popover.kind !== 'menu') return;
  if (e.key === 'Tab') return closePopover();
  const items = [...popover.el.querySelectorAll<HTMLElement>('.pb-pr-item:not(:disabled)')];
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[e.key];
  if (next === undefined || !items.length) return;
  e.preventDefault();
  e.stopPropagation();
  items.at(next % items.length)?.focus();
}

function openPopover(kind: 'menu' | 'error', html: string) {
  closePopover();
  const el = document.createElement('div');
  el.id = POPOVER_ID;
  el.innerHTML = `<div class="pb-pr-pop"${kind === 'menu' ? ` role="menu" aria-label="${escapeHtml(msgs.emmaPrint.heading)}"` : ' role="alert"'}>${html}</div>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const item = (e.target as Element).closest<HTMLElement>('button');
    if (item?.dataset.printer) void print(item.dataset.printer);
    else if (item) closePopover();
  });
  document.documentElement.appendChild(el);
  popover = { el, kind };
  position();
  document.addEventListener('pointerdown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
}

/** Above the button, centred on it, inside the window. */
function position() {
  if (!popover || !host) return;
  const button = host.getBoundingClientRect();
  const width = popover.el.offsetWidth;
  const left = Math.max(8, Math.min(button.left + button.width / 2 - width / 2, window.innerWidth - width - 8));
  popover.el.style.left = `${left}px`;
  popover.el.style.bottom = `${window.innerHeight - button.top + 8}px`;
}

function menuHtml(): string {
  const t = msgs.emmaPrint;
  const items = printers.map((p) => {
    const note = p.available ? p.problem : t.offline;
    return (
      `<button type="button" role="menuitem" class="pb-pr-item" data-printer="${escapeHtml(p.id)}"${p.available ? '' : ' disabled'}>` +
      `<span>${escapeHtml(p.name)}</span>${note ? `<small>${escapeHtml(note)}</small>` : ''}${p.id === lastPrinter ? PR_ICON.check : ''}</button>`
    );
  });
  return `<p class="pb-pr-head">${escapeHtml(t.heading)}</p>${items.join('')}`;
}

function openMenu() {
  const first = () => popover?.el.querySelector<HTMLElement>('.pb-pr-item:not(:disabled)')?.focus();
  const html = menuHtml();
  openPopover('menu', html);
  first();
  paint();
  // What is online now may differ from a minute ago.
  void loadPrinters(true).then(() => {
    if (popover?.kind !== 'menu' || menuHtml() === html) return;
    if (!printers.length) return tick();
    openPopover('menu', menuHtml());
    first();
    paint();
  });
}

function openError(message: string) {
  const t = msgs.emmaPrint;
  openPopover(
    'error',
    `<div class="pb-pr-error">${PR_ICON.alert}<p><strong>${escapeHtml(t.failed)}</strong>${escapeHtml(message)}</p>` +
      `<button type="button" class="pb-pr-close" aria-label="${escapeHtml(t.close)}">${PR_ICON.close}</button></div>`,
  );
}

/* ---------- Start ---------- */

function scheduleTick() {
  window.clearTimeout(tickTimer);
  tickTimer = window.setTimeout(tick, 400);
}

function useLocale(locale: Parameters<typeof getMessages>[0]) {
  msgs = getMessages(locale);
  host?.setAttribute('aria-label', msgs.emmaPrint.card);
  tick();
}

export function startEmmaPrintWatcher() {
  void loadExtensionLocale().then(useLocale);
  watchExtensionLocale(useLocale);
  onEmmaDisplayChange(tick);
  // At once, so the button of the reservation just left does not linger.
  window.addEventListener('hashchange', tick);
  window.addEventListener('popstate', tick);
  window.addEventListener('resize', () => {
    fit();
    position();
  });
  new MutationObserver((mutations) => {
    const own = (node: Node) => node instanceof Element && Boolean(node.closest(`#${HOST_ID}, #${POPOVER_ID}`));
    if (mutations.some((m) => !own(m.target) && ![...m.addedNodes, ...m.removedNodes].every((n) => n instanceof Element && (n.id === HOST_ID || n.id === POPOVER_ID)))) {
      scheduleTick();
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !signInChanged(changes)) return;
    printers = [];
    printersUntil = 0;
    tick();
  });
}
