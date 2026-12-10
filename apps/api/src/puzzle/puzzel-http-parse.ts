/**
 * Pure parsing for Puzzel's own HTTP responses (see docs/PUZZEL-API.md).
 * Nothing in here touches the network, so it can be tested with fixtures.
 */
import {
  attr,
  byAttr,
  byClass,
  byTag,
  cleanText,
  findAll,
  findFirst,
  hasClass,
  htmlFragmentText,
  htmlToText,
  parseHtml,
  type HtmlElement,
} from './puzzel-html';

/** One ticket from the list, in the shape the database layer stores. */
export type PuzzelScrapedRow = {
  externalKey: string;
  subject: string;
  reference: string | null;
  status: string | null;
  detailHref: string | null;
  rowSummary: string;
  metadata?: Record<string, unknown>;
};

/** One email from a ticket's timeline, in the shape the database layer stores. */
export type PuzzelScrapedMessage = {
  externalKey: string;
  sentAtText: string | null;
  fromText: string | null;
  toText: string | null;
  direction: 'inbound' | 'outbound' | null;
  bodyText: string;
  bodyHtml: string | null;
  metadata?: Record<string, unknown>;
};

// ---------------------------------------------------------------------------
// GET /tickets (HTML page): CSRF token, stored search, filter options
// ---------------------------------------------------------------------------

export type PuzzelOption = { id: string; name: string };

export type PuzzelTicketsPageState = {
  csrfToken: string | null;
  /** The account's stored list search (`data-current-saved-search-params`). */
  currentSearch: Record<string, unknown> | null;
  teams: PuzzelOption[];
  statuses: PuzzelOption[];
  savedSearches: { name: string; filters: Record<string, unknown> }[];
};

function selectOptions(root: HtmlElement, selectId: string): PuzzelOption[] {
  const select = findFirst(root, (el) => el.tag === 'select' && el.attrs.id === selectId);
  if (!select) return [];
  return findAll(select, byTag('option'))
    .map((o) => ({ id: (attr(o, 'value') ?? '').trim(), name: cleanText(o) }))
    .filter((o) => o.id !== '');
}

function parseJsonObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function parseTicketsPage(html: string): PuzzelTicketsPageState {
  const root = parseHtml(html);
  const meta = findFirst(root, (el) => el.tag === 'meta' && el.attrs.name === 'csrf-token');
  const searchHolder = findFirst(root, byAttr('data-current-saved-search-params'));
  const savedSearches = findAll(root, byClass('saved-search-trigger'))
    .map((a) => ({ name: cleanText(a), filters: parseJsonObject(attr(a, 'data-filters')) }))
    .filter((s): s is { name: string; filters: Record<string, unknown> } => !!s.name && !!s.filters);
  return {
    csrfToken: attr(meta, 'content'),
    currentSearch: parseJsonObject(attr(searchHolder, 'data-current-saved-search-params')),
    teams: selectOptions(root, 'ticket_search_team_id'),
    statuses: selectOptions(root, 'ticket_search_status_id'),
    savedSearches,
  };
}

// ---------------------------------------------------------------------------
// Resolving the app's filter settings to a `table.json` search
// ---------------------------------------------------------------------------

export type PuzzelListFilter = {
  savedSearchName?: string;
  teamName?: string;
  statusName?: string;
  timePeriod?: string;
};

/** Used when no status is configured: everything still being worked on. */
export const DEFAULT_ACTIVE_STATUS_NAMES = ['Open', 'Pending', 'On Hold'];

const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

function splitNames(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolveOptionIds(kind: string, names: string[], options: PuzzelOption[]): string[] {
  return names.map((name) => {
    if (/^\d+$/.test(name)) return name;
    const wanted = norm(name);
    const exact = options.find((o) => norm(o.name) === wanted);
    if (exact) return exact.id;
    const partial = options.filter((o) => norm(o.name).includes(wanted));
    if (partial.length === 1) return partial[0].id;
    const available = options.map((o) => o.name).join(', ') || '(keine)';
    throw new Error(`Puzzel-${kind} "${name}" nicht gefunden. Verfügbar: ${available}`);
  });
}

function asStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(x)).filter((x) => x !== '');
  if (v === undefined || v === null || v === '') return [];
  return [String(v)];
}

/**
 * Build the `search[...]` object for `POST /tickets/table.json`.
 * Team and status names come from the app settings; a saved search is only
 * used for the team scope when no team is configured.
 */
