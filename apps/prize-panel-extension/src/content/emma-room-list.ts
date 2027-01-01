/**
 * EMMA's check-in list: a room chip in the empty Room cells, a mark on rooms our server
 * gave by itself, and the "assign" button with the field that says which rooms.
 * EMMA reuses its table rows while scrolling, so nothing is remembered in the DOM: every pass
 * reads which reservation a row shows and draws what the desk knows about it.
 */
import { floorFromRoomNumber } from '@housekeeping/shared';
import { isDateToday, parseEmmaDate } from '../lib/emma-dates';
import { emmaScale, emmaShows } from '../lib/emma-display';
import {
  RA_ASSIGN_ALL_ID as ASSIGN_ALL_ID,
  RA_ASSIGN_WHICH_ID as ASSIGN_WHICH_ID,
  RA_ATTR,
  roomChipHtml,
  roomNoteHtml,
  roomStatusOf,
  suggestionReasons,
} from '../lib/ra-emma-ui';
import { interpolate, type ExtensionMessages } from '../i18n';
import { ASSIGN_WHICH, reservationKey, type AssignAllProgress, type AssignWhich, type RoomDesk } from './emma-room-desk';

const ROW = `[${RA_ATTR}="row"]`;
/** Below this (at 100 %) the status goes under the room number instead of next to it. */
const NARROW_PX = 138;
const RESULT_MS = 6_000;
/** EMMA has not drawn the field after this time: a plain one of the browser takes its place. */
const PLAIN_MS = 4_000;
const ASK_AGAIN_MS = 500;

/** What the field "which rooms" shows. */
type Field = {
  options: Array<{ key: AssignWhich; text: string }>;
  selected: AssignWhich;
  enabled: boolean;
  label: string;
};

export type RoomList = {
  /** Draws the visible rows and the button. */
  paint: () => void;
  clear: () => void;
  stop: () => void;
};

