/**
 * Runs in the page world, next to EMMA's folio app (ey.fiori.tms.reservations.folio).
 *
 * Reads which reservation is open there and books charges the way EMMA's own "Add charges"
 * dialog does: AddCharge on EMMA's own OData model, then a refresh of that model. So the
 * employee's session and EMMA's lock on the open reservation apply, and nothing runs on our server.
 */
import type { AddChargesResult, ChargeLine, FolioReservation } from '../lib/emma-charges';

type BatchError = { statusCode?: string | number; responseText?: string };
type BatchResponse = { headers?: Record<string, string> };

type ODataModel = {
  getProperty: (path: string) => unknown;
  refresh: (force: boolean) => void;
  callFunction: (
    path: string,
    params: {
      method: 'POST';
      urlParameters: Record<string, string>;
      groupId: string;
      changeSetId: string;
      refreshAfterChange: boolean;
      success: (data: unknown, response?: BatchResponse) => void;
      error: (error: BatchError) => void;
    },
  ) => unknown;
};

type Ui5Context = { getPath?: () => string; getModel?: () => ODataModel };

type Ui5Control = {
  getDomRef?: () => Element | null;
  /** Only set on the control that is bound itself (bindElement), not on what inherits from it. */
  getObjectBinding?: (model?: string) => { getBoundContext?: () => Ui5Context | null } | null | undefined;
};

type Ui5Component = {
  getManifestEntry?: (key: string) => unknown;
  getMetadata?: () => { getComponentName?: () => string };
  getRootControl?: () => Ui5Control | null;
};

type Registry = { all?: () => Record<string, Ui5Component> };

type OpenFolio = { model: ODataModel; path: string; hotelId: string; reservationId: string };

const FOLIO_APP = /\.tms\.reservations\.folio$/;
const RESERVATION_PATH = /^\/Reservations\(HotelId='([^']+)',ReservationId='(\d+)'\)$/;
const CHARGE_GROUP = 'prizeCharges';
const FOLIO = '1';
const ANSWER_TIMEOUT_MS = 60_000;

function ui5() {
  return (
    window as unknown as {
      sap?: {
        ui?: {
          require?: (name: string) => unknown;
          getCore?: () => { byId?: (id: string) => Ui5Control | undefined };
        };
      };
    }
  ).sap?.ui;
}

function controlOf(el: Element): Ui5Control | undefined {
  const id = el.getAttribute('data-sap-ui');
  if (!id) return undefined;
  const element = ui5()?.require?.('sap/ui/core/Element') as
    | { getElementById?: (id: string) => Ui5Control | undefined }
    | undefined;
  return element?.getElementById?.(id) ?? ui5()?.getCore?.()?.byId?.(id);
}

function isShown(el: Element): boolean {
  return el.getClientRects().length > 0;
}

function folioComponents(): Ui5Component[] {
  const require = ui5()?.require;
  if (!require) return [];
  const registry =
    (require('sap/ui/core/ComponentRegistry') as Registry | undefined) ??
    (require('sap/ui/core/Component') as { registry?: Registry } | undefined)?.registry;
  return Object.values(registry?.all?.() ?? {}).filter((component) =>
    [component.getManifestEntry?.('/sap.app/id'), component.getMetadata?.().getComponentName?.()].some(
      (name) => typeof name === 'string' && FOLIO_APP.test(name),
    ),
  );
}

/**
 * The reservation the visible folio page is bound to. Rows of a list also carry a reservation,
 * but only the page itself has its own binding, so a list never counts as an open reservation.
 */
function openFolio(): OpenFolio | null {
  for (const component of folioComponents()) {
    const root = component.getRootControl?.()?.getDomRef?.();
    if (!root || !isShown(root)) continue;
    const models = component.getManifestEntry?.('/sap.ui5/models');
    const names = [undefined, ...Object.keys((models as object | undefined) ?? {}).filter(Boolean)];
    for (const el of [root, ...root.querySelectorAll('[data-sap-ui]')]) {
      const control = controlOf(el);
      if (!control?.getObjectBinding) continue;
      for (const name of names) {
        const context = control.getObjectBinding(name)?.getBoundContext?.();
        const path = context?.getPath?.() ?? '';
        const key = RESERVATION_PATH.exec(path);
        const model = context?.getModel?.();
        if (!key || !model?.callFunction || !isShown(el)) continue;
        return { model, path, hotelId: key[1], reservationId: key[2] };
      }
    }
  }
  return null;
}

/** Formats as YYYY-MM-DD. */
const HOTEL_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Zurich',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * EMMA sends its dates as UTC midnight, here as Date or "/Date(ms)/". But the model hands out its own Date
 * objects, and one that was set to midnight on this computer is still the evening before in UTC: the arrival
 * was then a day too early and one night got two breakfasts. In the hotel's time zone both are the same day.
 */