export function buildListSearch(
  state: Pick<PuzzelTicketsPageState, 'teams' | 'statuses' | 'savedSearches'>,
  filter: PuzzelListFilter,
  now = new Date(),
): { search: Record<string, unknown>; teamIds: string[]; statusIds: string[] } {
  let teamIds = resolveOptionIds('Team', splitNames(filter.teamName), state.teams);
  if (!teamIds.length && filter.savedSearchName?.trim()) {
    const saved = state.savedSearches.find((s) => norm(s.name) === norm(filter.savedSearchName!));
    if (!saved) throw new Error(`Gespeicherte Puzzel-Suche "${filter.savedSearchName}" nicht gefunden.`);
    teamIds = asStringArray(saved.filters.team_id);
  }
  if (!teamIds.length) {
    throw new Error('Kein Puzzel-Team im Filter eingestellt (Admin → Puzzle → Team).');
  }
  const statusNames = splitNames(filter.statusName);
  const statusIds = resolveOptionIds(
    'Status',
    statusNames.length ? statusNames : DEFAULT_ACTIVE_STATUS_NAMES,
    state.statuses,
  );
  // "All Time" is the only period the sync needs; other values are ignored.
  const endTime = Math.floor(now.getTime() / 1000) + 365 * 24 * 3600;
  return {
    teamIds,
    statusIds,
    search: {
      q: '',
      text_search_filter: 'all',
      operator: 'and',
      read: '',
      manual: '',
      last_activity_type: '',
      content_types: '',
      date_range: 'All Time',
      date_range_type: 'all_time',
      start_time: '0',
      end_time: String(endTime),
      team_id: teamIds,
      status_id: statusIds,
      user_id: [],
      organisation_id: [],
      organisation_attributes: [],
      priority_id: [],
      channels: [],
      tag_ids: [],
      form_id: [],
      form_field_answers: [],
      category_choice_ids: [],
    },
  };
}

/**
 * Rails/jQuery style form encoding: `a[b][]=1&a[b][]=2`. Empty arrays are
 * sent as one empty value (`a[b][]=`), the same as Puzzel's own page does.
 */
