/**
 * A look into EMMA, for connecting Puzzel to it (docs/PUZZEL-RESERVATION-SEARCH.md, section 6).
 *
 * How to use: sign in to EMMA in Chrome, press F12, open "Console", paste this
 * whole file, press Enter. Then work in EMMA as usual, in the same tab. A small
 * box at the bottom right says what to do and copies the result.
 *
 * What it does: it notes the FORM of the requests EMMA itself sends while you
 * search and open an invoice. It sends one request of its own: EMMA's
 * description of its fields ($metadata, a GET, no guest data). It changes
 * nothing in EMMA and sends nothing anywhere: the result stays in the box
 * until you copy it.
 *
 * What is never noted: names, addresses, dates, reservation and invoice
 * numbers, amounts. Texts become <Text>, mail addresses <E-Mail>, numbers
 * their shape (0123 -> 9999), dates <Datum>.
 */
(() => {
  'use strict';
  const HOST = 'emma.rhg.radissonhotels.com';
  if (location.hostname !== HOST) return void alert('Bitte zuerst EMMA öffnen und dort anmelden, dann das Skript noch einmal einfügen.');
  if (window.__puzzelLook) return void alert('Der Blick in EMMA läuft schon. Das Kästchen ist unten rechts.');
  window.__puzzelLook = true;

  // --- Covering up -----------------------------------------------------------

  const HOTEL = /^CH[A-Z]{5}$/;
  /** Fields whose value is a short code of EMMA, not of a guest. */
  const CODE_KEY = /^(HotelId|Id|DocId|DocumentId|DocType|DocumentType|\w*Status|Type|InvoiceType|Fkart|Channel|Action|SubAction|Operation|Source|Langu|Language|Format|Tab|\w*Kind)$/;
  const isCode = (v) => HOTEL.test(v) || (/^[A-Z0-9_]{1,12}$/.test(v) && !/\d{4}/.test(v));

  function shape(v) {
    if (v === '') return '';
    if (v.includes('@')) return '<E-Mail>';
    if (/^\d{4}-\d\d-\d\d|^\/Date\(|^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(v)) return '<Datum>';
    const [, pre, core, post] = /^([*%]*)(.*?)([*%]*)$/s.exec(v);
    if (/^[A-Za-z0-9._/-]{1,40}$/.test(core) && /\d/.test(core)) return pre + core.replace(/\d/g, '9').replace(/[A-Z]/g, 'A').replace(/[a-z]/g, 'a') + post;
    if (!core) return pre + post;
    return `${pre}<${core === core.toUpperCase() ? 'TEXT' : 'Text'}>${post}`;
  }
  const value = (key, v) => (key && CODE_KEY.test(key.split('/').pop()) && isCode(v) ? v : shape(v));

  /** Quoted values of an OData address. Anything that cannot be read safely is left out as a whole. */
  function literals(text) {
    const out = text.replace(/(datetime|datetimeoffset|time|guid)?'((?:[^']|'')*)'/g, (_, kind, v, at) => {
      if (kind) return `${kind}<Datum>`;
      const key = /([A-Za-z_][\w/]*)\s*(?:=|\s(?:eq|ne|ge|le|gt|lt)\s)\s*$/.exec(text.slice(0, at))?.[1];
      return `‹${value(key, v.replace(/''/g, "'"))}›`;
    });
    if (out.includes("'") || !/^[\w\s()=,;~/.:$‹›<>*%-]*$/.test(out.replace(/‹[^›]*›/g, ''))) return '<nicht lesbar>';
    return out.replace(/\d{4,}/g, (d) => '9'.repeat(d.length));
  }

  /** Addresses outside EMMA's data service: a file name may name a guest. */
  const plainPath = (path) =>
    path
      .split('/')
      .map((part, i, all) => (i === all.length - 1 && /\.\w{2,5}$/.test(part) ? `<Datei>${/\.\w{2,5}$/.exec(part)[0]}` : /^[a-z0-9_.~-]*$/i.test(part) && !/\d{4}/.test(part) ? part : shape(part)))
      .join('/');

  const OPEN_PARAMS = /^(\$(top|skip|orderby|select|expand|format|inlinecount|count)|sap-client|sap-language)$/;
  function address(url) {
    if (/^blob:/.test(url)) return 'blob:';
    const u = new URL(url, location.href);
    if (u.origin !== location.origin) return `[andere Adresse] ${u.hostname}`;
    const path = u.pathname + u.search;
    const cut = path.indexOf('?');
    const safe = (s) => {
      try {
        return decodeURIComponent(s.replace(/\+/g, ' '));
      } catch {
        return "'";
      }
    };
    const start = safe(cut < 0 ? path : path.slice(0, cut));
    const head = /^\/sap\/opu\/odata\//.test(start) ? literals(start.replace(/^\/sap\/opu\/odata\/(sap\/)?/, '')) : plainPath(start);
    if (cut < 0) return head;
    const query = path
      .slice(cut + 1)
      .split('&')
      .filter(Boolean)
      .map((p) => {
        const eq = p.indexOf('=');
        const [k, v] = eq < 0 ? [p, ''] : [p.slice(0, eq), safe(p.slice(eq + 1))];
        const name = /^[\w$-]+$/.test(safe(k)) ? safe(k) : '<Name>';
        if (OPEN_PARAMS.test(name)) return `${name}=${/^[\w\s,/*-]*$/.test(v) ? v : '<nicht lesbar>'}`;
        if (name === '$filter') return `${name}=${literals(v)}`;
        const quoted = /^'((?:[^']|'')*)'$/.exec(v);
        return `${name}=${quoted ? `‹${value(name, quoted[1])}›` : /^(true|false)$/.test(v) ? v : shape(v)}`;
      });
    return `${head}?${query.join('&')}`;
  }

  // --- What came back: which fields exist, not what is in them ----------------

  const SHAPE_KEY = /(Id|Number|Num|No|Ref|Reference|Voucher|Status|Type|Code|Kind|Format|Mime\w*|Extension|Fkart)$/;
  const PRIVATE_KEY = /Name|Mail|Phone|Mobile|Card|Address|Street|City|Birth|Tax|Token|Pass|Remark|Comment|Text|Note|Doc(Num|No)|NumDoc/i;
  const LOOK_CLOSER = /Invoice|Document|Folio|Reserv|Bill|Print|Pdf/i;
  const STATUS_TEXT = /^(Invoice)?(Status|Type)(Text|Txt|Desc|Description|Name)$/;

  function fieldsOf(rows) {
    const out = {};
    for (const row of rows.slice(0, 200)) {
      for (const [k, v] of Object.entries(row ?? {})) {
        if (k === '__metadata' || !/^\w+$/.test(k)) continue;
        const seen = (out[k] ??= new Set());
        if (v && typeof v === 'object') seen.add(v.__deferred ? '(Verweis)' : '(Liste)');
        else if (v === null || v === '' || /^0+$/.test(String(v))) seen.add('leer');
        else if (typeof v === 'boolean') seen.add(String(v));
        else if (STATUS_TEXT.test(k) && /^[A-Za-z /-]{1,24}$/.test(v)) seen.add(v);
        else if (SHAPE_KEY.test(k) && !PRIVATE_KEY.test(k)) seen.add(value(k, String(v)));
        else seen.add('gefüllt');
      }
    }
    return Object.fromEntries(Object.entries(out).map(([k, s]) => [k, [...s].slice(0, 8).join(' | ')]));
  }

  function answerOf(json) {
    const d = json?.d ?? json;
    if (json?.error) return { fehler: true };
    if (!d || typeof d !== 'object') return null;
    const rows = Array.isArray(d.results) ? d.results : Array.isArray(d) ? d : [d];
    const media = rows[0]?.__metadata?.media_src ? { mitDatei: address(rows[0].__metadata.media_src) } : {};
    const type = rows[0]?.__metadata?.type;
    return { zeilen: rows.length, ...(type ? { art: String(type).replace(/^.*\./, '') } : {}), ...media, rows };
  }

  // --- Notes -------------------------------------------------------------------

  const notes = new Map();
  const fields = {};
  let total = 0;
  function note(method, url, info = {}) {
    const line = `${method} ${address(url)}`;
    const old = notes.get(line) ?? { mal: 0 };
    notes.set(line, { ...old, ...info, mal: old.mal + 1 });
    total++;
    show();
  }
  function noteAnswer(method, url, info, json) {
    const a = json ? answerOf(json) : null;
    if (a?.rows) {
      const { rows, ...rest } = a;
      const what = rest.art ?? address(url).replace(/\?.*$/, '').replace(/\(.*?\)/g, '');
      if (LOOK_CLOSER.test(what)) {
        const seen = (fields[what] ??= {});
        for (const [k, v] of Object.entries(fieldsOf(rows))) seen[k] = [...new Set([...(seen[k]?.split(' | ') ?? []), ...v.split(' | ')])].slice(0, 8).join(' | ');
      }
      Object.assign(info, rest);
    } else if (a?.fehler) info.fehler = true;
    note(method, url, info);
  }

  const wanted = (url) => /\/sap\/opu\/odata\//.test(url) && !/INTEROP|PAGE_BUILDER|\/UI2\/|FLEX|NOTIFICATION|\$metadata/i.test(url);
  const parse = (t) => {
    try {
      return JSON.parse(t);
    } catch {
      return null;
    }
  };
  const REQUEST_LINE = /^(GET|POST|PUT|MERGE|PATCH|DELETE) (\S+)(?: HTTP\/1\.1)?\s*$/gm;

  function finished(method, url, sent, status, type, text) {
    if (!wanted(url)) return;
    if (!/\$batch/.test(url)) return noteAnswer(method, url, { status, typ: (type ?? '').split(';')[0] }, parse(text ?? ''));
    const service = new URL(url, location.href).pathname.replace(/\$batch.*$/, '');
    const parts = [...String(sent ?? '').matchAll(REQUEST_LINE)].map((m) => ({ method: m[1], url: m[2].startsWith('/') || /^https?:/.test(m[2]) ? m[2] : service + m[2] }));
    // Each part's answer: one HTTP status line, then its JSON on a line of its own.
    const answers = String(text ?? '').split(/^HTTP\/1\.1 /m).slice(1).map((a) => ({ status: Number(a.slice(0, 3)), json: parse(a.split(/\r?\n/).find((l) => l.startsWith('{')) ?? '') }));
    const same = answers.length === parts.length;
    parts.forEach((p, i) => noteAnswer(p.method, p.url, { imBuendel: true, ...(same ? { status: answers[i].status } : {}) }, same ? answers[i].json : null));
  }
  const problems = new Set();

  // --- Listening: EMMA's own requests go out unchanged --------------------------

  const undo = [];
  /** Whatever goes wrong while listening must never disturb EMMA. */
  const quiet = (f) => {
    try {
      return f();
    } catch {
      problems.add('Eine Anfrage konnte nicht mitgelesen werden');
    }
  };
  function listen(w) {
    if (w.__puzzelListening) return;
    w.__puzzelListening = true;
    const X = w.XMLHttpRequest.prototype;
    const { open, send } = X;
    X.open = function (method, url, ...rest) {
      quiet(() => (this.__look = { method: String(method).toUpperCase(), url: String(new URL(url, w.location.href)) }));
      return open.call(this, method, url, ...rest);
    };
    X.send = function (body) {
      const r = this.__look;
      if (r) quiet(() => this.addEventListener('loadend', () => quiet(() => finished(r.method, r.url, typeof body === 'string' ? body : '', this.status, this.getResponseHeader('content-type'), this.responseType === '' || this.responseType === 'text' ? this.responseText : ''))));
      return send.call(this, body);
    };
    const realFetch = w.fetch;
    w.fetch = async function (input, init) {
      const res = await realFetch.call(this, input, init);
      quiet(() => {
        const url = String(new URL(typeof input === 'string' || input instanceof w.URL ? input : input.url, w.location.href));
        const type = res.headers.get('content-type');
        if (!wanted(url)) return;
        const done = (text) => quiet(() => finished((init?.method ?? input.method ?? 'GET').toUpperCase(), url, typeof init?.body === 'string' ? init.body : '', res.status, type, text));
        if (/json|multipart/i.test(type ?? '')) res.clone().text().then(done, () => done(''));
        else done('');
      });
      return res;
    };
    const realOpen = w.open;
    w.open = function (url, ...rest) {
      if (url) quiet(() => note('NEUES FENSTER', String(new URL(url, w.location.href))));
      return realOpen.call(this, url, ...rest);
    };
    undo.push(() => {
      Object.assign(X, { open, send });
      w.fetch = realFetch;
      w.open = realOpen;
      w.__puzzelListening = false;
    });
  }
  listen(window);
  /** Frames EMMA opens: their address (a PDF is often shown in one), and their own requests. */
  const framesSeen = new WeakMap();
  const watch = setInterval(() => {
    const look = (doc) => {
      for (const f of doc.querySelectorAll('iframe, embed, object')) {
        const src = f.src || f.data || '';
        if (src && src !== 'about:blank' && framesSeen.get(f) !== src) {
          framesSeen.set(f, src);
          quiet(() => note('RAHMEN', src));
        }
        try {
          if (f.contentWindow?.XMLHttpRequest) listen(f.contentWindow);
          if (f.contentDocument) look(f.contentDocument);
        } catch {
          // A frame of another address cannot be read.
        }
      }
    };
    look(document);
  }, 700);
  undo.push(() => clearInterval(watch));

  // --- EMMA's description of its fields -----------------------------------------

  const description = { stand: 'wird geladen' };
  (async () => {
    const res = await fetch('/sap/opu/odata/sap/ZEYUI_RSRVS_SRV/$metadata?sap-client=100', { headers: { Accept: 'application/xml' } });
    if (!res.ok) throw new Error(String(res.status));
    const xml = new DOMParser().parseFromString(await res.text(), 'application/xml');
    const all = (el, name) => [...el.getElementsByTagNameNS('*', name)];
    const at = (el, name) => [...el.attributes].find((a) => a.localName === name)?.value;
    description.arten = {};
    for (const t of all(xml, 'EntityType')) {
      const name = at(t, 'Name');
      if (!/Invoice|Document|^Reservation|Guest|Folio|Print|Pdf|Mail/i.test(name)) continue;
      description.arten[name] = {
        ...(at(t, 'HasStream') === 'true' ? { mitDatei: true } : {}),
        schluessel: all(t, 'PropertyRef').map((p) => at(p, 'Name')).join(','),
        // All fields only for the ones Puzzel needs; "-" behind a field: EMMA cannot search by it.
        ...(/^Reservations?$|^Guests?$|Invoice|Document/i.test(name) ? { felder: all(t, 'Property').map((p) => at(p, 'Name') + (at(p, 'filterable') === 'false' ? '-' : '')).join(',') } : {}),
        verweise: all(t, 'NavigationProperty').map((p) => at(p, 'Name')).join(','),
      };
    }
    description.listen = all(xml, 'EntitySet').map((s) => `${at(s, 'Name')}:${(at(s, 'EntityType') ?? '').replace(/^.*\./, '')}`).join(',');
    description.funktionen = all(xml, 'FunctionImport')
      .filter((f) => /Invoice|Document|Search|Print|Pdf|Mail/i.test(at(f, 'Name')))
      .map((f) => `${at(f, 'HttpMethod') ?? 'GET'} ${at(f, 'Name')}(${all(f, 'Parameter').map((p) => at(p, 'Name')).join(',')})`);
    description.stand = 'geladen';
  })().catch(() => {
    description.stand = 'nicht lesbar';
  }).finally(() => show());

  // --- The box --------------------------------------------------------------------

  const result = () =>
    JSON.stringify({ blick: 1, app: address(location.origin + '/' + location.hash.slice(1).split(/[?&]/)[0]).slice(0, 60), anfragen: [...notes].map(([was, info]) => ({ was, ...info })), felder: fields, beschreibung: description, ...(problems.size ? { hinweise: [...problems] } : {}) }, null, 1);

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;padding:16px;border-radius:12px;background:#fff;color:#1f2430;font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 32px rgba(20,25,40,.22)';
  const make = (tag, text, css) => Object.assign(document.createElement(tag), { textContent: text, style: css ?? '' });
  const steps = make('ol', '', 'margin:8px 0 10px;padding-left:20px');
  for (const s of [
    'Im selben Tab „Search Reservation“ öffnen und nach einem Nachnamen mit einem Zeitraum suchen.',
    'Falls es ein Feld dafür gibt: auch einmal nach einer Rechnungsnummer, einer Buchungsnummer oder einer E-Mail-Adresse suchen.',
    'Bei einem abgereisten Gast eine vorhandene Rechnung als PDF ansehen. Bitte keine neue Rechnung erstellen.',
    'Hier auf „Ergebnis kopieren“ klicken und in den Chat einfügen.',
  ])
    steps.append(make('li', s, 'margin:4px 0'));
  const count = make('div', '', 'color:#5b6477;font-size:12.5px;margin-bottom:10px');
  const area = make('textarea', '', 'display:none;width:100%;box-sizing:border-box;height:140px;margin-bottom:10px;border:1px solid #d5dae3;border-radius:8px;padding:8px;font:11px/1.4 ui-monospace,monospace');
  area.readOnly = true;
  const button = (text, main) => make('button', text, `margin-right:8px;padding:7px 12px;border-radius:8px;border:1px solid ${main ? '#1f2430' : '#d5dae3'};background:${main ? '#1f2430' : '#fff'};color:${main ? '#fff' : '#1f2430'};font:inherit;cursor:pointer`);
  const copy = button('Ergebnis kopieren', true);
  const stop = button('Beenden');
  function show() {
    count.textContent = `${total} Anfragen mitgelesen · EMMA-Beschreibung: ${description.stand}`;
  }
  copy.onclick = async () => {
    area.value = result();
    area.style.display = 'block';
    area.select();
    const ok = await navigator.clipboard.writeText(area.value).then(() => true, () => document.execCommand('copy'));
    copy.textContent = ok ? 'Kopiert' : 'Bitte mit Strg+C kopieren';
    setTimeout(() => (copy.textContent = 'Ergebnis kopieren'), 2500);
  };
  stop.onclick = () => {
    undo.forEach((f) => f());
    box.remove();
    window.__puzzelLook = false;
  };
  box.append(make('strong', 'Blick in EMMA'), make('div', 'Liest nur mit. Namen, Nummern und Daten werden verdeckt.', 'color:#5b6477;font-size:12.5px'), steps, count, area, copy, stop);
  document.body.append(box);
  show();
})();
