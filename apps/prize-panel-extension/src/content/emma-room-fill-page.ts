/**
 * Runs in the page world so it can reach the open UI5 reservation.
 * A second OData RoomAssignment fails there: EMMA already holds the lock.
 */

type RoomControl = {
  setValue?: (value: string) => void;
  fireChange?: (params: { value: string; newValue: string }) => void;
  fireLiveChange?: (params: { value: string; newValue: string }) => void;
  getBindingContext?: () => {
    getPath?: () => string;
    getModel?: () => { setProperty?: (path: string, value: string) => void };
    getObject?: () => Record<string, unknown> | null | undefined;
  } | null;
};

type FillRequest = { room: string; requestId: string };
type FillResult = { requestId: string; error: string | null };

function ui5Core(): { byId: (id: string) => RoomControl | undefined } | null {
  const sapUi = (
    window as unknown as {
      sap?: { ui?: { getCore?: () => { byId: (id: string) => RoomControl | undefined } } };
    }
  ).sap?.ui;
  return sapUi?.getCore?.() ?? null;
}

function roomInput(): HTMLInputElement | null {
  const selectors = [
    '[id*="CheckInDetail"][id*="roomid.valuehelp-inner"]',
    '[id*="ReservationDetail"][id*="roomid.valuehelp-inner"]',
    '[id*="tms.checkin.roomid.valuehelp-inner"]',
    '[id*="tms.roomid.valuehelp-inner"]',
    '[id*="roomid.valuehelp-inner"]',
  ];
  for (const sel of selectors) {
    const input = document.querySelector<HTMLInputElement>(sel);
    if (input) return input;
  }
  return null;
}

function roomControl(input: HTMLInputElement): RoomControl | null {
  const core = ui5Core();
  if (!core) return null;
  const marked = input.closest('[data-sap-ui]')?.getAttribute('data-sap-ui');
  const ids = [marked, input.id.replace(/-inner$/, '')].filter((id): id is string => Boolean(id));
  for (const id of ids) {
    const control = core.byId(id);
    if (control?.setValue) return control;
  }
  return null;
}

function writeRoom(control: RoomControl, value: string) {
  const ctx = control.getBindingContext?.();
  const model = ctx?.getModel?.();
  const path = ctx?.getPath?.();
  const obj = ctx?.getObject?.() ?? null;
  if (model?.setProperty && path && obj) {
    const key = 'RoomId' in obj ? 'RoomId' : 'roomId' in obj ? 'roomId' : null;
    if (key) model.setProperty(`${path}/${key}`, value);
  }
  control.setValue?.(value);
  control.fireLiveChange?.({ value, newValue: value });
  control.fireChange?.({ value, newValue: value });
}

type RowContext = {
  getPath?: () => string;
  getModel?: () => RowModel | null;
  getObject?: () => Record<string, unknown> | null | undefined;
};

type RowModel = {
  getMetadata?: () => { getName?: () => string };
  read?: (path: string, params: Record<string, unknown>) => unknown;
  setProperty?: (path: string, value: string) => void;
};

type RowsBinding = { refresh?: (force?: boolean) => void };

const stripZeros = (value: unknown) => String(value ?? '').trim().replace(/^0+/, '');

/**
 * Lets EMMA's check-in list show rooms that were just assigned. Reading the few rows again keeps
 * the scroll position and the selection; only when that is not possible the whole list reloads.
 */
function refreshCheckInRows(wanted: Array<{ id: string; room: string }>) {
  const core = ui5Core();
  const tableEl = document.querySelector('table[id*="checkInList.table-table"]');
  if (!core || !tableEl) return;
  const table = core.byId(tableEl.id.replace(/-table$/, '')) as unknown as {
    getRows?: () => Array<{ getBindingContext?: (model?: string) => RowContext | null }>;
    getBinding?: (name: string) => RowsBinding | undefined;
    getBindingInfo?: (name: string) => { model?: string } | undefined;
  };
  const modelName = table.getBindingInfo?.('rows')?.model;
  const rooms = new Map(wanted.map((row) => [stripZeros(row.id), row.room]));
  let reload = false;
  const reloadAll = () => {
    if (reload) return;
    reload = true;
    table.getBinding?.('rows')?.refresh?.(true);
  };
  for (const row of table.getRows?.() ?? []) {
    const ctx = row.getBindingContext?.(modelName);
    const obj = ctx?.getObject?.();
    const path = ctx?.getPath?.();
    const model = ctx?.getModel?.();
    const room = obj ? rooms.get(stripZeros(obj.ReservationId)) : undefined;
    if (!room || !obj || !path || !model || !('RoomId' in obj)) continue;
    if (stripZeros(obj.RoomId) === stripZeros(room)) continue;
    if (model.getMetadata?.().getName?.() === 'sap.ui.model.json.JSONModel') {
      model.setProperty?.(`${path}/RoomId`, room);
    } else if (model.read) {
      model.read(path, {
        urlParameters: { $select: 'HotelId,ReservationId,RoomId' },
        error: reloadAll,
      });
    } else {
      reloadAll();
    }
  }
}

document.addEventListener('prize-ra-refresh-rows', (event) => {
  const rows = (event as CustomEvent<{ rows: Array<{ id: string; room: string }> }>).detail?.rows;
  if (!Array.isArray(rows) || !rows.length) return;
  try {
    refreshCheckInRows(rows);
  } catch {
    // The room is assigned either way; our own mark in the row says so.
  }
});

document.addEventListener('prize-ra-fill-room', (event) => {
  const detail = (event as CustomEvent<FillRequest>).detail;
  if (!detail?.requestId) return;
  let error: string | null = null;
  try {
    const input = roomInput();
    const control = input ? roomControl(input) : null;
    if (!input || !control) throw new Error('room field');
    writeRoom(control, detail.room);
    input.focus();
    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(enter);
  } catch (err) {
    error = err instanceof Error ? err.message : 'room field';
  }
  document.dispatchEvent(
    new CustomEvent<FillResult>('prize-ra-fill-room-done', {
      detail: { requestId: detail.requestId, error },
    }),
  );
});