export function encodeForm(data: Record<string, unknown>): string {
  const parts: string[] = [];
  const add = (key: string, value: unknown) =>
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value === null || value === undefined ? '' : String(value))}`);
  const walk = (prefix: string, value: unknown) => {
    if (Array.isArray(value)) {
      if (!value.length) add(`${prefix}[]`, '');
      value.forEach((item, index) => {
        if (item !== null && typeof item === 'object') walk(`${prefix}[${index}]`, item);
        else add(`${prefix}[]`, item);
      });
    } else if (value !== null && typeof value === 'object') {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) walk(prefix ? `${prefix}[${k}]` : k, v);
    } else {
      add(prefix, value);
    }
  };
  walk('', data);
  return parts.join('&');
}

export function buildTableRequest(search: Record<string, unknown>, page: number, perPage: number, draw: number) {
  return encodeForm({ draw, order_dir: 'desc', order_key: 'respond_by', page, per_page: perPage, search });
}

// ---------------------------------------------------------------------------
// POST /tickets/table.json rows
// ---------------------------------------------------------------------------

export type PuzzelTableResponse = {
  recordsTotal: number;
  recordsFiltered: number;
  data: Record<string, unknown>[];
};

export function parseTableResponse(json: unknown): PuzzelTableResponse {
  const o = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  if (!Array.isArray(o.data)) throw new Error('Puzzel table.json: unerwartete Antwort (kein data-Array).');
  return {
    recordsTotal: Number(o.recordsTotal) || 0,
    recordsFiltered: Number(o.recordsFiltered) || 0,
    data: o.data.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object'),
  };
}

export type PuzzelListRow = {
  puzzelId: string | null;
  ref: string;
  subject: string;
  /** Upper case like the old scraper: OPEN, PENDING, ON HOLD, RESOLVED … */
  status: string | null;
  priority: string | null;
  from: string | null;
  fromTo: string | null;
  assignedName: string | null;
  assignedUserId: string | null;
  team: string | null;
  channel: string | null;
  tags: string[];
  /** Exact timestamps as Puzzel shows them, e.g. "December 10, 2026 16:44". */
  respondBy: string | null;
  resolveBy: string | null;
  opened: string | null;
  lastActivity: string | null;
  lastInboundActivity: string | null;
  lastOpen: string | null;
  unread: boolean;
  slaOverdue: boolean;
  categories: Record<string, string>;
};

const cellString = (v: unknown) => (v === null || v === undefined ? '' : String(v));

function cellText(v: unknown): string | null {
  const t = htmlFragmentText(cellString(v));
  return t && t !== '-' && t !== 'null' ? t : null;
}

/** Timestamp cells are `<span title="December 10, 2026 16:44">4 hours ago</span>`. */
function cellTimestamp(v: unknown): string | null {
  const root = parseHtml(cellString(v));
  const withTitle = findFirst(root, (el) => !!el.attrs.title?.trim());
  return withTitle ? withTitle.attrs.title.trim() : cellText(v);
}

export function parseListRow(raw: Record<string, unknown>): PuzzelListRow | null {
  let ref = cellString(raw.ticket_ref).trim();
  if (!/^\d+$/.test(ref)) {
    const m = /\/tickets\/(\d+)/.exec(cellString(raw.ticket_ref_link) + cellString(raw.subject));
    ref = m ? m[1] : '';
  }
  if (!ref) return null;

  const assignedRoot = parseHtml(cellString(raw.assigned));
  const avatar = findFirst(assignedRoot, byAttr('data-username'));
  const assignedName = avatar ? attr(avatar, 'data-username')?.trim() || null : cellText(raw.assigned);
  const assignedUserId = avatar ? attr(avatar, 'data-id')?.trim() || null : null;

  const status = cellText(raw.status);
  const rowClass = cellString(raw.DT_RowClass).split(/\s+/);
  const categories: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!k.startsWith('category_')) continue;
    const t = cellText(v);
    if (t) categories[k.slice('category_'.length)] = t;
  }

  return {
    puzzelId: cellString(raw.id).trim() || null,
    ref,
    subject: cellText(raw.subject) ?? '',
    status: status ? status.toUpperCase() : null,
    priority: cellText(raw.priority),
    from: cellText(raw.from),
    fromTo: cellText(raw.from_to),
    assignedName,
    assignedUserId,
    team: cellText(raw.team),
    channel: cellText(raw.channel),
    tags: (cellText(raw.tags) ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    respondBy: cellTimestamp(raw.respond_by),
    resolveBy: cellTimestamp(raw.resolve_by),
    opened: cellTimestamp(raw.opened),
    lastActivity: cellTimestamp(raw.last_activity),
    lastInboundActivity: cellTimestamp(raw.last_inbound_activity),
    lastOpen: cellTimestamp(raw.last_open),
    unread: rowClass.includes('non-read'),
    slaOverdue: rowClass.includes('sla-overdue'),
    categories,
  };
}

export function ticketExternalKey(ref: string) {
  return `href:/tickets/${ref}`;
}

export function ticketUrl(baseUrl: string, ref: string) {
  return `${baseUrl.replace(/\/+$/, '')}/tickets/${encodeURIComponent(ref)}`;
}

/** Changes whenever the ticket has new activity, so its timeline is reloaded. */
export function listRowFingerprint(row: PuzzelListRow): string {
  return [
    row.ref,
    row.status,
    row.priority,
    row.team,
    row.assignedUserId,
    row.lastActivity,
    row.lastInboundActivity,
  ]
    .map((v) => v ?? '')
    .join('|');
}

export function listRowToScrapedRow(row: PuzzelListRow, baseUrl: string): PuzzelScrapedRow {
  const summary = [
    row.ref,
    row.status,
    row.priority,
    row.subject,
    row.from ? `Von: ${row.from}` : null,
    row.team,
    row.assignedName ? `Zugewiesen: ${row.assignedName}` : 'Nicht zugewiesen',
    row.lastActivity ? `Letzte Aktivität: ${row.lastActivity}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    externalKey: ticketExternalKey(row.ref),
    subject: row.subject || `Ticket ${row.ref}`,
    reference: row.ref,
    status: row.status,
    detailHref: ticketUrl(baseUrl, row.ref),
    rowSummary: summary,
    metadata: {
      source: 'puzzel-http',
      puzzelId: row.puzzelId,
      priority: row.priority,
      team: row.team,
      channel: row.channel,
      tags: row.tags,
      from: row.from,
      fromTo: row.fromTo,
      assignedName: row.assignedName,
      assignedUserId: row.assignedUserId,
      responseTarget: row.respondBy,
      resolveTarget: row.resolveBy,
      opened: row.opened,
      lastActivity: row.lastActivity,
      lastInboundActivity: row.lastInboundActivity,
      lastOpen: row.lastOpen,
      unread: row.unread,
      slaOverdue: row.slaOverdue,
      categories: row.categories,
      syncFingerprint: listRowFingerprint(row),
    },
  };
}

// ---------------------------------------------------------------------------
// GET /tickets/{ref}/activity
// ---------------------------------------------------------------------------

export type PuzzelTimelineEmail = {
  emailId: string;
  direction: 'inbound' | 'outbound';
  sentAtText: string | null;
  subject: string | null;
  fromName: string | null;
  fromAddress: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  attachmentCount: number | null;
};

export type PuzzelTimeline = {
  /** Oldest first. */
  emails: PuzzelTimelineEmail[];
  eventCount: number;
  lastPage: boolean;
};

