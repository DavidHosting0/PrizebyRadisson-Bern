/**
 * One look for BernTicket inside EMMA (check-in toolbar, bottom chip, check-in
 * list, room tiles, room detail): the same code mark, colours and state texts.
 * Plain HTML strings and CSS, because these live in SAP's DOM, not in React.
 */
import { interpolate, type ExtensionMessages } from '../i18n';
import { btDateRange, btDayMonth } from './bt-format';
import { copyText, type BtBookingTicket } from './bt-code-cache';

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

export const BT_ICON = {
  ticket: svg(
    '<path d="M3 9a3 3 0 0 0 0 6v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/><path d="M14 5v2M14 11v2M14 17v2"/>',
  ),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  alert: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>'),
};

/** open = usable code, redeemed = guest activated it, expired / closed = no longer valid. */
export type BtTone = 'open' | 'redeemed' | 'expired' | 'closed';

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function ticketTone(t: BtBookingTicket): BtTone {
  if (t.closed) return 'closed';
  if (t.platformState === 'REDEEMED') return 'redeemed';
  if (t.platformState === 'EXPIRED') return 'expired';
  return 'open';
}

function personsText(n: number, msgs: ExtensionMessages): string {
  return n === 1 ? msgs.emmaBt.metaPersonsOne : interpolate(msgs.emmaBt.metaPersons, { count: n });
}

/** Word for a ticket that no longer works: annulled here, or cancelled on Puma. */
function closedWord(t: BtBookingTicket, msgs: ExtensionMessages): string {
  return t.status === 'INVALIDATED' ? msgs.emmaBt.cancelled : msgs.bernticket.platform.CANCELLED;
}

/**
 * Short line next to the code. `long` (room detail) shows the whole stay,
 * otherwise only the last day: "2 Pers. · bis 15.12.".
 */
export function ticketMeta(t: BtBookingTicket, msgs: ExtensionMessages, intl: string, long = false): string {
  const tone = ticketTone(t);
  if (tone === 'closed') return closedWord(t, msgs);
  if (tone === 'redeemed') {
    return t.redeemedAt
      ? interpolate(msgs.emmaBt.redeemedOn, { date: btDayMonth(t.redeemedAt, intl) })
      : msgs.bernticket.platform.REDEEMED;
  }
  if (tone === 'expired') return msgs.bernticket.platform.EXPIRED;
  const parts = [personsText(Math.max(1, t.ticketsAmount), msgs)];
  if (long) {
    if (t.validFrom && t.validTo) parts.push(btDateRange(t.validFrom, t.validTo, intl));
    if (t.platformState === 'CREATED') parts.push(`Puma ${msgs.bernticket.platform.CREATED}`);
  } else if (t.validTo) {
    parts.push(interpolate(msgs.emmaBt.metaUntil, { date: btDayMonth(t.validTo, intl) }));
  }
  return parts.join(' · ');
}

/** The code as a copy button; redeemed codes carry a check instead of the copy icon. */
export function codeButtonHtml(code: string, tone: BtTone, msgs: ExtensionMessages, cls = 'pb-bt-code'): string {
  const icon = tone === 'redeemed' ? BT_ICON.check : BT_ICON.copy;
  return (
    `<button type="button" class="${cls}" data-tone="${tone}" title="${escapeHtml(msgs.bernticket.copyCode)}" ` +
    `aria-label="${escapeHtml(`${msgs.emmaBt.brand}: ${code}`)}">` +
    `<span class="pb-bt-code-text">${escapeHtml(code)}</span>${icon}</button>`
  );
}

/** Small chip for lists and room tiles: icon first, then the code. */
export function chipHtml(code: string, tone: BtTone, title: string, msgs: ExtensionMessages): string {
  const icon = tone === 'redeemed' ? BT_ICON.check : BT_ICON.ticket;
  return (
    `<button type="button" class="pb-bt-chip" data-tone="${tone}" title="${escapeHtml(title)}" ` +
    `aria-label="${escapeHtml(`${msgs.emmaBt.brand}: ${code}`)}">` +
    `${icon}<span class="pb-bt-code-text">${escapeHtml(code)}</span></button>`
  );
}

