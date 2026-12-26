/**
 * Checks how EMMA's reservation list can be searched, for Puzzel
 * (docs/PUZZEL-RESERVATION-SEARCH.md, section 6). To be run in a browser tab
 * where a person has signed in to EMMA; returns a promise with the result.
 *
 * At most about 45 requests, one after the other, all of them GET on ZEYUI_RSRVS_SRV.
 * No detail page, no draft, no invoice PDF, no function of EMMA is called. The
 * result holds only counts, yes/no, EMMA's status codes and times: no name,
 * number, address, date or amount.
 */
(async () => {
  'use strict';
  if (location.hostname !== 'emma.rhg.radissonhotels.com') throw new Error('Nur in EMMA ausführen, angemeldet.');
  const HOTEL = 'CHBRNPR';
  const SRV = '/sap/opu/odata/sap/ZEYUI_RSRVS_SRV/';
  const FIELDS = 'ReservationId,ArrivalDate,DepartureDate,RoomId,MainGuestName,MainClientName,GroupId,BookingFileId,Status';
  const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
  const enc = (s) => encodeURIComponent(s).replace(/'/g, '%27');

  let requests = 0;
  async function get(path, params = {}, headers = {}) {
    requests++;
    const query = Object.entries({ 'sap-client': '100', ...params }).map(([k, v]) => `${k}=${enc(v)}`).join('&');
    const started = performance.now();
    const res = await fetch(`${SRV}${path}?${query}`, { method: 'GET', headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', ...headers } });
    const isJson = /json/.test(res.headers.get('content-type') ?? '');
    const d = isJson ? (await res.json().catch(() => null))?.d : null;
    if (res.redirected && !isJson) throw new Error('Nicht angemeldet.');
    return { status: res.status, ms: Math.round(performance.now() - started), rows: Array.isArray(d?.results) ? d.results : d ? [d] : [], total: d?.__count ? Number(d.__count) : null };
  }
  const list = (filter, params = {}, headers) => get('Reservations', { $filter: `HotelId eq ${q(HOTEL)} and ${filter}`, $select: FIELDS, $top: '500', $inlinecount: 'allpages', ...params }, headers);

  const day = (v) => new Date(Number(/\d+/.exec(v)?.[0])).toISOString().slice(0, 10);
  const plus = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
  const dt = (iso) => `datetime'${iso}T00:00:00'`;
  const ids = (r) => new Set(r.rows.map((x) => x.ReservationId));
  const same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  const about = (r) => ({ status: r.status, zeilen: r.rows.length, gesamt: r.total, ms: r.ms });
  const codes = (rows, key) => rows.reduce((o, x) => ((o[x[key] || 'leer'] = (o[x[key] || 'leer'] ?? 0) + 1), o), {});
  const out = {};

  // A number EMMA does not have.
  const unknown = await get(`Reservations(HotelId=${q(HOTEL)},ReservationId='0999999999')`);
  out.unbekannteNummer = { status: unknown.status, leer: !unknown.rows.some((x) => /[1-9]/.test(x.ReservationId ?? '')) };

  // A day of last month with a few arrivals: the measure for everything else.
  const today = new Date().toISOString().slice(0, 10);
  let D = '';
  let one = null;
  for (let back = 30; back < 36 && !(one?.rows.length >= 3); back++) one = await list(`ArrivalDate eq ${dt((D = plus(today, -back)))}`);
  out.anreisetag = { ...about(one), alleStimmen: one.rows.every((x) => day(x.ArrivalDate) === D), status: one.status, codes: codes(one.rows, 'Status') };
  if (!one.rows.length) return JSON.stringify({ pruefung: 1, ...out, abbruch: 'Kein Tag mit Anreisen gefunden', requests }, null, 1);

  // Several days: does a range give the same as day by day?
  const three = new Set(ids(one));
  for (const n of [1, 2]) for (const id of ids(await list(`ArrivalDate eq ${dt(plus(D, n))}`))) three.add(id);
  const range = `ArrivalDate ge ${dt(D)} and ArrivalDate le ${dt(plus(D, 2))}`;
  const r1 = await list(range);
  out.zeitraumAnreise = { ...about(r1), wieEinzeln: same(ids(r1), three) };
  const r2 = await list(range, {}, { 'tms-fioriapp': 'Reservations' });
  out.zeitraumAnreiseWieApp = { ...about(r2), wieEinzeln: same(ids(r2), three) };
  const touching = await list(`ArrivalDate le ${dt(plus(D, 2))} and DepartureDate ge ${dt(D)}`);
  out.zeitraumAufenthalt = {
    ...about(touching),
    alleStimmen: touching.rows.every((x) => day(x.ArrivalDate) <= plus(D, 2) && day(x.DepartureDate) >= D),
    enthaeltAnreisen: [...three].every((id) => ids(touching).has(id)),
  };
  const paged = await list(range, { $top: '2', $skip: '1', $orderby: 'ReservationId asc' });
  out.seitenweise = { ...about(paged), stimmt: paged.rows.length === Math.min(2, three.size - 1) && [...ids(paged)].every((id) => three.has(id)) };
  const ahead = await list(`ArrivalDate ge ${dt(plus(today, 14))} and ArrivalDate le ${dt(plus(today, 16))}`);
  out.kuenftige = about(ahead);

  // By name: which way of writing finds the reservation again?
  const person = one.rows.find((x) => /^[A-Za-z-]{4,},? +\S+/.test(x.MainGuestName ?? '') && !/web guest/i.test(x.MainGuestName));
  if (person) {
    const full = person.MainGuestName;
    const surname = /^[A-Za-z-]+/.exec(full)[0];
    const onDay = ` and ArrivalDate eq ${dt(D)}`;
    const ways = {
      ganz: `MainGuestName eq ${q(full)}`,
      nachname: `MainGuestName eq ${q(surname)}`,
      nachnameKlein: `MainGuestName eq ${q(surname.toLowerCase())}`,
      nachnameStern: `MainGuestName eq ${q(`${surname}*`)}`,
      sternBeidseitig: `MainGuestName eq ${q(`*${surname}*`)}`,
      anfang: `MainGuestName eq ${q(surname.slice(0, 4))}`,
      substringof: `substringof(${q(surname)},MainGuestName)`,
      startswith: `startswith(MainGuestName,${q(surname)})`,
    };
    out.name = {};
    for (const [way, filter] of Object.entries(ways)) {
      const r = await list(filter + onDay);
      out.name[way] = { ...about(r), gefunden: ids(r).has(person.ReservationId), nurPassende: r.rows.every((x) => (x.MainGuestName ?? '').toLowerCase().includes(surname.toLowerCase().slice(0, 4))) };
    }
    const best = Object.keys(ways).find((w) => w !== 'ganz' && out.name[w].gefunden && out.name[w].nurPassende);
    if (best) {
      const wide = await list(`${ways[best]} and ArrivalDate ge ${dt(plus(D, -60))} and ArrivalDate le ${dt(plus(D, 30))}`);
      const free = await list(ways[best]);
      out.nameUndZeitraum = { weg: best, ...about(wide), gefunden: ids(wide).has(person.ReservationId) };
      out.nameOhneDatum = { ...about(free), gefunden: ids(free).has(person.ReservationId) };
    }
  }

  // By room, booking number, group.
  for (const field of ['RoomId', 'BookingFileId', 'GroupId', 'MainClientName']) {
    const row = one.rows.find((x) => /[1-9A-Za-z]/.test(x[field] ?? ''));
    if (!row) {
      out[field] = 'nicht gefüllt';
      continue;
    }
    const r = await list(`${field} eq ${q(row[field])}${field === 'BookingFileId' ? '' : ` and ArrivalDate eq ${dt(D)}`}`);
    out[field] = { ...about(r), gefunden: ids(r).has(row.ReservationId), nurPassende: r.rows.every((x) => x[field] === row[field]) };
  }

  // Guests of a reservation, and whether a mail address can be searched.
  let mail = null;
  out.gaeste = { abgefragt: 0, status: [], mitAdresse: 0 };
  for (const row of one.rows.slice(0, 5)) {
    const g = await get(`Reservations(HotelId=${q(HOTEL)},ReservationId=${q(row.ReservationId)})/Guests`, { $select: 'Name,FirstName,Surname,Mail' });
    out.gaeste.abgefragt++;
    out.gaeste.status.push(g.status);
    const found = g.rows.map((x) => x.Mail).find((m) => /@/.test(m ?? ''));
    if (found) out.gaeste.mitAdresse++;
    mail ??= found ? { address: found, id: row.ReservationId } : null;
  }
  if (mail) {
    for (const field of ['Mail', 'Email', 'MainGuest/Mail']) {
      const r = await list(`${field} eq ${q(mail.address)}`, { $top: '20' });
      (out.adresse ??= {})[field] = { ...about(r), gefunden: ids(r).has(mail.id) && r.rows.length < 20 };
    }
  }

  // Invoices of guests who have left: which states exist, and can a number be searched?
  const invoices = [];
  for (const row of one.rows.slice(0, 6)) invoices.push(...(await get('Invoice', { $filter: `HotelId eq ${q(HOTEL)} and ReservationId eq ${q(row.ReservationId)}`, $top: '50' })).rows);
  out.rechnungen = { anzahl: invoices.length, codes: codes(invoices, 'Status'), mitDatei: invoices.filter((x) => x.__metadata?.media_src).length, felder: Object.keys(invoices[0] ?? {}).filter((k) => k !== '__metadata').join(',') };
  const invoice = invoices.find((x) => /[1-9]/.test(x.InvoiceNumber ?? ''));
  if (invoice) {
    const r = await get('Invoice', { $filter: `HotelId eq ${q(HOTEL)} and InvoiceNumber eq ${q(invoice.InvoiceNumber)}`, $top: '20' });
    out.rechnungsnummer = { ...about(r), gefunden: r.rows.length < 20 && r.rows.some((x) => x.ReservationId === invoice.ReservationId) };
  }

  return JSON.stringify({ pruefung: 1, ...out, requests }, null, 1);
})();
