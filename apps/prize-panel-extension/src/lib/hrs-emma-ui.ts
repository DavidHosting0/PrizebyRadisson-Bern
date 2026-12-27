/** Look of the HRS billing address inside EMMA; also used by the preview in the panel. */
import type { ExtensionMessages } from '../i18n';
import { BT_ICON, escapeHtml } from './bt-emma-ui';
import { emmaLarge, emmaZoom } from './emma-display';

export const HRS_ID = 'prize-hrs-address';

const FONT = 'var(--sapFontFamily,"72","72full",Arial,Helvetica,sans-serif)';
const INVOICE =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/></svg>';

/** Company on the first line, street, town and country on the second. The tooltip has it line by line. */
export function hrsChipHtml(lines: string[], msgs: ExtensionMessages): string {
  const title = [msgs.emmaHrs.title, '', ...lines, '', msgs.emmaHrs.hint].join('\n');
  const [name, ...rest] = lines;
  return (
    `<button type="button" class="pb-hrs" title="${escapeHtml(title)}" aria-label="${escapeHtml(`${msgs.emmaHrs.title}: ${lines.join(', ')}`)}">` +
    `<span class="pb-hrs-label">${INVOICE}<span>${escapeHtml(msgs.emmaHrs.label)}</span></span>` +
    `<span class="pb-hrs-lines"><span class="pb-hrs-name">${escapeHtml(name ?? '')}</span>` +
    `<span class="pb-hrs-rest">${escapeHtml(rest.join(', '))}</span></span>` +
    `<span class="pb-hrs-copy">${BT_ICON.copy}</span></button>`
  );
}

/** Rules under `scope`. Colours carry !important: SAP Horizon restyles buttons and text globally. */
export function hrsChipCss(scope: string): string {
  return `
    ${scope} .pb-hrs{
      appearance:none;cursor:pointer;margin:0;box-sizing:border-box;min-width:0;max-width:100%;
      display:inline-flex;align-items:center;gap:.6rem;
      padding:.15rem .6rem .15rem .7rem;border-radius:.625rem;
      font-family:${FONT};font-size:.8125rem;line-height:1.2;text-align:left;
      color:#2C3A4B !important;-webkit-text-fill-color:currentColor !important;
      background:#F7F8FA !important;border:1px solid #E4E8EE !important;
      transition:background-color .15s,border-color .15s;
    }
    ${scope} .pb-hrs:hover{background:#EEF1F5 !important}
    ${scope} .pb-hrs:focus-visible{outline:2px solid #3B6FA0;outline-offset:2px}
    ${scope} .pb-hrs svg{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
    ${scope} .pb-hrs-label{display:inline-flex;align-items:center;gap:.4rem;flex:none;color:#5B6675 !important;white-space:nowrap}
    ${scope} .pb-hrs-label svg{font-size:1.05rem;color:#7A8594}
    ${scope} .pb-hrs-lines{display:flex;flex-direction:column;gap:.05rem;min-width:0}
    ${scope} .pb-hrs-name,${scope} .pb-hrs-rest{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    ${scope} .pb-hrs-name{font-weight:600}
    ${scope} .pb-hrs-rest{font-size:.75rem;color:#5B6675 !important}
    ${scope} .pb-hrs-copy{display:inline-flex;font-size:.85rem;color:#7A8594 !important}
    ${scope} .pb-hrs[data-copied="1"]{background:#EAF5EE !important;border-color:#CBE6D5 !important}
    ${scope} .pb-hrs[data-copied="1"] .pb-hrs-label,${scope} .pb-hrs[data-copied="1"] .pb-hrs-label svg{color:#2F7A53 !important}
  `;
}

/** In EMMA: size from the panel; EMMA's footer bar does not grow, so an enlarged address stands on one line. */
export function hrsPlaceCss(toolbar: string): string {
  return `
    #${HRS_ID}{display:flex;min-width:0;box-sizing:border-box;pointer-events:auto;zoom:${emmaZoom('hrsReservation')}}
    ${hrsChipCss(`#${HRS_ID}`)}
    ${emmaLarge('hrsReservation')} ${toolbar} #${HRS_ID} .pb-hrs-lines{flex-direction:row;gap:.5rem;align-items:baseline}
    ${emmaLarge('hrsReservation')} ${toolbar} #${HRS_ID} .pb-hrs-rest{flex-shrink:99}
    ${emmaLarge('hrsReservation')} ${toolbar} #${HRS_ID} :is(.pb-hrs-label span,.pb-hrs-copy){display:none}
    /* Little room: the address matters more than the words next to it. */
    @media (max-width:1200px){#${HRS_ID} :is(.pb-hrs-label span,.pb-hrs-copy){display:none}}
  `;
}
