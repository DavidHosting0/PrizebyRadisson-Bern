/** Look of the print button inside EMMA. Also used for the preview in the panel's settings. */
import { BT_ICON, escapeHtml } from './bt-emma-ui';

const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

export const PR_ICON = {
  printer: svg('<path d="M7 8V4h10v4M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M7 14h10v6H7z"/>'),
  more: svg('<path d="m6 15 6-6 6 6"/>'),
  busy: svg('<path d="M21 12a9 9 0 1 1-6.2-8.6"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  check: BT_ICON.check,
  alert: BT_ICON.alert,
};

export type PrTone = 'idle' | 'busy' | 'wait' | 'done' | 'failed';

const TONE_ICON: Record<PrTone, string> = {
  idle: PR_ICON.printer,
  busy: PR_ICON.busy,
  wait: PR_ICON.alert,
  done: PR_ICON.check,
  failed: PR_ICON.alert,
};

/** Print button, with an arrow when there is more than one printer. */
export function printButtonHtml(o: { label: string; title: string; tone: PrTone; choose: string | null }): string {
  const waiting = o.tone === 'busy' || o.tone === 'wait';
  return (
    `<button type="button" class="pb-pr-main" data-do="print" data-tone="${o.tone}" title="${escapeHtml(o.title)}"` +
    ` aria-label="${escapeHtml(o.title)}"${waiting ? ' aria-disabled="true"' : ''}>${TONE_ICON[o.tone]}` +
    `<span class="pb-pr-text">${escapeHtml(o.label)}</span></button>` +
    (o.choose
      ? `<button type="button" class="pb-pr-more" data-do="menu" aria-haspopup="menu" title="${escapeHtml(o.choose)}"` +
        ` aria-label="${escapeHtml(o.choose)}">${PR_ICON.more}</button>`
      : '')
  );
}

const FONT = 'var(--sapFontFamily,"72","72full",Arial,Helvetica,sans-serif)';

/** Rules under `scope` (one selector). Colours carry !important: SAP Horizon restyles buttons globally. */
export function printBaseCss(scope: string): string {
  return `
    ${scope}, ${scope} *{box-sizing:border-box}
    ${scope} svg{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
    ${scope} button{
      appearance:none;cursor:pointer;margin:0;
      display:inline-flex;align-items:center;justify-content:center;gap:.4rem;height:2rem;
      font-family:${FONT};font-size:.8125rem;font-weight:600;white-space:nowrap;
      color:#3B6FA0 !important;-webkit-text-fill-color:#3B6FA0 !important;
      background:#fff !important;border:1px solid #C9D8E7 !important;border-radius:.5rem;
      transition:background-color .15s;
    }
    ${scope} button svg{font-size:1rem}
    ${scope} button:hover{background:#EDF3F8 !important}
    ${scope} button:focus-visible{outline:2px solid #3B6FA0;outline-offset:2px;position:relative;z-index:1}
    ${scope} .pb-pr-main{padding:0 .8rem 0 .7rem}
    ${scope} .pb-pr-more{padding:0 .4rem}
    ${scope} .pb-pr-main:not(:last-child){border-top-right-radius:0;border-bottom-right-radius:0}
    ${scope} .pb-pr-more{border-top-left-radius:0;border-bottom-left-radius:0;border-left:0 !important}
    ${scope} .pb-pr-main[aria-disabled="true"]{cursor:default}
    ${scope} .pb-pr-main[data-tone="busy"]{color:#6A7686 !important;-webkit-text-fill-color:#6A7686 !important;background:#F7F8FA !important}
    ${scope} .pb-pr-main[data-tone="busy"] svg{animation:pb-pr-turn .9s linear infinite}
    ${scope} .pb-pr-main[data-tone="wait"], ${scope} .pb-pr-main[data-tone="failed"]{
      color:#9A6A22 !important;-webkit-text-fill-color:#9A6A22 !important;background:#FDF6E9 !important;border-color:#EEDDBB !important}
    ${scope} .pb-pr-main[data-tone="done"]{
      color:#2F7A53 !important;-webkit-text-fill-color:#2F7A53 !important;background:#EAF5EE !important;border-color:#CBE6D5 !important}
    @keyframes pb-pr-turn{to{transform:rotate(360deg)}}
    @media (prefers-reduced-motion:reduce){${scope} .pb-pr-main[data-tone="busy"] svg{animation-duration:3s}}
  `;
}

/** Card above the button: the printers to choose from, or why nothing was printed. */
export function printPopoverCss(scope: string): string {
  return `
    ${scope}{
      box-sizing:border-box;width:max-content;min-width:13rem;max-width:20rem;padding:.375rem;
      background:#fff;border:1px solid #E4E8EE;border-radius:.75rem;
      box-shadow:0 10px 30px rgba(15,23,42,.16),0 1px 3px rgba(15,23,42,.08);
      font-family:${FONT};font-size:.875rem;line-height:1.35;color:#32404F;
    }
    ${scope} *{box-sizing:border-box}
    ${scope} svg{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
    ${scope} .pb-pr-head{margin:0;padding:.3rem .5rem .35rem;font-size:.75rem;color:#6A7686}
    ${scope} .pb-pr-item{
      appearance:none;cursor:pointer;margin:0;width:100%;min-height:2.25rem;padding:.35rem .5rem;
      display:flex;align-items:center;gap:.5rem;text-align:left;font:inherit;
      color:#32404F !important;-webkit-text-fill-color:#32404F !important;
      background:transparent !important;border:0 !important;border-radius:.5rem;
    }
    ${scope} .pb-pr-item > span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    ${scope} .pb-pr-item small{font-size:.75rem;color:#9A6A22;-webkit-text-fill-color:#9A6A22}
    ${scope} .pb-pr-item svg{color:#3B6FA0}
    ${scope} .pb-pr-item:not(:disabled):hover, ${scope} .pb-pr-item:focus-visible{background:#EDF3F8 !important;outline:none}
    ${scope} .pb-pr-item:disabled{cursor:default;opacity:.6}
    ${scope} .pb-pr-error{display:flex;align-items:flex-start;gap:.5rem;padding:.4rem .25rem .4rem .5rem}
    ${scope} .pb-pr-error > svg{margin-top:.15rem;font-size:1.05rem;color:#B07A26}
    ${scope} .pb-pr-error p{margin:0;flex:1;white-space:normal}
    ${scope} .pb-pr-error strong{display:block;font-weight:600}
    ${scope} .pb-pr-close{
      appearance:none;cursor:pointer;margin:-.2rem 0 0;padding:.35rem;line-height:0;border:0 !important;border-radius:.4rem;
      background:transparent !important;color:#6A7686 !important}
    ${scope} .pb-pr-close:hover{background:#F1F3F6 !important}
  `;
}
