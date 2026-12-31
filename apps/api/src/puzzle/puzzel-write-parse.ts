/**
 * Pure parsing and form building for Puzzel's write requests: assign, status
 * change and reply (see docs/PUZZEL-API.md, "Write endpoints"). Nothing in
 * here touches the network, so it can be tested with fixtures.
 */
import { attr, byTag, decodeEntities, findAll, findFirst, hasClass, parseHtml, textContent, type HtmlElement } from './puzzel-html';
import { encodeForm } from './puzzel-http-parse';

/** Status names used by the ticket form and by replies. */
export type PuzzelStatusName = 'open' | 'pending' | 'on_hold' | 'resolved';
export const PUZZEL_STATUS_NAMES: PuzzelStatusName[] = ['open', 'pending', 'on_hold', 'resolved'];

export const STATUS_NAME_FOR: Record<'OPEN' | 'PENDING' | 'ON_HOLD' | 'RESOLVED', PuzzelStatusName> = {
  OPEN: 'open',
  PENDING: 'pending',
  ON_HOLD: 'on_hold',
  RESOLVED: 'resolved',
};

export class PuzzelFormError extends Error {}

// ---------------------------------------------------------------------------
// Generic form reading, the way a browser serializes a form
// ---------------------------------------------------------------------------

export type FormPair = [name: string, value: string];

function isDisabled(el: HtmlElement) {
  return attr(el, 'disabled') !== null;
}

/** Name/value pairs a browser would submit for this form, in document order. */
export function formPairs(form: HtmlElement): FormPair[] {
  const pairs: FormPair[] = [];
  for (const el of findAll(form, (e) => e.tag === 'input' || e.tag === 'select' || e.tag === 'textarea')) {
    const name = attr(el, 'name');
    if (!name || isDisabled(el)) continue;
    if (el.tag === 'input') {
      const type = (attr(el, 'type') || 'text').toLowerCase();
      if (['submit', 'button', 'reset', 'image', 'file'].includes(type)) continue;
      if ((type === 'checkbox' || type === 'radio') && attr(el, 'checked') === null) continue;
      pairs.push([name, attr(el, 'value') ?? (type === 'checkbox' || type === 'radio' ? 'on' : '')]);
    } else if (el.tag === 'textarea') {
      pairs.push([name, textContent(el)]);
    } else {
      const options = findAll(el, byTag('option'));
      const selected = options.filter((o) => attr(o, 'selected') !== null && !isDisabled(o));
      const valueOf = (o: HtmlElement) => attr(o, 'value') ?? textContent(o).trim();
      if (attr(el, 'multiple') !== null) {
        for (const o of selected) pairs.push([name, valueOf(o)]);
      } else {
        const pick = selected[selected.length - 1] ?? options.find((o) => !isDisabled(o));
        if (pick) pairs.push([name, valueOf(pick)]);
      }
    }
  }
  return pairs;
}

function selectOptions(form: HtmlElement, name: string): string[] {
  const select = findFirst(form, (e) => e.tag === 'select' && attr(e, 'name') === name);
  if (!select) return [];
  return findAll(select, byTag('option')).map((o) => attr(o, 'value') ?? '');
}

