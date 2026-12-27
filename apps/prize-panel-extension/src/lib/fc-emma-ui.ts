/**
 * Look of the parking and breakfast buttons in EMMA's folio management, and of the
 * card they open. The panel uses the buttons for its preview.
 */
import type { ExtensionMessages } from '../i18n';
import { escapeHtml } from './bt-emma-ui';

const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

export const FC_ICON = {
  parking: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M9.5 17V7.5h3.25a2.9 2.9 0 0 1 0 5.8H9.5"/>'),
  breakfast: svg('<path d="M17 9h1.5a3 3 0 0 1 0 6H17"/><path d="M4 9h13v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M8 2.5v3M12.5 2.5v3"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
};

export type FcKind = 'parking' | 'breakfast';
export const FC_KINDS: FcKind[] = ['parking', 'breakfast'];

export function folioButtonHtml(kind: FcKind, msgs: ExtensionMessages): string {
  return (
    `<button type="button" class="pb-fc-open" data-open="${kind}" aria-haspopup="dialog">` +
    `${FC_ICON[kind]}<span>${escapeHtml(msgs.emmaCharges[kind])}</span></button>`
  );
}

const FONT = '"72","72full",Inter,"Segoe UI",system-ui,Arial,sans-serif';

/** Rules under `.pb-fc`. The card's confirm button sits exactly on the button that opened it. */
export const FC_CSS = `
.pb-fc,.pb-fc *{box-sizing:border-box}
.pb-fc{display:inline-flex;gap:6px;font-family:${FONT};font-size:13px;line-height:1.35;color:#1F2A37;-webkit-font-smoothing:antialiased}
.pb-fc [hidden]{display:none !important}
.pb-fc svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.pb-fc button{appearance:none;margin:0;font:inherit;cursor:pointer}
.pb-fc button:focus-visible{outline:2px solid #3B6FA0;outline-offset:2px}
.pb-fc button:disabled{cursor:not-allowed}
.pb-fc-slot{position:relative}

.pb-fc .pb-fc-open{
  display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px 0 10px;white-space:nowrap;
  font-weight:600;color:#335F8A;background:#fff;border:1px solid #C9D8E7;border-radius:9px;
  box-shadow:0 1px 2px rgba(15,23,42,.06);transition:background-color .15s;
}
.pb-fc .pb-fc-open:hover:not(:disabled){background:#EDF3F8}
.pb-fc .pb-fc-open:disabled{color:#8A94A3;background:#F4F6F8;border-color:#E2E6EB}
.pb-fc .pb-fc-open[data-done]{color:#2F7A53;background:#EAF5EE;border-color:#CBE6D5}
.pb-fc[data-card] .pb-fc-open{visibility:hidden}

.pb-fc-card{
  position:absolute;top:-9px;right:-9px;width:352px;padding:8px;
  max-height:calc(100vh - 32px);overflow:auto;
  background:#fff;border:1px solid #DDE3EA;border-radius:16px;
  box-shadow:0 18px 48px rgba(15,23,42,.2),0 2px 6px rgba(15,23,42,.08);
}
.pb-fc-head{display:flex;align-items:center;gap:8px;min-height:32px;padding-left:8px}
.pb-fc-title{flex:1;min-width:0}
.pb-fc-title b{display:block;font-size:14px;font-weight:600;line-height:17px}
.pb-fc-title span{display:block;font-size:11px;line-height:14px;color:#6A7686;font-variant-numeric:tabular-nums;white-space:nowrap}
.pb-fc .pb-fc-go{
  display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;white-space:nowrap;
  font-weight:600;font-variant-numeric:tabular-nums;color:#fff;background:#3B6FA0;border:1px solid #3B6FA0;border-radius:9px;
}
.pb-fc .pb-fc-go:hover:not(:disabled){background:#335F8A}
.pb-fc .pb-fc-go:disabled{opacity:.5}

.pb-fc-body{display:flex;flex-direction:column;gap:14px;padding:14px 8px 6px}
.pb-fc-sec{display:flex;flex-direction:column;gap:8px}
.pb-fc-line{display:flex;align-items:center;justify-content:space-between;gap:10px}
.pb-fc-label{font-size:12px;color:#6A7686}
.pb-fc .pb-fc-pill{
  height:30px;padding:0 11px;font-size:12.5px;font-weight:500;white-space:nowrap;color:#45536A;
  background:#fff;border:1px solid #DDE3EA;border-radius:999px;transition:background-color .15s,border-color .15s;
}
.pb-fc .pb-fc-pill:hover:not(:disabled){background:#F4F7FA}
.pb-fc .pb-fc-pill[data-in]{background:#F1F6FA;border-color:#DCE8F2}
.pb-fc .pb-fc-pill[aria-pressed="true"]{color:#1F4E79;background:#E3EEF8;border-color:#A9C7E2;font-weight:600}
.pb-fc-days{display:flex;flex-wrap:wrap;gap:6px;max-height:158px;overflow:auto}
.pb-fc-days .pb-fc-pill{font-variant-numeric:tabular-nums}
.pb-fc-step{display:inline-flex;align-items:center;gap:4px}
.pb-fc-step output{min-width:30px;text-align:center;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
.pb-fc-step[data-wide] output{min-width:78px}
.pb-fc-step button{
  display:grid;place-items:center;width:32px;height:32px;padding:0;color:#335F8A;
  background:#fff;border:1px solid #DDE3EA;border-radius:9px;
}
.pb-fc-step button:hover:not(:disabled){background:#EDF3F8}
.pb-fc-step button:disabled{opacity:.4}
.pb-fc-step svg{width:15px;height:15px}
.pb-fc-price{color:#6A7686;font-size:12px;font-variant-numeric:tabular-nums}
.pb-fc-note,.pb-fc-error{margin:0;padding:8px 10px;border-radius:10px;font-size:12.5px}
.pb-fc-note{color:#7A5418;background:#FBF4E8}
.pb-fc-error{color:#9E2F2F;background:#FBEEEE}
.pb-fc .pb-fc-cancel{align-self:flex-end;height:28px;padding:0 10px;font-size:12.5px;color:#6A7686;background:none;border:0;border-radius:8px}
.pb-fc .pb-fc-cancel:hover:not(:disabled){background:#F1F4F7}
`;
