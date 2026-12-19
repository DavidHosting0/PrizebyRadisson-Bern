/**
 * Look of the room suggestion inside EMMA (reservation / check-in and check-in list).
 * Plain CSS, because it lives in SAP's DOM; the panel uses it for its preview.
 */
import { emmaLarge, emmaZoom } from './emma-display';

export const RA_HOST_ID = 'prize-ra-host';
export const RA_ATTR = 'data-prize-room-assign';
export const RA_ASSIGN_ALL_ID = 'prize-ra-assign-all';
export const RA_ASSIGN_COUNT_ID = 'prize-ra-assign-count';

export const RA_ICON_CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';

const FONT = 'var(--sapFontFamily,"72","72full",Arial,Helvetica,sans-serif)';

export function roomSuggestCss(): string {
  return `
    /* Detail: one calm group under the Room field, in the document flow.
       Same family as the BernTicket toolbar group (muted label, chip, ghost / primary buttons). */
    #${RA_HOST_ID}{
      zoom:${emmaZoom('roomReservation')};
      box-sizing:border-box;
      position:static;
      display:flex;
      flex-flow:row wrap;
      align-items:center;
      gap:0.375rem 0.5rem;
      flex:1 0 100%;
      width:100%;
      max-width:100%;
      min-height:2.5rem;
      margin:0.375rem 0 0 0;
      padding:0.3125rem 0.3125rem 0.3125rem 0.625rem;
      font-family:${FONT};
      font-size:0.875rem;
      line-height:1.25;
      color:#1F2A37;
      background:#F7F8FA;
      border:1px solid #E4E8EE;
      border-radius:0.625rem;
      box-shadow:none;
      z-index:auto;
      pointer-events:auto;
    }
    #${RA_HOST_ID}:has(> .pb-ra-note){padding-right:0.625rem;}
    #${RA_HOST_ID}:has(> .pb-ra-main){justify-content:flex-end;}
    #${RA_HOST_ID} *{box-sizing:border-box;}
    #${RA_HOST_ID} svg{display:block;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
    #${RA_HOST_ID} .pb-ra-main{display:contents;}
    #${RA_HOST_ID} .pb-ra-info{
      order:0;flex:1 1 auto;min-width:0;
      display:flex;align-items:center;flex-wrap:wrap;gap:0.25rem 0.5rem;
    }
    #${RA_HOST_ID} .pb-ra-label{
      font-size:0.8125rem;font-weight:400;white-space:nowrap;
      color:#5B6B7F !important;
    }
    #${RA_HOST_ID} .pb-ra-room{
      display:inline-flex;align-items:center;
      height:1.5rem;padding:0 0.5rem;
      font-family:${FONT};font-size:0.875rem;font-weight:500;line-height:1;
      font-variant-numeric:tabular-nums;letter-spacing:0.02em;white-space:nowrap;
      color:#1F3A57 !important;-webkit-text-fill-color:#1F3A57 !important;
      background:#EEF4FA;border:1px solid #CFDFEE;border-radius:7px;
    }
    #${RA_HOST_ID} .pb-ra-meta{
      margin:0;min-width:0;
      font-size:0.8125rem;font-weight:400;
      color:#6A7686 !important;
    }
    #${RA_HOST_ID} .pb-ra-now{
      order:1;
      appearance:none;cursor:pointer;margin:0;
      display:inline-flex;align-items:center;
      height:1.75rem;padding:0 0.7rem;border-radius:7px;
      font-family:${FONT};font-size:0.8125rem;font-weight:600;line-height:1;white-space:nowrap;
      color:#3B6FA0 !important;-webkit-text-fill-color:#3B6FA0 !important;
      background:#fff !important;border:1px solid #C9D8E7 !important;
      transition:background-color .15s,border-color .15s;
    }
    #${RA_HOST_ID} .pb-ra-now:hover{background:#EDF3F8 !important;}
    #${RA_HOST_ID} .pb-ra-actions{
      order:2;display:flex;align-items:center;gap:0.375rem;flex-shrink:0;margin:0;
    }
    #${RA_HOST_ID} .pb-ra-nudge{display:inline-flex;align-items:center;}
    #${RA_HOST_ID} .pb-ra-btn{
      appearance:none;cursor:pointer;margin:0;padding:0;
      display:inline-flex;align-items:center;justify-content:center;
      width:1.75rem;height:1.75rem;border-radius:7px;
      color:#3B6FA0 !important;
      background:#fff !important;border:1px solid #C9D8E7 !important;
      transition:background-color .15s,border-color .15s;
    }
    #${RA_HOST_ID} .pb-ra-btn:hover{background:#EDF3F8 !important;}
    #${RA_HOST_ID} .pb-ra-btn svg{width:0.875rem;height:0.875rem;}
    #${RA_HOST_ID} .pb-ra-nudge .pb-ra-btn{width:1.625rem;}
    #${RA_HOST_ID} .pb-ra-nudge .pb-ra-up{border-radius:7px 0 0 7px;}
    #${RA_HOST_ID} .pb-ra-nudge .pb-ra-down{border-radius:0 7px 7px 0;margin-left:-1px;}
    #${RA_HOST_ID} .pb-ra-btn.pb-ra-accept{
      width:2rem;
      color:#fff !important;
      background:#3B6FA0 !important;border-color:#3B6FA0 !important;
    }
    #${RA_HOST_ID} .pb-ra-btn.pb-ra-accept:hover{background:#335F8A !important;border-color:#335F8A !important;}
    #${RA_HOST_ID} .pb-ra-btn:focus-visible,
    #${RA_HOST_ID} .pb-ra-now:focus-visible{outline:2px solid #3B6FA0;outline-offset:2px;position:relative;z-index:1;}
    #${RA_HOST_ID} .pb-ra-status{
      order:3;flex:1 0 100%;
      font-size:0.75rem;font-weight:500;
      color:#2F7A53 !important;
    }
    #${RA_HOST_ID} .pb-ra-status.pb-ra-warn{color:#9A6A22 !important;}
    #${RA_HOST_ID} .pb-ra-note{
      font-size:0.8125rem;font-weight:400;line-height:1.25;
      color:#5B6B7F !important;
    }
    #${RA_HOST_ID} .pb-ra-top{display:flex;align-items:center;justify-content:space-between;gap:0.5rem;}
    #${RA_HOST_ID} .pb-ra-title{
      display:inline-flex;align-items:center;gap:0.375rem;
      font-size:0.8125rem;font-weight:400;color:#5B6B7F;
    }
    #${RA_HOST_ID} .pb-ra-dot{width:0.375rem;height:0.375rem;border-radius:999px;background:#3B6FA0;}
    #${RA_HOST_ID} .pb-ra-badge{
      font-size:0.6875rem;font-weight:500;color:#5B6B7F;background:#EEF2F6;
      border-radius:999px;padding:0.0625rem 0.375rem;white-space:nowrap;
    }
    #${RA_HOST_ID} .pb-ra-menu{
      order:4;flex:1 0 100%;
      display:flex;flex-direction:column;gap:1px;
      margin-top:0.125rem;padding-top:0.25rem;border-top:1px solid #E4E8EE;
    }
    #${RA_HOST_ID} .pb-ra-menu.pb-ra-hidden{display:none;}
    #${RA_HOST_ID} .pb-ra-opt{
      appearance:none;cursor:pointer;width:100%;margin:0;
      padding:0.375rem 0.5rem;border-radius:6px;text-align:left;
      font-family:${FONT};font-size:0.8125rem;font-weight:400;line-height:1.25;
      color:#1F2A37 !important;background:transparent !important;border:0 !important;
    }
    #${RA_HOST_ID} .pb-ra-opt:hover{background:#EEF2F6 !important;}

    /* Check-in list Room column — one line, same height as an EMMA room number */
    .sapUiTableDataCell:has([${RA_ATTR}="row"]) .sapUiTableCellInner,
    .sapUiTableDataCell:has([${RA_ATTR}="row"]) .sapMVBox{
      overflow:visible !important;
      max-height:none !important;
    }
    [${RA_ATTR}="row"]{
      zoom:${emmaZoom('roomList')};
      display:inline-flex !important;
      align-items:center;
      gap:0.25rem;
      margin:0;
      height:1.5rem;
      line-height:1;
      max-width:100%;
      flex-shrink:0;
      position:relative;
      z-index:20;
      pointer-events:auto;
      vertical-align:middle;
    }
    ${emmaLarge('roomList')} [${RA_ATTR}="row"]{flex-wrap:wrap;height:auto;min-height:1.5rem;}
    /* Same proportions as the BernTicket list chip (.pb-bt-chip); blue = ready, amber = not ready yet */
    [${RA_ATTR}="row"] .pb-ra-row-code{
      box-sizing:border-box;
      display:inline-flex;
      align-items:center;
      gap:0.25rem;
      padding:0.0625rem 0.375rem;
      border-radius:0.3125rem;
      font-family:${FONT};
      font-size:0.6875rem;
      font-weight:600;
      line-height:1.25;
      letter-spacing:0.04em;
      font-variant-numeric:tabular-nums;
      white-space:nowrap;
      color:#1F3A57 !important;-webkit-text-fill-color:#1F3A57 !important;
      background:#EEF4FA !important;
      border:1px solid #CFDFEE !important;
    }
    [${RA_ATTR}="row"] .pb-ra-row-code::before{
      content:"";
      width:0.375rem;
      height:0.375rem;
      border-radius:999px;
      background:#4E9A72;
      flex:0 0 auto;
    }
    [${RA_ATTR}="row"] .pb-ra-row-code.pb-ra-dirty{
      color:#7A5418 !important;-webkit-text-fill-color:#7A5418 !important;
      background:#FBF4E8 !important;
      border-color:#EFDDBF !important;
    }
    [${RA_ATTR}="row"] .pb-ra-row-code.pb-ra-dirty::before{background:#C98A2E;}
    [${RA_ATTR}="row"] .pb-ra-row-note{
      display:inline-block;
      max-width:8.5rem;
      font-family:${FONT};
      font-size:0.6875rem;
      font-weight:500;
      line-height:1.25;
      color:#9A6A22 !important;
      white-space:nowrap;
      overflow:hidden;
      text-overflow:ellipsis;
    }
    [${RA_ATTR}="row"] .pb-ra-row-note.is-error{color:#9E2F2F !important;}
    [${RA_ATTR}="row"] .pb-ra-row-accept{
      box-sizing:border-box;
      appearance:none;cursor:pointer;margin:0;padding:0;
      display:inline-flex;align-items:center;justify-content:center;
      width:1.125rem;height:1.125rem;
      border-radius:0.3125rem;
      color:#3B6FA0 !important;
      background:#fff !important;
      border:1px solid #C9D8E7 !important;
      transition:background-color .15s,border-color .15s,color .15s;
    }
    [${RA_ATTR}="row"] .pb-ra-row-accept:hover{
      color:#fff !important;background:#3B6FA0 !important;border-color:#3B6FA0 !important;
    }
    [${RA_ATTR}="row"] .pb-ra-row-accept:focus-visible{outline:2px solid #3B6FA0;outline-offset:1px;}
    [${RA_ATTR}="row"] .pb-ra-row-accept svg{
      width:0.6875rem;height:0.6875rem;display:block;
      fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;
    }
    #${RA_ASSIGN_ALL_ID}{margin-inline-end:0.25rem;}
    #${RA_ASSIGN_COUNT_ID}{
      display:inline-flex;align-items:center;
      margin-inline-end:0.5rem;
      font-family:var(--sapFontFamily,"72",Arial,Helvetica,sans-serif);
      font-size:0.875rem;font-weight:600;
      color:var(--sapTextColor,#1d2d3e);
      white-space:nowrap;
    }
  `;
}