export function startRoomList(desk: RoomDesk, texts: () => ExtensionMessages['emmaRoom']): RoomList {
  let allText: { text: string; busy: boolean } | null = null;
  let allTimer: number | null = null;
  let pressed: string | null = null;
  /** Stays as chosen until the page is loaded again. */
  let which: AssignWhich = 'all';
  let askedSince: number | null = null;
  let plain = false;
  let askTimer: number | null = null;

  /* ---------- Table ---------- */

  function findTable(): HTMLTableElement | null {
    return document.querySelector<HTMLTableElement>('table[id*="checkInList.table-table"]');
  }

  function columns(table: HTMLTableElement): { room: number; arrival: number } {
    // Defaults from EMMA's CheckInList layout (Reservation, Room, …, Arrival)
    const found = { room: 1, arrival: 7 };
    const header = table.closest('.sapUiTableCnt')?.querySelector('table.sapUiTableCHT, table[id*="-header"]');
    const cells = header?.querySelectorAll('td[role="columnheader"], .sapUiTableHeaderDataCell') ?? [];
    [...cells].forEach((cell, i) => {
      const text = (cell.textContent || '').replace(/:/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (text === 'room' || text === 'zimmer') found.room = i;
      if (text === 'arrival' || text === 'anreise') found.arrival = i;
    });
    return found;
  }

  function cellAt(row: HTMLElement, index: number): HTMLElement | null {
    // The column id at the end, so that -col10 is not taken for -col1.
    const byId = [...row.querySelectorAll<HTMLElement>('[id*="-col"]')].find((el) => el.id.endsWith(`-col${index}`));
    return byId ?? row.querySelectorAll<HTMLElement>('td.sapUiTableDataCell')[index] ?? null;
  }

  function* cellTexts(cell: HTMLElement): Generator<{ el: HTMLElement; text: string }> {
    for (const el of cell.querySelectorAll<HTMLElement>('.sapMText, a.sapMLnk')) {
      if (!el.closest(`[${RA_ATTR}]`)) yield { el, text: (el.textContent || '').trim() };
    }
  }

  function bookingOf(row: HTMLElement): string | null {
    const cell = cellAt(row, 0);
    if (!cell) return null;
    for (const { text } of cellTexts(cell)) if (/^\d{6,}$/.test(text)) return text;
    return null;
  }

  /** Only pure room numbers (0028, 410), never digits out of codes like BSTD----1K. */
  function roomIn(cell: HTMLElement): { el: HTMLElement; room: string } | null {
    for (const { el, text } of cellTexts(cell)) {
      const room = /^\d{1,4}$/.test(text) ? String(parseInt(text, 10)) : null;
      if (room && floorFromRoomNumber(room) != null) return { el, room };
    }
    return null;
  }

  function arrivesToday(row: HTMLElement, column: number): boolean {
    const cell = cellAt(row, column);
    const dates = cell ? [...cellTexts(cell)].map(({ text }) => parseEmmaDate(text)).filter(Boolean) : [];
    return !dates.length || isDateToday(dates[0]);
  }

  /* ---------- Rows ---------- */

  type Drawing = { key: string; html: string; title: string };

  function drawingFor(booking: string): Drawing | null {
    const m = texts();
    const state = desk.row(booking);
    const suggestion = desk.item(booking)?.suggestion ?? null;
    if (state) {
      const html = roomChipHtml({ room: state.room, state, status: null }, m);
      return { key: `${state.kind}|${html}`, html, title: state.kind === 'error' ? state.message : '' };
    }
    if (desk.error()) return { key: `!${desk.error()}`, html: roomNoteHtml(desk.error()!, true), title: desk.error()! };
    if (!desk.item(booking)) return null;
    if (!suggestion) return { key: '-', html: roomNoteHtml(m.noSuggestion, false), title: m.noSuggestion };
    const status = roomStatusOf(suggestion);
    const html = roomChipHtml({ room: suggestion.roomNumber, state: null, status }, m);
    const title = [status ? m.status[status] : '', ...suggestionReasons(suggestion.reasons, m)]
      .filter(Boolean)
      .join(' · ');
    return { key: `${title}|${html}`, html, title };
  }

  function autoDrawing(room: string, busy: boolean): Drawing {
    const m = texts();
    const html = roomChipHtml({ room, status: null, state: { kind: 'auto', busy } }, m);
    return { key: html, html, title: m.autoHint };
  }

  function place(cell: HTMLElement, host: HTMLElement, after?: HTMLElement) {
    const text = after ?? [...cellTexts(cell)][0]?.el;
    if (text) {
      if (text.nextElementSibling !== host) text.insertAdjacentElement('afterend', host);
      return;
    }
    const inner = cell.querySelector<HTMLElement>('.sapUiTableCellInner') || cell;
    if (host.parentElement !== inner) inner.appendChild(host);
  }

  function paintRows() {
    const table = findTable();
    if (!table) {
      document.querySelectorAll(ROW).forEach((el) => el.remove());
      return;
    }
    const cols = columns(table);
    const drawn = new Set<Element>();
    const unknown: string[] = [];
    let narrow: boolean | null = null;
    for (const row of table.querySelectorAll<HTMLElement>('tbody tr.sapUiTableContentRow, tbody tr.sapUiTableTr')) {
      const cell = cellAt(row, cols.room);
      const booking = bookingOf(row);
      if (!cell || !booking) continue;
      const shown = roomIn(cell);
      const auto = shown && desk.autoRoom(booking, shown.room);
      if (shown) {
        desk.shownInEmma(booking);
        if (!auto) continue;
      } else if (desk.loaded() && arrivesToday(row, cols.arrival)) {
        if (!desk.row(booking) ? !desk.item(booking) : desk.doubtful(booking)) unknown.push(booking);
      }
      const drawing = shown && auto ? autoDrawing(shown.room, auto.busy) : drawingFor(booking);
      if (!drawing) continue;
      narrow ??= cell.clientWidth > 0 && cell.clientWidth < NARROW_PX * emmaScale('roomList');

      let host = cell.querySelector<HTMLElement>(ROW);
      if (!host) {
        host = document.createElement('div');
        host.setAttribute(RA_ATTR, 'row');
      }
      place(cell, host, shown?.el);
      host.dataset.booking = booking;
      host.dataset.auto = String(Boolean(auto));
      host.classList.toggle('is-narrow', narrow);
      if (host.dataset.key !== drawing.key) {
        host.dataset.key = drawing.key;
        host.innerHTML = drawing.html;
        host.title = drawing.title;
      }
      drawn.add(host);
    }
    document.querySelectorAll(ROW).forEach((el) => {
      if (!drawn.has(el)) el.remove();
    });
    alignRows(table);
    if (unknown.length) void desk.check(unknown);
  }

  /**
   * EMMA keeps the check boxes (and fixed columns) in a table of their own and measures the rows
   * only when it draws them. An enlarged chip makes a row taller after that.
   */
  function alignRows(table: HTMLTableElement) {
    const beside = [...(table.closest('.sapUiTable')?.querySelectorAll<HTMLElement>('[data-sap-ui-rowindex]') ?? [])].filter(
      (part) => !table.contains(part),
    );
    const uneven = beside.flatMap((part) => {
      const row = table.querySelector(`tbody tr[data-sap-ui-rowindex="${part.dataset.sapUiRowindex}"]`);
      const height = row?.getBoundingClientRect().height ?? 0;
      return height && Math.abs(height - part.getBoundingClientRect().height) > 0.5 ? [{ part, height }] : [];
    });
    for (const { part, height } of uneven) part.style.height = `${height}px`;
  }

  /* ---------- Button ---------- */

  function findExpressCheckIn(): HTMLElement | null {
    const toolbar = document.querySelector<HTMLElement>('[id*="CheckInList"][id*="stickyToolbar"]');
    if (!toolbar) return null;
    for (const btn of toolbar.querySelectorAll<HTMLElement>('button')) {
      if (btn.id === ASSIGN_ALL_ID) continue;
      if (/express\s*check/i.test(`${btn.getAttribute('aria-label') || ''} ${btn.title || ''}`)) return btn;
    }
    return null;
  }

  function removeButton() {
    document.getElementById(ASSIGN_ALL_ID)?.remove();
    document.getElementById(ASSIGN_WHICH_ID)?.remove();
  }

  function choose(key: unknown) {
    const next = ASSIGN_WHICH.find((item) => item === key);
    if (!next || next === which) return;
    which = next;
    paint();
  }

  /** The field itself is drawn by EMMA's own UI5, see emma-room-which-page.ts. */
  function paintWhich(btn: HTMLElement, busy: boolean) {
    let host = document.getElementById(ASSIGN_WHICH_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = ASSIGN_WHICH_ID;
      host.className = 'sapMBarChild';
    }
    if (host.nextElementSibling !== btn) btn.insertAdjacentElement('beforebegin', host);

    const m = texts();
    // The button counts while it is at work.
    const count = desk.loaded() && !busy ? desk.counts() : null;
    const field: Field = {
      options: ASSIGN_WHICH.map((key) => ({ key, text: m.which[key] + (count ? ` (${count[key]})` : '') })),
      selected: which,
      enabled: !busy,
      label: m.assignWhich,
    };
    const state = JSON.stringify(field);
    const empty = !host.firstElementChild;
    if (!empty && host.dataset.state === state) return;
    host.dataset.state = state;

    askedSince = empty ? (askedSince ?? Date.now()) : null;
    if (askedSince !== null && Date.now() - askedSince > PLAIN_MS) plain = true;
    if (plain) {
      paintPlain(host, field);
      return;
    }
    document.dispatchEvent(new CustomEvent('prize-ra-which', { detail: field }));
    if (empty && !askTimer) {
      askTimer = window.setTimeout(() => {
        askTimer = null;
        paint();
      }, ASK_AGAIN_MS);
    }
  }

  function paintPlain(host: HTMLElement, field: Field) {
    let select = host.querySelector<HTMLSelectElement>(':scope > select');
    if (!select) {
      const made = (select = document.createElement('select'));
      select.append(...field.options.map(({ key }) => new Option('', key)));
      select.addEventListener('change', () => choose(made.value));
      host.replaceChildren(select);
    }
    for (const [i, { text }] of field.options.entries()) select.options[i].text = text;
    select.value = field.selected;
    select.disabled = !field.enabled;
    select.title = field.label;
    select.setAttribute('aria-label', field.label);
  }

  const onWhich = (event: Event) => choose((event as CustomEvent<{ key?: unknown } | null>).detail?.key);
  document.addEventListener('prize-ra-which-change', onWhich);

  function paintButton() {
    const express = findExpressCheckIn();
    if (!express) {
      removeButton();
      return;
    }
    const m = texts();
    let btn = document.getElementById(ASSIGN_ALL_ID) as HTMLButtonElement | null;
    if (!btn || btn.nextElementSibling !== express) {
      btn?.remove();
      btn = document.createElement('button');
      btn.id = ASSIGN_ALL_ID;
      btn.type = 'button';
      btn.className = 'sapMBtnBase sapMBtn sapMBarChild';
      btn.innerHTML =
        `<span class="sapMBtnInner sapMBtnHoverable sapMFocusable sapMBtnText sapMBtnEmphasized">` +
        `<span class="sapMBtnContent"><bdi></bdi></span></span>`;
      express.insertAdjacentElement('beforebegin', btn);
    }
    const busy = allText?.busy === true;
    const label = btn.querySelector('bdi')!;
    const text = allText?.text ?? m.assign;
    if (label.textContent !== text) label.textContent = text;
    if (btn.disabled !== busy) btn.disabled = busy;
    btn.classList.toggle('sapMBtnDisabled', busy);
    paintWhich(btn, busy);
  }

  function showOnButton(text: string | null, busy: boolean) {
    if (allTimer) window.clearTimeout(allTimer);
    allTimer = null;
    allText = text === null ? null : { text, busy };
    if (text !== null && !busy) allTimer = window.setTimeout(() => showOnButton(null, false), RESULT_MS);
    paint();
  }

  async function assignAll() {
    if (desk.busy()) return;
    const m = texts();
    const progress = ({ phase, done, total }: AssignAllProgress) =>
      showOnButton(phase === 'checking' ? m.assignAllChecking : interpolate(m.assignAllBusy, { done, total }), true);
    try {
      const { done, failed, total } = await desk.assignAll(progress, which);
      if (!total) showOnButton(which === 'all' ? m.assignAllNothing : m.assignWhichNothing, false);
      else if (failed) showOnButton(interpolate(m.assignAllPartial, { done, failed }), false);
      else showOnButton(interpolate(m.assignAllDone, { count: done }), false);
    } catch {
      showOnButton(m.assignAllFailed, false);
    }
  }

  /* ---------- Clicks ---------- */

  /**
   * Heard at the window instead of on the button: EMMA may redraw the row between pressing and
   * letting go, and then the browser sends no click at all. EMMA itself must not see these events,
   * it would select or open the row.
   */
  type Target = { action: string; run: () => void };

  function targetOf(event: Event): Target | 'ours' | null {
    const el = event.target instanceof Element ? event.target : null;
    if (!el) return null;
    if (el.closest(`#${ASSIGN_ALL_ID}`)) return { action: 'all', run: () => void assignAll() };
    const host = el.closest<HTMLElement>(ROW);
    if (!host) return null;
    const button = el.closest<HTMLElement>('.pb-ra-go');
    const booking = host.dataset.booking;
    if (!button || !booking) return 'ours';
    const auto = host.dataset.auto === 'true';
    return {
      action: `${auto ? 'keep' : 'row'}:${reservationKey(booking)}`,
      run: () => {
        if (auto) void desk.keep(booking);
        else if (desk.row(booking)?.kind === 'error') void desk.retry(booking);
        else if (!desk.row(booking)) void desk.assign(booking);
      },
    };
  }

  function onPointer(event: Event) {
    const target = targetOf(event);
    if (event.type === 'pointerdown') {
      pressed = target && target !== 'ours' && (event as PointerEvent).button === 0 ? target.action : null;
    } else if (event.type === 'pointerup') {
      const wanted = pressed;
      pressed = null;
      if (target && target !== 'ours' && target.action === wanted) target.run();
    } else if (event.type === 'click' && target) {
      event.preventDefault();
      // detail 0 = keyboard or screen reader; with the mouse pointerup has already done it.
      if (target !== 'ours' && (event as MouseEvent).detail === 0) target.run();
    }
    if (target) event.stopPropagation();
  }

  const EVENTS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick'];
  for (const name of EVENTS) {
    window.addEventListener(name, onPointer, { capture: true, passive: name.startsWith('touch') });
  }

  function paint() {
    if (!emmaShows('roomList')) {
      clear();
      return;
    }
    paintRows();
    paintButton();
  }

  /** Switched off in the panel: no chips and no button for rooms nobody can see. */
  function clear() {
    document.querySelectorAll(ROW).forEach((el) => el.remove());
    // A running "assign all" keeps its button, so the result still shows up.
    if (!allText) removeButton();
  }

  return {
    paint,
    clear,
    stop() {
      for (const name of EVENTS) window.removeEventListener(name, onPointer, { capture: true });
      document.removeEventListener('prize-ra-which-change', onWhich);
      if (allTimer) window.clearTimeout(allTimer);
      if (askTimer) window.clearTimeout(askTimer);
      document.querySelectorAll(ROW).forEach((el) => el.remove());
      removeButton();
    },
  };
}
