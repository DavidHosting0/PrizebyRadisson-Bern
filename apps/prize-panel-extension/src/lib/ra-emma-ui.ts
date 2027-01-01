/**
 * Look of the room suggestion inside EMMA (reservation / check-in and check-in list).
 * Plain HTML strings and CSS, because these live in SAP's DOM; the panel uses them for its preview.
 */
import { floorFromRoomNumber, type RoomSuggestion } from '@housekeeping/shared';
import { interpolate, type ExtensionMessages } from '../i18n';
import { escapeHtml } from './bt-emma-ui';
import { emmaZoom } from './emma-display';

export const RA_HOST_ID = 'prize-ra-host';
export const RA_ATTR = 'data-prize-room-assign';
export const RA_ASSIGN_ALL_ID = 'prize-ra-assign-all';
/** Field next to the button: which rooms. Same id in emma-room-which-page.ts. */
export const RA_ASSIGN_WHICH_ID = 'prize-ra-assign-which';

type Texts = ExtensionMessages['emmaRoom'];
/** Housekeeping status as on the website, or OCCUPIED while last night's guest is still in the room. */
export type RaStatus = keyof Texts['status'];

const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
const ICON = {
  check: svg('<path d="M5 13l4 4L19 7"/>'),
  retry: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
};
const SPINNER = '<span class="pb-ra-spin" aria-hidden="true"></span>';

/** EMMA always writes four digits. */
export function emmaRoomText(room: string): string {
  return /^\d+$/.test(room) ? room.padStart(4, '0') : room;
}

export function roomStatusOf(
  suggestion: Pick<RoomSuggestion, 'roomStatus' | 'stillOccupied'>,
): RaStatus | null {
  return suggestion.stillOccupied ? 'OCCUPIED' : (suggestion.roomStatus ?? null);
}

/** Why this room, at most three. The status already says when a room is not ready. */
export function suggestionReasons(reasons: RoomSuggestion['reasons'], m: Texts): string[] {
  return reasons
    .filter((reason) => reason !== 'not_ready')
    .map((reason) => m.reasons[reason])
    .filter(Boolean)
    .slice(0, 3);
}

export function floorText(suggestion: Pick<RoomSuggestion, 'floor' | 'roomNumber'>, m: Texts): string {
  const floor = suggestion.floor ?? floorFromRoomNumber(suggestion.roomNumber);
  return floor == null ? '' : interpolate(m.floor, { floor: floor < 0 ? `−${Math.abs(floor)}` : floor });
}

export type RaChip = {
  room: string;
  status: RaStatus | null;
  /** auto = our server gave the room and may still change it; the check mark keeps it. */
  state:
    | { kind: 'busy' }
    | { kind: 'done' }
    | { kind: 'error'; refused: boolean }
    | { kind: 'auto'; busy: boolean }
    | null;
};

/** Check-in list: number, status, check mark. */
export function roomChipHtml({ room, status, state }: RaChip, m: Texts): string {
  const number = emmaRoomText(room);
  const tone = state?.kind ?? status ?? '';
  const word =
    state?.kind === 'busy'
      ? m.assigning
      : state?.kind === 'done'
        ? m.assigned
        : state?.kind === 'error'
          ? m.notAssigned
          : state?.kind === 'auto'
            ? m.auto
            : status
              ? m.status[status]
              : '';
  const label =
    state?.kind === 'error'
      ? state.refused
        ? m.otherRoom
        : m.retry
      : interpolate(state?.kind === 'auto' ? m.keepRoom : m.assignRoom, { room: number });
  const end =
    state?.kind === 'busy' || (state?.kind === 'auto' && state.busy)
      ? SPINNER
      : state?.kind === 'done'
        ? `<span class="pb-ra-ok">${ICON.check}</span>`
        : `<button type="button" class="pb-ra-go" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">` +
          `${state?.kind === 'error' ? ICON.retry : ICON.check}</button>`;
  return (
    `<span class="pb-ra-chip" data-tone="${tone}">` +
    `<span class="pb-ra-num">${escapeHtml(number)}</span>` +
    `<span class="pb-ra-word">${escapeHtml(word)}</span></span>${end}`
  );
}

export function roomNoteHtml(text: string, isError: boolean): string {
  return `<span class="pb-ra-row-note${isError ? ' is-error' : ''}">${escapeHtml(text)}</span>`;
}

