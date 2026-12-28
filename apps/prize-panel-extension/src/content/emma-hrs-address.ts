/**
 * Billing address that HRS writes into the reservation remark, shown while one reservation is
 * open in EMMA: in the check-in footer or at the bottom of the reservation page, left of the
 * BernTicket. Read from EMMA with the user's own session. As with the print button only the
 * address decides (lib/emma-address), so nobody copies the billing address of another guest.
 */
import type { HrsBillingAddress } from '@housekeeping/shared';
import { getMessages, loadExtensionLocale, watchExtensionLocale, type ExtensionMessages } from '../i18n';
import { copyText } from '../lib/bt-code-cache';
import { reservationInAddress } from '../lib/emma-address';
import { emmaShows, onEmmaDisplayChange } from '../lib/emma-display';
import { fetchEmmaHrsAddress } from '../lib/emma-odata';
import { HRS_ID, hrsAddressHtml, hrsChipCss, hrsTitle } from '../lib/hrs-emma-ui';
import { placeForReservation } from './emma-spots';

const STYLE_ID = 'prize-hrs-style';
const KEEP_MS = 5 * 60_000;
const RETRY_MS = 30_000;

type Known = { until: number; address: HrsBillingAddress | null; loading?: boolean };

const known = new Map<string, Known>();
let msgs: ExtensionMessages = getMessages('de');
let chip: HTMLElement | null = null;
let tickTimer = 0;

function load(reservation: string, before: HrsBillingAddress | null) {
  known.set(reservation, { until: 0, address: before, loading: true });
  void fetchEmmaHrsAddress(reservation).then((address) => {
    // undefined: EMMA did not answer. Ask again later, on the next change of the page.
    known.set(reservation, {
      until: Date.now() + (address === undefined ? RETRY_MS : KEEP_MS),
      address: address === undefined ? before : address,
    });
    tick();
  });
}

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = hrsChipCss();
  document.documentElement.appendChild(style);
}

function unmount() {
  chip?.remove();
  chip = null;
}

function mount(reservation: string, address: HrsBillingAddress) {
  if (chip && (chip.dataset.reservation !== reservation || chip.dataset.label !== msgs.emmaHrs.label)) unmount();
  if (!chip) {
    chip = document.createElement('div');
    chip.id = HRS_ID;
    // The same mark as BernTicket: the watchers skip what the extension itself changes.
    chip.setAttribute('data-prize-bernticket', '1');
    chip.dataset.reservation = reservation;
    chip.dataset.label = msgs.emmaHrs.label;
    chip.setAttribute('role', 'region');
    chip.setAttribute('aria-label', msgs.emmaHrs.title);
    chip.title = hrsTitle(address.lines, msgs);
    chip.innerHTML = hrsAddressHtml(address.lines, msgs);
    bindCopy(chip.querySelector<HTMLElement>('.pb-bt-code')!, address.lines.join('\n'));
  }
  const parent = chip.parentElement;
  placeForReservation(chip);
  // Left of the BernTicket. One that comes later is put behind the address anyway.
  if (chip.parentElement !== parent) chip.parentElement?.querySelector(`:scope > [data-prize-bernticket]:not(#${HRS_ID})`)?.before(chip);
  fit();
}

/** Gives up what matters least when there is little room, so the company stays readable. */
function fit() {
  const bar = chip?.parentElement;
  const name = chip?.querySelector('.pb-bt-code-text');
  if (!chip || !bar || !name) return;
  delete chip.dataset.fit;
  if (name.scrollWidth <= name.clientWidth) return;
  chip.dataset.fit = 'name';
  if (bar.scrollWidth > bar.clientWidth + 1) chip.dataset.fit = 'icon';
}

function bindCopy(btn: HTMLElement, text: string) {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void copyText(text).then(() => {
      btn.dataset.copied = '1';
      window.setTimeout(() => delete btn.dataset.copied, 1100);
    });
  });
}

function tick() {
  const reservation = emmaShows('hrsReservation') ? reservationInAddress(window.location.href) : null;
  if (!reservation) return unmount();
  const hit = known.get(reservation);
  if (!hit || (!hit.loading && hit.until <= Date.now())) load(reservation, hit?.address ?? null);
  if (!hit?.address) return unmount();
  ensureStyles();
  mount(reservation, hit.address);
}

function scheduleTick() {
  window.clearTimeout(tickTimer);
  tickTimer = window.setTimeout(tick, 400);
}

function useLocale(locale: Parameters<typeof getMessages>[0]) {
  msgs = getMessages(locale);
  tick();
}

export function startEmmaHrsAddressWatcher() {
  void loadExtensionLocale().then(useLocale);
  watchExtensionLocale(useLocale);
  onEmmaDisplayChange(tick);
  // At once, so the address of the reservation just left does not linger.
  window.addEventListener('hashchange', tick);
  window.addEventListener('popstate', tick);
  window.addEventListener('resize', fit);
  new MutationObserver((mutations) => {
    // BernTicket beside it counts: its width decides how much room is left.
    const own = (node: Node) => node instanceof Element && Boolean(node.closest(`#${HRS_ID}`));
    if (mutations.some((m) => !own(m.target))) scheduleTick();
  }).observe(document.documentElement, { childList: true, subtree: true });
}
