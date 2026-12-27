/**
 * Look of the HRS billing address inside EMMA: the same parts as BernTicket (label, coloured
 * field that copies, short info), only in the panel's blue. Also used by the preview in the panel.
 */
import type { ExtensionMessages } from '../i18n';
import { BT_ICON, escapeHtml } from './bt-emma-ui';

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