function isoDay(value: unknown): string | null {
  const ms = value instanceof Date ? value.getTime() : Number(/^\/Date\((-?\d+)/.exec(String(value))?.[1] ?? NaN);
  return Number.isFinite(ms) ? HOTEL_DAY.format(ms) : null;
}

/** " 2" → 2 */
function count(value: unknown): number {
  const n = parseInt(String(value ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function bookedCharges(folio: OpenFolio, concepts: string[]): FolioReservation['booked'] {
  const keys = folio.model.getProperty(`${folio.path}/FolioDetails`);
  if (!Array.isArray(keys)) return [];
  const booked: FolioReservation['booked'] = [];
  for (const key of keys) {
    const row = (typeof key === 'string' ? folio.model.getProperty(`/${key}`) : key) as Record<string, unknown> | null;
    if (!row || !concepts.includes(String(row.Concept)) || row.CancelBy) continue;
    // A reversal has the same quantity but a negative amount.
    const sign = Number(row.Amount) < 0 ? -1 : 1;
    booked.push({
      concept: String(row.Concept),
      date: isoDay(row.ProductionDate),
      quantity: sign * Math.abs(Number(row.Quantity) || 0),
    });
  }
  return booked;
}

function readReservation(concepts: string[]): FolioReservation | null {
  const folio = openFolio();
  const row = folio?.model.getProperty(folio.path) as Record<string, unknown> | null | undefined;
  const arrival = isoDay(row?.ArrivalDate);
  const departure = isoDay(row?.DepartureDate);
  if (!folio || !row || !arrival || !departure) return null;
  return {
    hotelId: folio.hotelId,
    reservationId: folio.reservationId,
    arrival,
    departure,
    adults: count(row.NumPax1),
    children: count(row.NumPax2) + count(row.NumPax3) + count(row.NumPax4),
    booked: bookedCharges(folio, concepts),
  };
}

function sapMessage(text: string | undefined): string | null {
  try {
    const value = (JSON.parse(text ?? '') as { error?: { message?: { value?: unknown } } }).error?.message?.value;
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

/** SAP can answer 200 and still refuse; the refusal is then in the sap-message header. */
function refusedInHeader(response: BatchResponse | undefined): string | null {
  try {
    const header = JSON.parse(response?.headers?.['sap-message'] ?? '') as { severity?: string; message?: string };
    return header.severity === 'error' ? header.message || 'EMMA' : null;
  } catch {
    return null;
  }
}

type Answer = { error: AddChargesResult['error']; message: string | null; amount: number };

function addCharge(folio: OpenFolio, line: ChargeLine): Promise<Answer> {
  return new Promise((resolve) => {
    folio.model.callFunction('/AddCharge', {
      method: 'POST',
      urlParameters: {
        HotelId: folio.hotelId,
        ReservationId: folio.reservationId,
        NumFolio: FOLIO,
        Price: String(line.price),
        Quantity: String(line.quantity),
        ServiceDate: line.date.replace(/-/g, ''),
        ConceptId: line.concept,
        Remarks: '',
        Currency: 'CHF',
        TaxIncluded: 'X',
        TillId: '',
        Employee: '',
      },
      // Same group and change set for all lines: one request, and EMMA books all of them or none.
      groupId: CHARGE_GROUP,
      changeSetId: CHARGE_GROUP,
      refreshAfterChange: false,
      success: (data, response) => {
        const refused = refusedInHeader(response);
        if (refused) resolve({ error: 'rejected', message: refused, amount: NaN });
        else resolve({ error: null, message: null, amount: Number((data as { Amount?: unknown } | null)?.Amount ?? NaN) });
      },
      error: (error) => {
        const message = sapMessage(error?.responseText);
        const status = Number(error?.statusCode);
        const rejected = message !== null || (status >= 400 && status < 500);
        resolve({ error: rejected ? 'rejected' : 'unknown', message, amount: NaN });
      },
    });
  });
}

async function addCharges(reservationId: string, lines: ChargeLine[]): Promise<AddChargesResult> {
  const folio = openFolio();
  if (!folio || folio.reservationId !== reservationId) return { error: 'reservation', message: null, amount: null };

  const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ANSWER_TIMEOUT_MS));
  const answers = await Promise.race([Promise.all(lines.map((line) => addCharge(folio, line))), timeout]);

  const failed = answers?.find((a) => a.error);
  // All or nothing, so a rejection counts for every line. Anything mixed is not certain.
  const rejected = failed?.error === 'rejected' && answers!.every((a) => a.error === 'rejected');
  if (rejected) return { error: 'rejected', message: failed.message, amount: null };

  // What EMMA does after its own dialog: the folio is read again and shows the new charges.
  folio.model.refresh(true);
  if (!answers || failed) return { error: 'unknown', message: failed?.message ?? null, amount: null };
  const amount = answers.reduce((sum, a) => sum + a.amount, 0);
  return { error: null, message: null, amount: Number.isFinite(amount) ? amount : null };
}

/**
 * Two installed copies of the extension must not book everything twice:
 * only the first script on the page answers.
 */
const page = window as unknown as { __prizeFolioCharges?: true };
if (!page.__prizeFolioCharges) {
  page.__prizeFolioCharges = true;

  document.addEventListener('prize-folio-read', (event) => {
    const { requestId, concepts } = (event as CustomEvent<{ requestId: string; concepts: string[] }>).detail;
    let reservation: FolioReservation | null = null;
    try {
      reservation = readReservation(concepts);
    } catch {
      reservation = null;
    }
    document.dispatchEvent(new CustomEvent('prize-folio-read-done', { detail: { requestId, reservation } }));
  });

  document.addEventListener('prize-folio-add', (event) => {
    const { requestId, reservationId, lines } = (
      event as CustomEvent<{ requestId: string; reservationId: string; lines: ChargeLine[] }>
    ).detail;
    void addCharges(reservationId, lines)
      .catch((): AddChargesResult => ({ error: 'unknown', message: null, amount: null }))
      .then((result) => {
        document.dispatchEvent(new CustomEvent('prize-folio-add-done', { detail: { requestId, result } }));
      });
  });
}