export function encodePairs(pairs: FormPair[]): string {
  return pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

const first = (pairs: FormPair[], name: string) => pairs.find(([k]) => k === name)?.[1];

// ---------------------------------------------------------------------------
// GET /tickets/{ref}: the key attributes form (team, user, priority, status)
// ---------------------------------------------------------------------------

export type PuzzelKeyForm = {
  /** Form action, `/tickets/{ref}`. */
  action: string;
  authenticityToken: string;
  teamId: string;
  /** Empty when unassigned. */
  userId: string;
  priority: string;
  status: string;
  statusOptions: string[];
  userOptions: string[];
  /** Display name per Puzzel user id, from the user select. */
  userLabels: Record<string, string>;
  /** Puzzel user id of the logged-in account (`#avatar_user_id`). */
  ownUserId: string | null;
  /** CSRF token of the page (`<meta name="csrf-token">`). */
  csrfToken: string | null;
};

export function parseTicketKeyForm(html: string, ref: string): PuzzelKeyForm {
  const root = parseHtml(html);
  const form = findFirst(root, (e) => e.tag === 'form' && attr(e, 'id') === 'ticket-key-attributes-form');
  if (!form) throw new PuzzelFormError('Ticketformular nicht gefunden (#ticket-key-attributes-form)');
  const action = attr(form, 'action') ?? '';
  if (action.replace(/\/+$/, '') !== `/tickets/${ref}`) {
    throw new PuzzelFormError(`Ticketformular gehört nicht zu Ticket ${ref}`);
  }
  const pairs = formPairs(form);
  const token = first(pairs, 'authenticity_token');
  if (!token) throw new PuzzelFormError('Ticketformular ohne authenticity_token');
  const required = ['ticket[team_id]', 'ticket[priority]', 'ticket[status]'];
  for (const name of required) {
    if (first(pairs, name) === undefined) throw new PuzzelFormError(`Ticketformular ohne Feld ${name}`);
  }
  const avatar = findFirst(root, (e) => attr(e, 'id') === 'avatar_user_id');
  const ownUserId = (attr(avatar, 'value') ?? '').trim();
  const meta = findFirst(root, (e) => e.tag === 'meta' && attr(e, 'name') === 'csrf-token');
  const userSelect = findFirst(form, (e) => e.tag === 'select' && attr(e, 'name') === 'ticket[user_id]');
  // Only a user the page marks as selected: a browser would take the first one of the list for a ticket nobody has.
  const selected = userSelect ? findAll(userSelect, (e) => e.tag === 'option' && attr(e, 'selected') !== null) : [];
  const userId = /^[1-9]\d*$/.exec(attr(selected.at(-1), 'value') ?? '')?.[0] ?? '';
  const userLabels: Record<string, string> = {};
  for (const o of userSelect ? findAll(userSelect, byTag('option')) : []) {
    const id = attr(o, 'value') ?? '';
    if (id) userLabels[id] = textContent(o).replace(/\s+/g, ' ').trim();
  }
  return {
    action,
    authenticityToken: token,
    teamId: first(pairs, 'ticket[team_id]') ?? '',
    userId,
    priority: first(pairs, 'ticket[priority]') ?? '',
    status: first(pairs, 'ticket[status]') ?? '',
    statusOptions: selectOptions(form, 'ticket[status]'),
    userOptions: selectOptions(form, 'ticket[user_id]'),
    userLabels,
    ownUserId: /^\d+$/.test(ownUserId) ? ownUserId : null,
    csrfToken: attr(meta, 'content'),
  };
}

/**
 * Body for `POST /tickets/{ref}` (`_method=patch`). Sends every field with its
 * current value and changes only what is asked, so nothing else flips.
 */
export function buildKeyFormUpdate(form: PuzzelKeyForm, change: { userId?: string; status?: PuzzelStatusName }): string {
  if (change.status !== undefined && !form.statusOptions.includes(change.status)) {
    throw new PuzzelFormError(`Status "${change.status}" wird von Puzzel hier nicht angeboten`);
  }
  // Puzzel's own button "Assign To Me" takes the account's id as it is; the page may load the list of users later.
  if (change.userId !== undefined && change.userId !== form.ownUserId && !form.userOptions.includes(change.userId)) {
    throw new PuzzelFormError('Dieser Puzzel-Benutzer kann dem Ticket nicht zugewiesen werden');
  }
  return encodeForm({
    _method: 'patch',
    authenticity_token: form.authenticityToken,
    ticket: {
      team_id: form.teamId,
      user_id: change.userId ?? form.userId,
      priority: form.priority,
      status: change.status ?? form.status,
    },
  });
}

/** Reply buttons on the ticket page: `/tickets/{ref}/draft_emails/new?channel_id=…`. */
export function replyChannelIds(html: string, ref: string): string[] {
  const ids = new Set<string>();
  for (const el of findAll(parseHtml(html), () => true)) {
    for (const url of [attr(el, 'data-url') ?? '', attr(el, 'href') ?? '']) {
      if (!url.startsWith(`/tickets/${ref}/draft_emails/new`)) continue;
      const q = new URLSearchParams(url.split('?')[1] ?? '');
      if (q.get('forward') === 'true') continue;
      const id = q.get('channel_id');
      if (id && /^\d+$/.test(id)) ids.add(id);
    }
  }
  return [...ids];
}

/**
 * What on the ticket page has to do with drafts and channels, for the log when
 * no reply is offered: tag, attribute and address. Values only of the channel
 * and of `forward`; anything else may be about a guest.
 */
export function draftLinks(html: string): string[] {
  const found = new Set<string>();
  for (const el of findAll(parseHtml(html), () => true)) {
    for (const [name, value] of Object.entries(el.attrs)) {
      const address = /[\w/.-]*(?:draft_emails|channel_id)[^\s"'#]*/.exec(value)?.[0];
      if (!address) continue;
      const [path, query] = address.split('?');
      const params = (query ?? '').split('&').filter(Boolean).map((p) => (/^(channel_id=\d{1,8}|forward=(true|false))$/.test(p) ? p : `${/^\w*/.exec(p)![0]}=…`));
      found.add(`${el.tag} ${name}=${path.replace(/\d+/g, 'N')}${params.length ? `?${params.join('&')}` : ''}`.slice(0, 120));
    }
  }
  return [...found].slice(0, 8);
}

/**
 * Where a forward draft of this ticket is opened: Puzzel's forward buttons,
 * else its reply buttons with `forward=true` instead of `forward=false`.
 */
export function forwardDraftUrls(html: string, ref: string): string[] {
  const base = `/tickets/${ref}/draft_emails/new`;
  const urls = new Set<string>();
  for (const el of findAll(parseHtml(html), (e) => e.tag !== 'form')) {
    for (const name of ['data-url', 'href']) {
      const [path, query] = (attr(el, name) ?? '').split('?');
      if (path === base && new URLSearchParams(query ?? '').get('forward') === 'true') urls.add(`${base}?${query}`);
    }
  }
  return urls.size ? [...urls] : replyChannelIds(html, ref).map((id) => `${base}?channel_id=${id}&forward=true`);
}

/** The one that names this mail; else the only one there is. Null when it is not clear. */
export function pickForwardUrl(urls: string[], emailId: number): string | null {
  const own = urls.filter((url) => [...new URLSearchParams(url.split('?')[1] ?? '').values()].includes(String(emailId)));
  if (own.length) return own[0];
  return urls.length === 1 ? urls[0] : null;
}

// ---------------------------------------------------------------------------
// Reply: GET /tickets/{ref}/draft_emails/new → { draft: "<form …>" }
// ---------------------------------------------------------------------------

export const BODY_FIELD = 'content_email[mime_part_attributes][body]';
/** The team signature, a field of its own next to the body. */
export const SIGNATURE_FIELD = 'custom_signature';

export type PuzzelDraft = {
  /** `PUT` target that sends the email, `/emails/{id}`. */
  sendUrl: string;
  /** `GET` for the attach form, `/draft_emails/{id}/attach/new`; null if the draft offers no attachments. */
  attachFormUrl: string | null;
  /** `POST` (multipart) that adds one file to the draft, `/draft_emails/{id}/attach`. */
  attachUrl: string | null;
  pairs: FormPair[];
  to: string[];
  cc: string[];
  bcc: string[];
};

const emailsIn = (values: string[]) =>
  values
    .flatMap((v) => v.split(/[,;]/))
    .map((v) => (v.match(/<([^>]+)>/)?.[1] ?? v).trim().toLowerCase())
    .filter((v) => v.includes('@'));

export function parseDraftResponse(json: unknown, ref: string): PuzzelDraft {
  const html = json && typeof json === 'object' ? (json as Record<string, unknown>).draft : null;
  if (typeof html !== 'string' || !html.includes('<form')) throw new PuzzelFormError('Antwort-Entwurf ohne Formular');
  const root = parseHtml(html);
  const form = findFirst(root, byTag('form'));
  if (!form) throw new PuzzelFormError('Antwort-Entwurf ohne Formular');
  const withUrl = findFirst(root, (e) => attr(e, 'data-send-url') !== null);
  const sendUrl = attr(withUrl, 'data-send-url') ?? '';
  if (!/^\/emails\/\d+$/.test(sendUrl)) throw new PuzzelFormError('Antwort-Entwurf ohne gültige Sende-Adresse');
  const pairs = formPairs(form);
  const ticketId = first(pairs, 'ticket_id');
  if (ticketId !== undefined && ticketId !== ref) throw new PuzzelFormError(`Entwurf gehört nicht zu Ticket ${ref}`);
  if (!pairs.some(([k]) => k === BODY_FIELD)) throw new PuzzelFormError('Entwurf ohne Textfeld');
  const values = (name: string) => pairs.filter(([k]) => k === name).map(([, v]) => v);
  // The body editor carries the attach URLs; both must belong to the same draft.
  const editor = findFirst(form, (e) => e.tag === 'textarea' && attr(e, 'name') === BODY_FIELD);
  const getUrl = attr(editor, 'data-url-get') ?? '';
  const postUrl = attr(editor, 'data-url-post') ?? '';
  const attachOk = /^\/draft_emails\/\d+\/attach\/new$/.test(getUrl) && postUrl === getUrl.replace(/\/new$/, '');
  return {
    sendUrl,
    attachFormUrl: attachOk ? getUrl : null,
    attachUrl: attachOk ? postUrl : null,
    pairs,
    to: emailsIn(values('to[]')),
    cc: emailsIn(values('cc[]')),
    bcc: emailsIn(values('bcc[]')),
  };
}

// ---------------------------------------------------------------------------
// Attachments: GET /draft_emails/{id}/attach/new, then POST …/attach (multipart)
// ---------------------------------------------------------------------------

export const ATTACH_FILE_FIELD = 'attachment[payload]';

/** The attach form's own fields (token and the like), without the file field. */
export function parseAttachForm(html: string, attachUrl: string): FormPair[] {
  const root = parseHtml(html);
  const form = findFirst(root, (e) => e.tag === 'form' && attr(e, 'action') === attachUrl);
  if (!form) throw new PuzzelFormError('Anhang-Formular nicht gefunden');
  if (!findFirst(form, (e) => e.tag === 'input' && attr(e, 'type') === 'file' && attr(e, 'name') === ATTACH_FILE_FIELD)) {
    throw new PuzzelFormError('Anhang-Formular ohne Dateifeld');
  }
  return formPairs(form).filter(([k]) => k !== ATTACH_FILE_FIELD);
}

/** Puzzel answers an upload with the draft's new attachment entry; its id is in the class `attach-{id}`. */
export function parseAttachResponse(html: string): string {
  const root = parseHtml(html);
  const item = findFirst(root, (e) => hasClass(e, 'draft-attachment'));
  const id = (attr(item, 'class') ?? '').match(/\battach-(\d+)\b/)?.[1];
  if (!item || !id) throw new PuzzelFormError('Puzzel hat den Anhang nicht bestätigt');
  return id;
}

// ---------------------------------------------------------------------------
// The sender's name in the team signature
// ---------------------------------------------------------------------------

/** Tags that start a new line in an email. */
const LINE_TAGS = new Set(['br', 'p', 'div', 'tr', 'td', 'th', 'li', 'ul', 'ol', 'table', 'tbody', 'blockquote', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
/** A closing line such as "Freundliche Grüsse" or "Kind regards". */
const CLOSING_RE = /(grüsse|grüße|gruss|gruß|regards|wishes|saludos|cumprimentos|pozdrawiam|pozdrowienia|saygılar|з повагою)/i;

type Token = { kind: 'tag' | 'text'; start: number; end: number; tag: string; closing: boolean };

function tokenizeHtml(html: string): Token[] {
  const tokens: Token[] = [];
  const lower = html.toLowerCase();
  let i = 0;
  while (i < html.length) {
    if (html.startsWith('<!--', i)) {
      const e = html.indexOf('-->', i + 4);
      const end = e < 0 ? html.length : e + 3;
      tokens.push({ kind: 'tag', start: i, end, tag: '!--', closing: false });
      i = end;
      continue;
    }
    if (html[i] === '<' && /[A-Za-z/!]/.test(html[i + 1] ?? '')) {
      // End of the tag, ignoring ">" inside quoted attribute values.
      let j = i + 1;
      let quote: string | null = null;
      for (; j < html.length; j++) {
        const c = html[j];
        if (quote) {
          if (c === quote) quote = null;
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '>') break;
      }
      const end = Math.min(j + 1, html.length);
      const m = /^<\s*(\/?)\s*([A-Za-z0-9!]+)/.exec(html.slice(i, end));
      const tag = (m?.[2] ?? '').toLowerCase();
      const closing = m?.[1] === '/';
      tokens.push({ kind: 'tag', start: i, end, tag, closing });
      i = end;
      if (!closing && (tag === 'style' || tag === 'script' || tag === 'title')) {
        const close = lower.indexOf(`</${tag}`, i);
        i = close < 0 ? html.length : close;
      }
      continue;
    }
    let next = html.indexOf('<', i + 1);
    while (next >= 0 && !/[A-Za-z/!]/.test(html[next + 1] ?? '')) next = html.indexOf('<', next + 1);
    const end = next < 0 ? html.length : next;
    tokens.push({ kind: 'text', start: i, end, tag: '', closing: false });
    i = end;
  }
  return tokens;
}

const visibleText = (html: string, t: Token) => decodeEntities(html.slice(t.start, t.end)).replace(/\u00a0/g, ' ');

/**
 * The team signature with the sender's name added, in the signature's own
 * formatting. The name becomes the first line; if the signature opens with a
 * closing line ("Freundliche Grüsse"), it goes right below that line.
 * Links are never extended to the name.
 */
export function signWithName(signatureHtml: string, name: string): string {
  const safeName = escapeHtml(name.replace(/\s+/g, ' ').trim());
  if (!safeName) return signatureHtml;
  const html = signatureHtml;
  const tokens = tokenizeHtml(html);
  const firstText = tokens.findIndex((t) => t.kind === 'text' && visibleText(html, t).trim());
  if (firstText < 0) return `<p>${safeName}</p>${html}`;

  // Open <a> around a token, so the name can go outside the link.
  const linkStartAt = (index: number): number | null => {
    let open: number | null = null;
    for (let k = 0; k < index; k++) {
      const t = tokens[k];
      if (t.kind === 'tag' && t.tag === 'a') open = t.closing ? null : t.start;
    }
    return open;
  };
  const linkEndAfter = (index: number): number | null => {
    for (let k = index + 1; k < tokens.length; k++) {
      const t = tokens[k];
      if (t.kind === 'tag' && t.tag === 'a' && t.closing) return t.end;
    }
    return null;
  };
  const insertAt = (pos: number, piece: string) => html.slice(0, pos) + piece + html.slice(pos);

  // The first line: its text tokens until the next line break.
  let lastText = firstText;
  let lineText = '';
  for (let k = firstText; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.kind === 'tag' && LINE_TAGS.has(t.tag)) break;
    if (t.kind === 'text') {
      lineText += visibleText(html, t);
      if (visibleText(html, t).trim()) lastText = k;
    }
  }
  const line = lineText.replace(/\s+/g, ' ').trim();
  if (line.length <= 60 && CLOSING_RE.test(line)) {
    const t = tokens[lastText];
    const inLink = linkStartAt(lastText) !== null;
    const raw = html.slice(t.start, t.end);
    const pos = inLink ? (linkEndAfter(lastText) ?? t.end) : t.start + raw.trimEnd().length;
    return insertAt(pos, `<br>${safeName}`);
  }
  const t = tokens[firstText];
  const link = linkStartAt(firstText);
  const raw = html.slice(t.start, t.end);
  const pos = link ?? t.start + (raw.length - raw.trimStart().length);
  return insertAt(pos, `${safeName}<br>`);
}

export const sameAddresses = (a: string[], b: string[]) => {
  const norm = (x: string[]) => [...new Set(x.map((v) => v.trim().toLowerCase()).filter(Boolean))].sort().join(',');
  return norm(a) === norm(b);
};

/** Form body for `PUT /emails/{id}`: the draft's own fields, our text and the status after sending. */
/**
 * The send form: the draft's own fields, our text at the top of the body and
 * one `new_status`. Whatever Puzzel put into the new draft's body (e.g. a team
 * signature) stays below our text, as if someone had typed above it.
 */
export function buildReplySend(
  draft: PuzzelDraft,
  bodyHtml: string,
  newStatus: PuzzelStatusName,
  signerName?: string | null,
): string {
  const name = signerName?.trim() ?? '';
  const hasSignature = draft.pairs.some(([k]) => k === SIGNATURE_FIELD);
  // Without a signature field the name closes the body instead.
  const body = name && !hasSignature ? `${bodyHtml}<p>${escapeHtml(name)}</p>` : bodyHtml;
  const pairs: FormPair[] = draft.pairs
    .filter(([k]) => k !== 'new_status')
    .map(([k, v]): FormPair => {
      if (k === BODY_FIELD) return [k, v.trim() ? body + v : body];
      if (k === SIGNATURE_FIELD && name) return [k, signWithName(v, name)];
      return [k, v];
    });
  pairs.push(['new_status', newStatus]);
  return encodePairs(pairs);
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Plain reply text to simple HTML: paragraphs on blank lines, <br> on single line breaks. */
export function replyTextToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}