export type RaCard = {
  suggestion: RoomSuggestion | null;
  busy: boolean;
  message: { text: string; warn: boolean } | null;
  /** Buttons to change the suggestion; off in the preview. */
  changeable: boolean;
};

/** Open reservation / check-in: one card under the empty Room field. */
export function roomCardHtml({ suggestion, busy, message, changeable }: RaCard, m: Texts): string {
  const off = busy ? ' disabled' : '';
  const note = message
    ? `<p class="pb-ra-message${message.warn ? ' is-warn' : ''}" role="status">${escapeHtml(message.text)}</p>`
    : '';
  if (!suggestion) {
    const search = changeable
      ? `<div class="pb-ra-actions"><button type="button" class="pb-ra-quiet" data-ra="now"${off}>` +
        `${busy ? SPINNER : ''}${escapeHtml(m.findRoom)}</button></div>`
      : '';
    return note + search;
  }
  const status = roomStatusOf(suggestion);
  const why = suggestionReasons(suggestion.reasons, m).join(' · ');
  const showNow = changeable && (status !== 'INSPECTED' || !suggestion.readyNow);
  return (
    `<div class="pb-ra-head">` +
    `<span class="pb-ra-title">${escapeHtml(m.labelDefault)}</span>` +
    `<span class="pb-ra-room">${escapeHtml(emmaRoomText(suggestion.roomNumber))}</span>` +
    `<span class="pb-ra-floor">${escapeHtml(floorText(suggestion, m))}</span>` +
    (status ? `<span class="pb-ra-pill" data-tone="${status}">${escapeHtml(m.status[status])}</span>` : '') +
    `</div>` +
    (why ? `<p class="pb-ra-why">${escapeHtml(why)}</p>` : '') +
    `<div class="pb-ra-actions">` +
    `<button type="button" class="pb-ra-primary" data-ra="assign"${off}>${busy ? SPINNER : ''}${escapeHtml(m.assign)}</button>` +
    (changeable
      ? `<button type="button" class="pb-ra-quiet" data-ra="up"${off}>${ICON.up}${escapeHtml(m.higher)}</button>` +
        `<button type="button" class="pb-ra-quiet" data-ra="down"${off}>${ICON.down}${escapeHtml(m.lower)}</button>`
      : '') +
    (showNow
      ? `<button type="button" class="pb-ra-quiet" data-ra="now" title="${escapeHtml(m.arrivingNowHint)}"${off}>${escapeHtml(m.arrivingNow)}</button>`
      : '') +
    `</div>${note}`
  );
}

const FONT = 'var(--sapFontFamily,"72","72full",Arial,Helvetica,sans-serif)';

/** Same hues as the room tiles on the website, in EMMA's light surroundings. */
const TONES: Record<string, { ink: string; dot: string; fill: string }> = {
  INSPECTED: { ink: '#25694A', dot: '#3E9B6E', fill: '#E9F5EF' },
  CLEAN: { ink: '#9A4E14', dot: '#E8873A', fill: '#FDF1E7' },
  IN_PROGRESS: { ink: '#7C5A08', dot: '#DDAE1F', fill: '#FBF5DF' },
  DIRTY: { ink: '#9C3030', dot: '#D45656', fill: '#FBECEC' },
  OUT_OF_ORDER: { ink: '#5E4A95', dot: '#8B73C9', fill: '#F1EDFA' },
  OCCUPIED: { ink: '#2F5F8C', dot: '#5A93C6', fill: '#EAF2FA' },
};