export function parseActivityResponse(json: unknown): { timelineHtml: string; lastPage: boolean } {
  const o = (json && typeof json === 'object' ? json : {}) as Record<string, unknown>;
  if (typeof o.timeline !== 'string') throw new Error('Puzzel /activity: unerwartete Antwort (kein timeline-HTML).');
  return { timelineHtml: o.timeline, lastPage: o.last_page !== false };
}

function addressField(li: HtmlElement, label: string): { name: string | null; addresses: string[] } | null {
  for (const dl of findAll(li, byTag('dl'))) {
    const dt = findFirst(dl, byTag('dt'));
    if (!dt || norm(cleanText(dt)).replace(/:$/, '') !== label) continue;
    const dd = findFirst(dl, byTag('dd'));
    if (!dd) return { name: null, addresses: [] };
    const name = cleanText(findFirst(dd, byTag('strong'))) || null;
    let addresses = findAll(dd, byClass('copy-email-address'))
      .map((em) => cleanText(em))
      .filter(Boolean);
    if (!addresses.length) {
      const text = cleanText(dd).replace(name ?? '', '').trim();
      addresses = text ? text.split(/[,;]\s*/).filter(Boolean) : [];
    }
    return { name, addresses };
  }
  return null;
}

export function parseTimeline(timelineHtml: string, lastPage = true): PuzzelTimeline {
  const root = parseHtml(timelineHtml);
  const items = findAll(root, (el) => el.tag === 'li' && (el.parent === root || el.parent?.tag === 'ul'));
  const emails: PuzzelTimelineEmail[] = [];
  let eventCount = 0;
  const seen = new Set<string>();
  for (const li of items) {
    if (hasClass(li, 'timeline-event')) {
      eventCount++;
      continue;
    }
    const direction = hasClass(li, 'inbound') ? 'inbound' : hasClass(li, 'outbound') ? 'outbound' : null;
    if (!direction || hasClass(li, 'email-headers')) continue;
    const heading = findFirst(li, byAttr('data-email-id'));
    const emailId = attr(heading, 'data-email-id')?.trim();
    if (!emailId || !/^\d+$/.test(emailId) || seen.has(emailId)) continue;
    seen.add(emailId);
    const from = addressField(li, 'from');
    const attachmentEl = findFirst(li, byAttr('data-attachment-count'));
    const attachmentCount = attachmentEl ? Number(attr(attachmentEl, 'data-attachment-count')) : NaN;
    emails.push({
      emailId,
      direction,
      sentAtText: cleanText(findFirst(li, byClass('smart-timeline-time'))) || null,
      subject: cleanText(findFirst(li, byClass('email-row-subject'))) || null,
      fromName: from?.name ?? null,
      fromAddress: from?.addresses[0] ?? null,
      to: addressField(li, 'to')?.addresses ?? [],
      cc: addressField(li, 'cc')?.addresses ?? [],
      bcc: addressField(li, 'bcc')?.addresses ?? [],
      attachmentCount: Number.isFinite(attachmentCount) ? attachmentCount : null,
    });
  }
  // Email ids grow over time; sorting by id gives the conversation order.
  emails.sort((a, b) => Number(a.emailId) - Number(b.emailId));
  return { emails, eventCount, lastPage };
}

// ---------------------------------------------------------------------------
// GET /emails/{id}: rendered email body
// ---------------------------------------------------------------------------

export const MAX_BODY_TEXT_CHARS = 50_000;
export const MAX_BODY_HTML_CHARS = 200_000;

export function parseEmailBody(html: string): { text: string; html: string } {
  const bodyMatch = /<body[^>]*>([\s\S]*?)(?:<\/body>|$)/i.exec(html);
  const bodyHtml = (bodyMatch ? bodyMatch[1] : html).replace(/<script\b[\s\S]*?(?:<\/script\s*>|$)/gi, '').trim();
  return {
    text: htmlToText(bodyHtml).slice(0, MAX_BODY_TEXT_CHARS),
    html: bodyHtml.slice(0, MAX_BODY_HTML_CHARS),
  };
}

export function timelineEmailToMessage(
  email: PuzzelTimelineEmail,
  body: { text: string; html: string | null },
  index: number,
): PuzzelScrapedMessage {
  const fromText =
    email.fromName && email.fromAddress
      ? `${email.fromName} <${email.fromAddress}>`
      : (email.fromAddress ?? email.fromName);
  return {
    externalKey: `email:${email.emailId}`,
    sentAtText: email.sentAtText,
    fromText,
    toText: email.to.length ? email.to.join(', ') : null,
    direction: email.direction,
    bodyText: body.text,
    bodyHtml: body.html,
    metadata: {
      source: 'puzzel-http',
      emailId: email.emailId,
      subject: email.subject,
      cc: email.cc,
      bcc: email.bcc,
      attachmentCount: email.attachmentCount,
      index,
    },
  };
}
