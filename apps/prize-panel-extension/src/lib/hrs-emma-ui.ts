/**
 * Look of the HRS billing address inside EMMA: the same parts as BernTicket (label, coloured
 * field that copies, short info), only in the panel's blue. Also used by the preview in the panel.
 */
import type { ExtensionMessages } from '../i18n';
import { BT_ICON, btBaseCss, escapeHtml } from './bt-emma-ui';
import { emmaZoom } from './emma-display';

export const HRS_ID = 'prize-hrs-address';

const FONT = 'var(--sapFontFamily,"72","72full",Arial,Helvetica,sans-serif)';
export const HRS_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/></svg>';

/** The whole address line by line, for the tooltip: the footer may be too narrow for it. */
export function hrsTitle(lines: string[], msgs: ExtensionMessages): string {
  return [msgs.emmaHrs.title, '', ...lines, '', msgs.emmaHrs.hint].join('\n');
}

/** The company as the copy field; "copied" lies on top of it, so nothing next to it moves. */
export function hrsNameHtml(lines: string[], msgs: ExtensionMessages): string {
  return (
    `<button type="button" class="pb-bt-code" data-tone="address" aria-label="${escapeHtml(`${msgs.emmaHrs.title}: ${lines.join(', ')}`)}">` +
    `<span class="pb-bt-code-text">${escapeHtml(lines[0] ?? '')}</span>${BT_ICON.copy}` +
    `<span class="pb-hrs-done">${BT_ICON.check}<span>${escapeHtml(msgs.emmaBt.copied)}</span></span></button>`
  );
}

export function hrsAddressHtml(lines: string[], msgs: ExtensionMessages): string {
  return (
    `<span class="pb-bt-brand">${HRS_ICON}<span>${escapeHtml(msgs.emmaHrs.label)}</span></span>` +
    hrsNameHtml(lines, msgs) +
    `<span class="pb-bt-meta">${escapeHtml(lines.slice(1).join(', '))}</span>`
  );
}

/** On top of btBaseCss for the same `scope`: a name instead of a code, so EMMA's font, and blue instead of red. */
export function hrsAddressCss(scope: string): string {
  const field = `${scope} .pb-bt-code[data-tone="address"]`;
  return `
    ${field}{
      position:relative;min-width:0;
      font-family:${FONT};font-size:.875rem;letter-spacing:0;line-height:1.35rem;
      color:#335F8A !important;-webkit-text-fill-color:#335F8A !important;
      background:#EDF3F8 !important;border-color:#D0DEEB !important;
    }
    ${field}:hover{background:#E3ECF4 !important}
    ${field} .pb-bt-code-text{padding-right:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    ${field} .pb-hrs-done{display:none;position:absolute;inset:0;align-items:center;justify-content:center;gap:.4rem}
    ${field}[data-copied="1"]{
      color:#2F7A53 !important;-webkit-text-fill-color:#2F7A53 !important;background:#EAF5EE !important;border-color:#CBE6D5 !important}
    ${field}[data-copied="1"] > *{visibility:hidden}
    ${field}[data-copied="1"] .pb-hrs-done{display:flex;visibility:visible}
  `;
}

/** The whole chip in EMMA: a calm group like BernTicket's, in the check-in footer or (data-dock) floating. */
export function hrsChipCss(): string {
  const chip = `#${HRS_ID}`;
  const bar = `.sapMTBSpacer:has(> ${chip})`;
  const zoom = emmaZoom('hrsReservation');
  // Room left for padding when the chip is enlarged: EMMA's footer bar does not grow.
  const footerPad = (share: number) => {
    const pad = `clamp(0px, calc((42px / ${zoom} - 25.6px) * ${share}), ${share}rem)`;
    return `padding-top:${pad};padding-bottom:${pad}`;
  };
  return `
    ${bar}{display:flex !important;align-items:center !important;justify-content:center !important;gap:.5rem !important;min-width:0 !important}
    ${chip}{
      box-sizing:border-box;display:inline-flex;align-items:center;gap:.6rem;flex:0 1 auto;min-width:9.5rem;max-width:40rem;
      padding:.2rem .7rem;font-size:.875rem;line-height:1.2;white-space:nowrap;pointer-events:auto;zoom:${zoom};
      background:#F7F8FA;border:1px solid #E4E8EE;border-radius:.625rem;
    }
    ${chip}[data-dock]{
      padding:.25rem .75rem;background:rgba(255,255,255,.97);border-radius:.75rem;
      box-shadow:0 6px 20px rgba(15,23,42,.12),0 1px 3px rgba(15,23,42,.08);
    }
    ${btBaseCss(chip)}
    ${hrsAddressCss(chip)}
    ${chip}:not([data-dock]){${footerPad(0.2)}}
    ${chip}:not([data-dock]) .pb-bt-code{${footerPad(0.3)}}
    /* The address takes the room the others leave: first the town gets shorter, then the label goes
       (data-fit="name"), then the company. Without any room left only the copy sign stays ("icon"). */
    ${chip} .pb-bt-brand{flex:none}
    ${chip} .pb-bt-meta{flex-shrink:9999;min-width:0;overflow:hidden;text-overflow:ellipsis}
    ${chip}[data-fit] .pb-bt-brand span, ${chip}[data-fit="icon"] .pb-bt-code-text,
    ${chip}[data-fit="icon"] .pb-bt-meta, ${chip}[data-fit="icon"] .pb-hrs-done span{display:none}
    ${chip}[data-fit="icon"]{flex:none;min-width:0;gap:.4rem}
    ${chip}[data-fit="icon"] .pb-bt-code::before{content:"\\200b";width:0;margin-right:-.5rem}
  `;
}