/** Click copies; the button turns green with "Kopiert" for a moment. */
export function bindCodeCopy(btn: HTMLElement, code: string, msgs: ExtensionMessages) {
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void copyText(code).then(() => {
      if (!btn.isConnected || btn.dataset.copied === '1') return;
      const shown = btn.innerHTML;
      btn.dataset.copied = '1';
      btn.innerHTML = `${BT_ICON.check}<span class="pb-bt-code-text">${escapeHtml(msgs.emmaBt.copied)}</span>`;
      window.setTimeout(() => {
        if (!btn.isConnected) return;
        btn.innerHTML = shown;
        delete btn.dataset.copied;
      }, 1100);
    });
  });
}

const FONT = 'var(--sapFontFamily,"72","72full",Arial,Helvetica,sans-serif)';
const MONO = 'ui-monospace,"Cascadia Mono","SF Mono",Consolas,Menlo,monospace';

/**
 * Shared rules for the code mark, chips and buttons under `scope` (a selector
 * list). Colours carry !important: SAP Horizon restyles buttons and text globally.
 */
export function btBaseCss(scope: string): string {
  const s = (rule: string) =>
    scope
      .split(',')
      .map((x) => `${x.trim()} ${rule}`)
      .join(',');
  return `
    ${s('*')}{box-sizing:border-box}
    ${s('svg')}{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
    ${s('.pb-bt-brand')}{display:inline-flex;align-items:center;gap:.4rem;font-family:${FONT};font-size:.8125rem;font-weight:400;color:#5B6675 !important;white-space:nowrap}
    ${s('.pb-bt-brand svg')}{font-size:1.05rem;color:#7A8594}
    ${s('.pb-bt-brand[data-tone="warn"]')}{color:#9A6A22 !important}
    ${s('.pb-bt-brand[data-tone="warn"] svg')}{color:#B07A26}
    ${s('.pb-bt-meta')}{font-family:${FONT};font-size:.8125rem;color:#6A7686 !important;white-space:nowrap}
    ${s('.pb-bt-muted')}{font-family:${FONT};font-size:.8125rem;color:#6A7686 !important;white-space:nowrap}
    ${s('.pb-bt-skel')}{display:inline-block;width:6.5rem;height:1.75rem;border-radius:.5rem;background:linear-gradient(90deg,#ECEFF3 0%,#F5F7F9 50%,#ECEFF3 100%);background-size:200% 100%;animation:pb-bt-sh 1.1s linear infinite}
    @keyframes pb-bt-sh{to{background-position:-200% 0}}
    @media (prefers-reduced-motion:reduce){${s('.pb-bt-skel')}{animation:none}}

    ${s('.pb-bt-code')}{
      appearance:none;cursor:pointer;margin:0;
      display:inline-flex;align-items:center;gap:.5rem;
      font-family:${MONO};font-size:1.125rem;font-weight:600;letter-spacing:.1em;line-height:1.2;
      padding:.3rem .65rem .3rem .75rem;border-radius:.5rem;
      color:#9E2F2F !important;-webkit-text-fill-color:#9E2F2F !important;
      background:#FBEEEE !important;border:1px solid #F0D3D3 !important;
      transition:background-color .15s,border-color .15s;
    }
    ${s('.pb-bt-code svg')}{font-size:.9rem;opacity:.55}
    ${s('.pb-bt-code:hover')}{background:#F8E4E4 !important}
    ${s('.pb-bt-code:focus-visible')}{outline:2px solid #3B6FA0;outline-offset:2px}
    ${s('.pb-bt-code[data-tone="redeemed"]')},${s('.pb-bt-code[data-copied="1"]')}{
      color:#2F7A53 !important;-webkit-text-fill-color:#2F7A53 !important;background:#EAF5EE !important;border-color:#CBE6D5 !important}
    ${s('.pb-bt-code[data-copied="1"]')}{font-family:${FONT};letter-spacing:0;font-size:.9375rem}
    ${s('.pb-bt-code[data-copied="1"] svg')},${s('.pb-bt-code[data-tone="redeemed"] svg')}{opacity:1}
    ${s('.pb-bt-code[data-tone="expired"]')},${s('.pb-bt-code[data-tone="closed"]')}{
      color:#8A94A3 !important;-webkit-text-fill-color:#8A94A3 !important;background:#F1F3F6 !important;border-color:#E2E6EB !important}
    ${s('.pb-bt-code[data-tone="closed"] .pb-bt-code-text')}{text-decoration:line-through}

    ${s('.pb-bt-btn')}{
      appearance:none;cursor:pointer;margin:0;
      display:inline-flex;align-items:center;gap:.35rem;
      height:2rem;padding:0 .8rem;border-radius:.5rem;
      font-family:${FONT};font-size:.8125rem;font-weight:600;white-space:nowrap;
      color:#fff !important;-webkit-text-fill-color:#fff !important;
      background:#3B6FA0 !important;border:1px solid #3B6FA0 !important;
    }
    ${s('.pb-bt-btn svg')}{font-size:.95rem}
    ${s('.pb-bt-btn:hover')}{background:#335F8A !important;border-color:#335F8A !important}
    ${s('.pb-bt-btn[data-variant="ghost"]')}{color:#3B6FA0 !important;-webkit-text-fill-color:#3B6FA0 !important;background:#fff !important;border-color:#C9D8E7 !important}
    ${s('.pb-bt-btn[data-variant="ghost"]:hover')}{background:#EDF3F8 !important}
    ${s('.pb-bt-btn:focus-visible')}{outline:2px solid #3B6FA0;outline-offset:2px}

    ${s('.pb-bt-chip')}{
      appearance:none;cursor:pointer;margin:0;max-width:100%;
      display:inline-flex;align-items:center;gap:.25rem;
      font-family:${MONO};font-size:.6875rem;font-weight:600;letter-spacing:.05em;line-height:1.25;
      padding:.0625rem .375rem;border-radius:.3125rem;white-space:nowrap;overflow:hidden;
      color:#9E2F2F !important;-webkit-text-fill-color:#9E2F2F !important;
      background:#FBEEEE !important;border:1px solid #F0D3D3 !important;
    }
    ${s('.pb-bt-chip svg')}{font-size:.75rem;opacity:.7}
    ${s('.pb-bt-chip .pb-bt-code-text')}{overflow:hidden;text-overflow:ellipsis}
    ${s('.pb-bt-chip[data-tone="redeemed"]')},${s('.pb-bt-chip[data-copied="1"]')}{
      color:#2F7A53 !important;-webkit-text-fill-color:#2F7A53 !important;background:#EAF5EE !important;border-color:#CBE6D5 !important}
    ${s('.pb-bt-chip[data-copied="1"]')}{font-family:${FONT};letter-spacing:0}
    ${s('.pb-bt-chip[data-tone="expired"]')},${s('.pb-bt-chip[data-tone="closed"]')}{
      color:#8A94A3 !important;-webkit-text-fill-color:#8A94A3 !important;background:#F1F3F6 !important;border-color:#E2E6EB !important}
    ${s('.pb-bt-chip[data-tone="closed"] .pb-bt-code-text')}{text-decoration:line-through}
    ${s('.pb-bt-chip-note')}{font-family:${FONT};font-size:.6875rem;color:#6A7686 !important;white-space:nowrap}
    ${s('.pb-bt-chip-skel')}{display:inline-block;width:3.75rem;height:.95rem;border-radius:.3125rem;background:#ECEFF3}
  `;
}