export function roomSuggestCss(): string {
  const row = `[${RA_ATTR}="row"]`;
  const host = `#${RA_HOST_ID}`;
  const tones = Object.entries(TONES)
    .map(
      ([status, tone]) =>
        `${row} [data-tone="${status}"]{--ra-ink:${tone.ink};--ra-dot:${tone.dot};}` +
        `${host} [data-tone="${status}"]{--ra-ink:${tone.ink};--ra-dot:${tone.dot};--ra-fill:${tone.fill};}`,
    )
    .join('\n');
  return `
    ${row} *,${host},${host} *{box-sizing:border-box;}
    ${row} svg,${host} svg{
      display:block;flex:none;fill:none;stroke:currentColor;stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round;
    }
    .pb-ra-spin{
      display:inline-block;flex:none;width:0.875rem;height:0.875rem;
      border:2px solid currentColor;border-right-color:transparent;border-radius:999px;opacity:.65;
      animation:pb-ra-spin .8s linear infinite;
    }
    @keyframes pb-ra-spin{to{transform:rotate(360deg);}}
    @media (prefers-reduced-motion:reduce){.pb-ra-spin{animation-duration:3s;}}

    /* ---------- Check-in list ---------- */
    .sapUiTableDataCell:has(${row}) .sapUiTableCellInner,
    .sapUiTableDataCell:has(${row}) .sapMVBox{overflow:visible !important;max-height:none !important;}
    /* The empty room text would only push the chip down a line; next to an automatic room the chip has the number. */
    .sapMText:has(+ ${row}){display:none !important;}
    ${row}{
      zoom:${emmaZoom('roomList')};
      /* Full width, so the check marks stand in one line below each other. */
      display:flex !important;align-items:center;justify-content:space-between;gap:0.375rem;
      width:100%;max-width:12rem;min-height:1.625rem;margin:0;
      position:relative;z-index:20;flex-shrink:0;
      font-family:${FONT};line-height:1.2;pointer-events:auto;cursor:default;
    }
    ${row} .pb-ra-chip{display:inline-flex;align-items:baseline;gap:0.375rem;min-width:0;--ra-ink:#5B6B7F;--ra-dot:#A3AFBD;}
    ${row}.is-narrow .pb-ra-chip{flex:1 1 0;overflow:hidden;flex-direction:column;align-items:flex-start;gap:0.0625rem;}
    ${row} .pb-ra-num{
      font-size:0.875rem;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;
      color:#1F2A37 !important;
    }
    ${row} .pb-ra-word{
      display:inline-flex;align-items:center;gap:0.25rem;min-width:0;
      font-size:0.75rem;font-weight:400;white-space:nowrap;color:var(--ra-ink) !important;
    }
    ${row}.is-narrow .pb-ra-chip > *{max-width:100%;}
    ${row}.is-narrow .pb-ra-word{display:block;overflow:hidden;text-overflow:ellipsis;}
    ${row}.is-narrow .pb-ra-word::before{display:inline-block;margin-inline-end:0.25rem;vertical-align:0.0625rem;}
    ${row} .pb-ra-word:empty{display:none;}
    ${row} .pb-ra-word::before{
      content:"";flex:none;width:0.4375rem;height:0.4375rem;border-radius:999px;background:var(--ra-dot);
    }
    ${row} [data-tone="busy"] .pb-ra-num{color:#6A7686 !important;}
    ${row} [data-tone="busy"] .pb-ra-word::before{display:none;}
    ${row} [data-tone="done"]{--ra-ink:#25694A;--ra-dot:#3E9B6E;}
    ${row} [data-tone="done"] .pb-ra-word::before{display:none;}
    ${row} [data-tone="auto"]{--ra-ink:#3B6FA0;}
    ${row} [data-tone="auto"] .pb-ra-word::before{display:none;}
    ${row} [data-tone="error"]{--ra-ink:#9C3030;--ra-dot:#D45656;}
    ${row} .pb-ra-spin{margin:0 0.3125rem;color:#3B6FA0;}
    ${row} .pb-ra-ok{display:inline-flex;padding:0 0.3125rem;color:#3E9B6E;}
    ${row} .pb-ra-ok svg{width:0.9375rem;height:0.9375rem;stroke-width:2.75;}
    ${row} .pb-ra-go{
      appearance:none;cursor:pointer;margin:0;padding:0;flex:none;
      display:inline-flex;align-items:center;justify-content:center;
      width:1.625rem;height:1.625rem;border-radius:0.5rem;
      color:#2F6191 !important;background:#EAF1F8 !important;border:1px solid #CFDFEE !important;
      transition:background-color .12s,border-color .12s,color .12s;
    }
    /* A little larger than it looks, so a quick click does not miss. */
    ${row} .pb-ra-go::after{content:"";position:absolute;top:-0.25rem;bottom:-0.25rem;right:-0.25rem;width:2.25rem;}
    ${row} .pb-ra-go svg{width:0.875rem;height:0.875rem;stroke-width:2.75;}
    ${row} .pb-ra-go:hover{color:#fff !important;background:#3B6FA0 !important;border-color:#3B6FA0 !important;}
    ${row} .pb-ra-go:active{background:#2F5C87 !important;border-color:#2F5C87 !important;}
    ${row} .pb-ra-go:focus-visible{outline:2px solid #3B6FA0;outline-offset:1px;}
    ${row} .pb-ra-row-note{
      display:inline-block;max-width:9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
      font-size:0.75rem;color:#6A7686 !important;
    }
    ${row} .pb-ra-row-note.is-error{color:#9C3030 !important;}
    #${RA_ASSIGN_ALL_ID}{margin-inline-end:0.25rem;}
    #${RA_ASSIGN_WHICH_ID}{display:inline-flex;align-items:center;flex:none;width:15rem;margin-inline-end:0;}
    #${RA_ASSIGN_WHICH_ID} > select{
      width:100%;height:1.625rem;padding:0 0.5rem;border-radius:0.25rem;
      font-family:${FONT};font-size:0.875rem;
      color:var(--sapField_TextColor,#131E29);background:var(--sapField_Background,#fff);
      border:1px solid var(--sapField_BorderColor,#556B81);
    }

    /* ---------- Open reservation: one calm card under the Room field ---------- */
    ${host}{
      zoom:${emmaZoom('roomReservation')};
      position:static;display:flex;flex-direction:column;gap:0.5rem;
      flex:1 0 100%;width:100%;max-width:26rem;margin:0.5rem 0 0;padding:0.75rem;
      font-family:${FONT};font-size:0.8125rem;line-height:1.3;color:#1F2A37;
      background:#F7F9FB;border:1px solid #E1E7EE;border-radius:0.75rem;pointer-events:auto;
    }
    ${host} .pb-ra-head{display:flex;flex-wrap:wrap;align-items:center;gap:0.125rem 0.5rem;}
    ${host} .pb-ra-title{flex:1 0 100%;font-size:0.75rem;color:#6A7686 !important;}
    ${host} .pb-ra-room{
      font-size:1.375rem;font-weight:600;line-height:1.2;font-variant-numeric:tabular-nums;color:#1F2A37 !important;
    }
    ${host} .pb-ra-floor{color:#5B6B7F !important;}
    ${host} .pb-ra-pill{
      display:inline-flex;align-items:center;gap:0.375rem;margin-inline-start:auto;
      padding:0.1875rem 0.625rem;border-radius:999px;white-space:nowrap;
      font-size:0.8125rem;color:var(--ra-ink) !important;background:var(--ra-fill);
    }
    ${host} .pb-ra-pill::before{content:"";width:0.5rem;height:0.5rem;border-radius:999px;background:var(--ra-dot);}
    ${host} p{margin:0;}
    ${host} .pb-ra-why{color:#5B6B7F !important;}
    ${host} .pb-ra-actions{display:flex;flex-wrap:wrap;gap:0.375rem;}
    ${host} button{
      appearance:none;cursor:pointer;margin:0;
      display:inline-flex;align-items:center;justify-content:center;gap:0.3125rem;
      height:2rem;padding:0 0.75rem;border-radius:0.5rem;
      font-family:${FONT};font-size:0.8125rem;line-height:1;white-space:nowrap;
      transition:background-color .12s,border-color .12s;
    }
    ${host} button svg{width:0.8125rem;height:0.8125rem;}
    ${host} .pb-ra-primary{
      padding:0 1rem;font-weight:600;
      color:#fff !important;background:#3B6FA0 !important;border:1px solid #3B6FA0 !important;
    }
    ${host} .pb-ra-primary:hover{background:#335F8A !important;border-color:#335F8A !important;}
    ${host} .pb-ra-quiet{color:#2F6191 !important;background:#fff !important;border:1px solid #D3DEE9 !important;}
    ${host} .pb-ra-quiet:hover{background:#EDF3F8 !important;}
    ${host} button:disabled{cursor:default;opacity:.6;}
    ${host} button:focus-visible{outline:2px solid #3B6FA0;outline-offset:2px;}
    ${host} .pb-ra-message{color:#25694A !important;}
    ${host} .pb-ra-message.is-warn{color:#8A5A12 !important;}
    ${tones}
  `;
}
