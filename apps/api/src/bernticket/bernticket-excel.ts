/**
 * Arrival list (Excel) → rows for Puma, taken over 1:1 from the former
 * bernticket.com gateway (excelImportService.ts). Columns are found by name
 * (case-insensitive); the CSV preview uses Puma's import format:
 * ExternalReference;Name;GuestEmail;NumberOfPax;DateFrom;DateTo;TypeOfTicket
 */
import * as XLSX from 'xlsx';
import type { BernImportRow, BernTicketType } from '@housekeeping/shared';

export type ImportTicketType = BernTicketType | '';

const MAX_IMPORT_DATA_ROWS = 5000;

type ParsedExcelRow = {
  BookingNumber: string;
  OTANumber: string;
  Name: string;
  Email: string;
  NumberOfAdults: number;
  NumberOfTeens: number;
  NumberOfChildren: number;
  NumberOfBabys: number;
  DateFrom: string;
  DateTo: string;
};

/** Possible Excel column names per field. */
const COLUMN_MAPPING: Record<keyof ParsedExcelRow, { possibleNames: string[]; type: 'string' | 'number' }> = {
  BookingNumber: {
    possibleNames: ['Reservation Number', 'Reservation Num.', 'Booking Number', 'External Reference', 'ExternalReference'],
    type: 'string',
  },
  OTANumber: { possibleNames: ['Voucher'], type: 'string' },
  Name: { possibleNames: ['Main Guest', 'Name', 'Guest Name', 'Gastname'], type: 'string' },
  Email: { possibleNames: ['Email', 'E-Mail', 'Guest Email', 'GuestEmail', 'Mail'], type: 'string' },
  NumberOfAdults: { possibleNames: ['AD', 'Adults'], type: 'number' },
  NumberOfTeens: { possibleNames: ['Teens'], type: 'number' },
  NumberOfChildren: { possibleNames: ['CH', 'Children'], type: 'number' },
  NumberOfBabys: { possibleNames: ['Babys', 'Babies', 'Infants'], type: 'number' },
  DateFrom: { possibleNames: ['Arrival', 'Arrival Date', 'DateFrom', 'Date From'], type: 'string' },
  DateTo: { possibleNames: ['Departure', 'Departure Date', 'DateTo', 'Date To'], type: 'string' },
};

const REQUIRED_COLUMN: keyof ParsedExcelRow = 'BookingNumber';

function findColumnIndex(headerRow: unknown[], columnName: string): number {
  const normalized = columnName.trim().toLowerCase();
  for (let i = 0; i < headerRow.length; i++) {
    if (String(headerRow[i] ?? '').trim().toLowerCase() === normalized) return i;
  }
  return -1;
}

function findColumnIndices(headerRow: unknown[]): Record<keyof ParsedExcelRow, number> {
  const indices = {} as Record<keyof ParsedExcelRow, number>;
  for (const [field, config] of Object.entries(COLUMN_MAPPING) as [
    keyof ParsedExcelRow,
    { possibleNames: string[] },
  ][]) {
    let idx = -1;
    for (const name of config.possibleNames) {
      const i = findColumnIndex(headerRow, name);
      if (i !== -1) {
        idx = i;
        break;
      }
    }
    indices[field] = idx;
  }
  return indices;
}

