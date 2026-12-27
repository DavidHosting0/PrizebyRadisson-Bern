/**
 * Billing address that HRS writes into the reservation remark, shown at the bottom of a
 * reservation, left of the BernTicket. Read from EMMA with the user's own session; the
 * BernTicket watcher calls this on every page change, because both share the same place.
 */
import type { HrsBillingAddress } from '@housekeeping/shared';
import type { ExtensionMessages } from '../i18n';
import { BT_ICON, escapeHtml } from '../lib/bt-emma-ui';
import { copyText } from '../lib/bt-code-cache';
import { fetchEmmaHrsAddress } from '../lib/emma-odata';
import { HRS_ID, hrsChipHtml } from '../lib/hrs-emma-ui';

const KEEP_MS = 5 * 60_000;
const RETRY_MS = 30_000;

type Known = { until: number; address: HrsBillingAddress | null; loading?: boolean };

const known = new Map<string, Known>();
let wanted: string | null = null;
let place: () => HTMLElement | null = () => null;
let msgs: ExtensionMessages;

function removeChip() {
  document.getElementById(HRS_ID)?.remove();
}

function mount(booking: string, address: HrsBillingAddress) {
  let chip = document.getElementById(HRS_ID);
  // null: EMMA is loading and the footer comes and goes; stay where we are.
  const parent = place() ?? chip?.parentElement;
  if (!parent) return;
  if (!chip || chip.dataset.booking !== booking || chip.dataset.label !== msgs.emmaHrs.label) {
    chip?.remove();
    chip = document.createElement('div');
    chip.id = HRS_ID;
    // The same mark as BernTicket: the watchers skip what the extension itself changes.
    chip.setAttribute('data-prize-bernticket', '1');
    chip.dataset.booking = booking;
    chip.dataset.label = msgs.emmaHrs.label;
    chip.innerHTML = hrsChipHtml(address.lines, msgs);
    bindCopy(chip.firstElementChild as HTMLElement, address.lines.join('\n'));
  }
  if (chip.parentElement !== parent) parent.prepend(chip);
}

function bindCopy(btn: HTMLElement, text: string) {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void copyText(text).then(() => {
      const label = btn.querySelector<HTMLElement>('.pb-hrs-label');
      if (!label || btn.dataset.copied === '1') return;
      const shown = label.innerHTML;
      btn.dataset.copied = '1';
      label.innerHTML = `${BT_ICON.check}<span>${escapeHtml(msgs.emmaBt.copied)}</span>`;
      window.setTimeout(() => {
        label.innerHTML = shown;
        delete btn.dataset.copied;
      }, 1100);
    });
  });
}

/** `getPlace` returns the element the chip belongs in; null = leave it where it is. */
export function showHrsAddress(booking: string | null, getPlace: () => HTMLElement | null, messages: ExtensionMessages) {
  wanted = booking;
  place = getPlace;
  msgs = messages;
  if (!booking) {
    removeChip();
    return;
  }
  const hit = known.get(booking);
  if (hit && (hit.loading || hit.until > Date.now())) {
    if (hit.address) mount(booking, hit.address);
    else removeChip();
    return;
  }
  if (!hit?.address) removeChip();
  known.set(booking, { until: 0, address: hit?.address ?? null, loading: true });
  void fetchEmmaHrsAddress(booking).then((address) => {
    // undefined: EMMA did not answer. Try again later, on the next change of the page.
    known.set(booking, {
      until: Date.now() + (address === undefined ? RETRY_MS : KEEP_MS),
      address: address === undefined ? (hit?.address ?? null) : address,
    });
    if (wanted === booking) showHrsAddress(booking, place, msgs);
  });
}
