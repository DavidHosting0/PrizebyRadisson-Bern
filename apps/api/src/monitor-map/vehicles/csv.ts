import type { Readable } from 'node:stream';

/**
 * GTFS files are plain CSV with a header row. Values with commas are quoted ("Bern, Bahnhof");
 * a doubled quote inside quotes is a literal quote. Fields never span lines in GTFS.
 */
export function parseCsvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(',');
  // The Swiss feed quotes every field: split on '","' when no field holds a quote itself.
  if (line.startsWith('"') && line.endsWith('"') && line.length > 1) {
    const parts = line.slice(1, -1).split('","');
    if (parts.every((p) => !p.includes('"'))) return parts;
  }
  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(field);
      field = '';
    } else field += c;
  }
  out.push(field);
  return out;
}

export type CsvColumns = Record<string, number>;

/**
 * Calls `onRow` for every data row with the column positions from the header. Reads the
 * stream chunk by chunk, so files of any size work and the event loop stays responsive.
 */
export async function readCsv(
  stream: Readable,
  onRow: (fields: string[], columns: CsvColumns) => void,
): Promise<number> {
  let columns: CsvColumns | null = null;
  let rest = '';
  let rows = 0;
  const handle = (line: string) => {
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (!line) return;
    if (!columns) {
      columns = {};
      parseCsvLine(line.replace(/^﻿/, '')).forEach((name, i) => (columns![name.trim()] = i));
      return;
    }
    rows++;
    onRow(parseCsvLine(line), columns);
  };
  stream.setEncoding('utf8');
  for await (const chunk of stream as AsyncIterable<string>) {
    const text = rest + chunk;
    let start = 0;
    let nl = text.indexOf('\n', start);
    while (nl >= 0) {
      handle(text.slice(start, nl));
      start = nl + 1;
      nl = text.indexOf('\n', start);
    }
    rest = text.slice(start);
  }
  if (rest) handle(rest);
  return rows;
}