function numberToColumnLetter(num: number): string {
  let result = '';
  let n = num;
  while (n >= 0) {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

/** Excel serial date (days since 1899-12-30) → Date. */
function excelDateToJSDate(excelDate: number): Date {
  const excelEpoch = new Date(1899, 11, 30);
  return new Date(excelEpoch.getTime() + excelDate * 24 * 60 * 60 * 1000);
}

function formatDateISO(date: Date): string {
  if (!date || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** YYYY-MM-DD → DD.MM.YYYY (Puma CSV). */
function isoToEuropeanDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

/** DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY or ISO → YYYY-MM-DD. */
export function normalizeDateString(s: string): string {
  const trimmed = s.trim();
  const dmY = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(trimmed);
  if (dmY) {
    const [, d, m, y] = dmY;
    return `${y}-${m!.padStart(2, '0')}-${d!.padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.substring(0, 10);
  return trimmed;
}

function getCellValue(
  row: unknown[],
  index: number,
  worksheet: XLSX.WorkSheet | undefined,
  rowIndex: number,
  field: keyof ParsedExcelRow,
): string {
  if (index === -1 || row[index] === undefined || row[index] === null) return '';
  const str = String(row[index]).trim();

  if (field === 'DateFrom' || field === 'DateTo') {
    if (worksheet && rowIndex > 0) {
      const cell = worksheet[numberToColumnLetter(index) + (rowIndex + 1)] as
        | { w?: string; v?: unknown }
        | undefined;
      // A real date cell is a serial number; its display text (w) can be a
      // US "12/24/26" that the day-first parsing below would misread.
      if (typeof cell?.v === 'number' && cell.v > 1 && cell.v < 1000000) {
        return formatDateISO(excelDateToJSDate(cell.v));
      }
      if (cell?.w) return normalizeDateString(cell.w);
    }
    const num = parseFloat(str);
    if (!Number.isNaN(num) && num > 1 && num < 1000000) return formatDateISO(excelDateToJSDate(num));
    return normalizeDateString(str);
  }
  return str;
}

function transformRow(
  row: unknown[],
  indices: Record<keyof ParsedExcelRow, number>,
  rowIndex: number,
  worksheet: XLSX.WorkSheet | undefined,
): ParsedExcelRow {
  const out: ParsedExcelRow = {
    BookingNumber: '',
    OTANumber: '',
    Name: '',
    Email: '',
    NumberOfAdults: 0,
    NumberOfTeens: 0,
    NumberOfChildren: 0,
    NumberOfBabys: 0,
    DateFrom: '',
    DateTo: '',
  };
  const rec = out as unknown as Record<keyof ParsedExcelRow, string | number>;
  for (const [field, config] of Object.entries(COLUMN_MAPPING) as [
    keyof ParsedExcelRow,
    { possibleNames: string[]; type: string },
  ][]) {
    const idx = indices[field];
    if (idx === -1) continue;
    if (field === 'DateFrom' || field === 'DateTo') {
      rec[field] = getCellValue(row, idx, worksheet, rowIndex, field);
      continue;
    }
    if (field === 'BookingNumber') {
      // EMMA lists reservation numbers with a leading 0 that Puma does not know.
      let v = getCellValue(row, idx, worksheet, rowIndex, field);
      if (v.startsWith('0')) v = v.substring(1);
      rec[field] = v;
      continue;
    }
    if (config.type === 'number') {
      const n = parseInt(String(row[idx] ?? ''), 10);
      rec[field] = Number.isNaN(n) ? 0 : n;
    } else {
      rec[field] = getCellValue(row, idx, worksheet, rowIndex, field);
    }
  }
  return out;
}

/** Names without commas (Puma's CSV import cannot handle them). */
function sanitizeName(name: string): string {
  return (name || 'Import').replace(/,+\s*|\s*,/g, ' ').replace(/\s+/g, ' ').trim() || 'Import';
}

/** Read an arrival list (xlsx / xls) into Puma rows. Throws with a German message. */
export function parseExcelToBernRows(buffer: Buffer, typeOfTicket: ImportTicketType = ''): BernImportRow[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) throw new Error('Die Excel-Datei enthält keine Tabellen.');
  const worksheet = workbook.Sheets[firstSheetName]!;

  let parseRange: string | undefined;
  const sheetRef = worksheet['!ref'];
  if (sheetRef) {
    const decoded = XLSX.utils.decode_range(sheetRef);
    // Header in row 1 + at most 5000 data rows.
    decoded.e.r = Math.min(decoded.e.r, MAX_IMPORT_DATA_ROWS);
    parseRange = XLSX.utils.encode_range(decoded);
  }

  const jsonData = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: '',
    raw: true,
    ...(parseRange ? { range: parseRange } : {}),
  }) as unknown[][];

  if (jsonData.length === 0) throw new Error('Die Excel-Datei ist leer.');
  const headerRow = jsonData[0];
  if (!Array.isArray(headerRow) || headerRow.length === 0) {
    throw new Error('Die Excel-Datei enthält keine gültige Kopfzeile.');
  }

  const indices = findColumnIndices(headerRow);
  const possible = COLUMN_MAPPING[REQUIRED_COLUMN].possibleNames.join('" oder "');
  if (indices[REQUIRED_COLUMN] === -1) {
    const available = headerRow.filter((h) => h).join(', ');
    throw new Error(`Die erforderliche Spalte "${possible}" wurde nicht gefunden. Verfügbare Spalten: ${available}`);
  }

  const parsed: ParsedExcelRow[] = [];
  for (let i = 1; i < jsonData.length; i++) {
    const row = jsonData[i];
    if (!Array.isArray(row)) continue;
    const bookingVal = row[indices[REQUIRED_COLUMN]];
    if (bookingVal == null || !String(bookingVal).trim()) continue;
    parsed.push(transformRow(row, indices, i, worksheet));
  }

  if (parsed.length === 0) {
    throw new Error(`Keine gültigen Zeilen gefunden. Stellen Sie sicher, dass die Spalte "${possible}" Werte enthält.`);
  }

  return parsed.map((p): BernImportRow => ({
    guestName: sanitizeName(p.Name),
    bookingNumber: p.BookingNumber,
    otaNumber: p.OTANumber,
    guestEmail: p.Email || '',
    validFrom: p.DateFrom || p.DateTo || '',
    validTo: p.DateTo || p.DateFrom || '',
    ticketsAmount: Math.max(
      1,
      (p.NumberOfAdults || 0) + (p.NumberOfTeens || 0) + (p.NumberOfChildren || 0) + (p.NumberOfBabys || 0),
    ),
    numberOfAdults: p.NumberOfAdults || 0,
    numberOfTeens: p.NumberOfTeens || 0,
    numberOfChildren: p.NumberOfChildren || 0,
    numberOfBabys: p.NumberOfBabys || 0,
    typeOfTicket,
  }));
}

const CSV_DELIMITER = ';';
const BERN_CSV_HEADER = ['ExternalReference', 'Name', 'GuestEmail', 'NumberOfPax', 'DateFrom', 'DateTo', 'TypeOfTicket'];

function escapeCsvValue(value: unknown): string {
  const s = String(value ?? '');
  if (s.includes(CSV_DELIMITER) || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** CSV in Puma's import format (semicolon, UTF-8 with BOM, CRLF). */
export function bernRowsToCsvBuffer(rows: BernImportRow[]): Buffer {
  if (!rows.length) throw new Error('Keine Daten zum Exportieren verfügbar.');
  const lines = rows.map((row) =>
    [
      escapeCsvValue(row.bookingNumber),
      escapeCsvValue(row.guestName),
      row.guestEmail?.trim() ? escapeCsvValue(row.guestEmail) : '""',
      escapeCsvValue(row.ticketsAmount),
      escapeCsvValue(isoToEuropeanDate(row.validFrom)),
      escapeCsvValue(isoToEuropeanDate(row.validTo)),
      escapeCsvValue(row.typeOfTicket),
    ].join(CSV_DELIMITER),
  );
  return Buffer.from('﻿' + [BERN_CSV_HEADER.join(CSV_DELIMITER), ...lines].join('\r\n'), 'utf8');
}
