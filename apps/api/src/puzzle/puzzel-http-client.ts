/**
 * Reads tickets and emails through Puzzel's own HTTP endpoints with the
 * cookies of a logged-in session. Playwright is only needed for the login;
 * every read here is a plain HTTP request.
 *
 * Read-only by design: the only POST is the list query `table.json`, which
 * Puzzel stores as the account's current list search. The account's previous
 * search is posted back at the end of each list session, so a person using
 * the same account keeps their filter.
 */
import type { APIRequestContext } from 'playwright';
import {
  buildTableRequest,
  buildTableSearch,
  parseActivityResponse,
  parseEmailBody,
  parseListRow,
  parseTableResponse,
  parseTicketsPage,
  parseTimeline,
  type PuzzelListRow,
  type PuzzelTableOrder,
  type PuzzelTableResponse,
  type PuzzelTicketsPageState,
  type PuzzelTimelineEmail,
} from './puzzel-http-parse';

export class PuzzelSessionExpiredError extends Error {}

export type PuzzelHttpReaderOptions = {
  request: APIRequestContext;
  baseUrl: string;
  ticketsPath?: string;
  /** Logs in again and returns a request context that carries the new cookies. */
  relogin: () => Promise<APIRequestContext>;
  progress?: (message: string) => void;
  /** Minimum pause between two requests, to keep the load on Puzzel low. */
  minIntervalMs?: number;
  pageSize?: number;
  timeoutMs?: number;
};

export type PuzzelListQuery = {
  /** Empty: every team the account can see. */
  teamIds: string[];
  statusIds: string[];
  /** Puzzel's full-text search. */
  q?: string;
  order?: PuzzelTableOrder;
  /** Stop after this many rows (default 5000). */
  maxRows?: number;
  /** Return true to stop paging after this page (e.g. rows got too old). */
  stopAfterPage?: (rows: PuzzelListRow[]) => boolean;
};

export type PuzzelListResult = {
  rows: PuzzelListRow[];
  recordsFiltered: number;
  /** True when paging stopped at maxRows before the end of the list. */
  truncated: boolean;
};

export type PuzzelListSession = {
  page: PuzzelTicketsPageState;
  query: (q: PuzzelListQuery) => Promise<PuzzelListResult>;
};

export type PuzzelTicketEmail = PuzzelTimelineEmail & { bodyText: string; bodyHtml: string };

export type PuzzelTicketTimelineResult = {
  /** Oldest first. */
  emails: PuzzelTicketEmail[];
  /** False when the timeline has older pages that were not loaded. */
  complete: boolean;
  eventCount: number;
};

type Expect = 'json' | 'html';

export class PuzzelHttpReader {
  private readonly baseUrl: string;
  readonly ticketsPath: string;
  private request: APIRequestContext;
  private csrfToken: string | null = null;
  private lastRequestAt = 0;
  private draw = 1;

  constructor(private readonly opts: PuzzelHttpReaderOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    const path = opts.ticketsPath?.trim() || '/tickets';
    this.ticketsPath = path.startsWith('/') ? path.replace(/\/+$/, '') : `/${path.replace(/\/+$/, '')}`;
    this.request = opts.request;
  }

  /** The request context in use (it changes after a re-login). */
  get currentRequest(): APIRequestContext {
    return this.request;
  }

  private progress(message: string) {
    this.opts.progress?.(message);
  }

  private async throttle() {
    const wait = (this.opts.minIntervalMs ?? 200) - (Date.now() - this.lastRequestAt);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    this.lastRequestAt = Date.now();
  }

  private async send(
    method: 'GET' | 'POST',
    path: string,
    expect: Expect,
    options: { form?: string; xhr?: boolean } = {},
  ): Promise<unknown> {
    await this.throttle();
    const headers: Record<string, string> = {
      Accept: expect === 'json' ? 'application/json, text/javascript, */*; q=0.01' : 'text/html,application/xhtml+xml',
    };
    if (options.xhr) headers['X-Requested-With'] = 'XMLHttpRequest';
    if (method === 'POST') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8';
      if (this.csrfToken) headers['X-CSRF-Token'] = this.csrfToken;
    }
    const res = await this.request.fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      data: options.form,
      maxRedirects: 0,
      failOnStatusCode: false,
      timeout: this.opts.timeoutMs ?? 60_000,
    });
    const status = res.status();
    // A redirect means the login page; 401 the same for XHR; 422 a stale CSRF token.
    if ((status >= 300 && status < 400) || status === 401 || (status === 422 && method === 'POST')) {
      throw new PuzzelSessionExpiredError(`Puzzel ${method} ${path}: HTTP ${status}`);
    }
    if (status >= 400) {
      throw new Error(`Puzzel ${method} ${path}: HTTP ${status}`);
    }
    const contentType = res.headers()['content-type'] ?? '';
    const text = await res.text();
    if (expect === 'html') return text;
    if (!contentType.includes('json')) {
      if (/<html|<form/i.test(text.slice(0, 4000))) {
        throw new PuzzelSessionExpiredError(`Puzzel ${method} ${path}: HTML statt JSON (vermutlich Login-Seite)`);
      }
      throw new Error(`Puzzel ${method} ${path}: keine JSON-Antwort (${contentType || 'ohne Content-Type'})`);
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new Error(`Puzzel ${method} ${path}: ungültiges JSON`);
    }
  }

  /** Run `fn`; if the session has expired, log in again once and retry. */
  private async withSession<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof PuzzelSessionExpiredError)) throw e;
      this.progress(`Sitzung nicht gültig (${e.message}), melde neu an`);
      this.csrfToken = null;
      this.request = await this.opts.relogin();
      return fn();
    }
  }

  async loadTicketsPage(): Promise<PuzzelTicketsPageState> {
    const html = (await this.send('GET', this.ticketsPath, 'html')) as string;
    const state = parseTicketsPage(html);
    if (!state.csrfToken || !state.teams.length) {
      throw new PuzzelSessionExpiredError('Ticketseite ohne Filterformular (vermutlich nicht angemeldet)');
    }
    this.csrfToken = state.csrfToken;
    return state;
  }

  private async postTable(
    search: Record<string, unknown>,
    page: number,
    perPage: number,
    order?: PuzzelTableOrder,
  ): Promise<PuzzelTableResponse> {
    const json = await this.send('POST', `${this.ticketsPath}/table.json`, 'json', {
      form: buildTableRequest(search, page, perPage, this.draw++, order),
      xhr: true,
    });
    return parseTableResponse(json);
  }

  private async restoreSearch(search: Record<string, unknown> | null) {
    if (!search) return;
    try {
      await this.postTable(search, 1, 1);
    } catch (e) {
      this.progress(
        `Warnung: Die vorherige Listen-Suche des Kontos konnte nicht wiederhergestellt werden (${(e as Error).message})`,
      );
    }
  }

  private async queryTable(q: PuzzelListQuery): Promise<PuzzelListResult> {
    const pageSize = this.opts.pageSize ?? 100;
    const maxRows = q.maxRows ?? 5000;
    const search = buildTableSearch({ teamIds: q.teamIds, statusIds: q.statusIds, q: q.q });
    const rows = new Map<string, PuzzelListRow>();
    let recordsFiltered = 0;
    let truncated = false;
    for (let page = 1; ; page++) {
      const res = await this.postTable(search, page, pageSize, q.order);
      recordsFiltered = res.recordsFiltered;
      const pageRows: PuzzelListRow[] = [];
      for (const raw of res.data) {
        const row = parseListRow(raw);
        if (row) pageRows.push(row);
      }
      for (const row of pageRows) rows.set(row.ref, row);
      if (!res.data.length || page * pageSize >= recordsFiltered) break;
      if (q.stopAfterPage?.(pageRows)) break;
      if (rows.size >= maxRows) {
        truncated = true;
        break;
      }
    }
    return { rows: [...rows.values()], recordsFiltered, truncated };
  }

  /**
   * Run several list queries. The account's stored list search is read once
   * at the start and posted back at the end, also when a query fails.
   * `fn` may run twice if the session expires on the way, so it should only
   * collect data.
   */
  async listSession<T>(fn: (session: PuzzelListSession) => Promise<T>): Promise<T> {
    let searchToRestore: Record<string, unknown> | null | undefined;
    return this.withSession(async () => {
      const page = await this.loadTicketsPage();
      if (searchToRestore === undefined) searchToRestore = page.currentSearch;
      try {
        return await fn({ page, query: (q) => this.queryTable(q) });
      } finally {
        await this.restoreSearch(searchToRestore ?? null);
      }
    });
  }

  /** The newest timeline page of a ticket, with the body of every email on it. */
  async readTicketTimeline(ref: string): Promise<PuzzelTicketTimelineResult> {
    if (!/^\d+$/.test(ref)) throw new Error(`Ungültige Puzzel-Ticketnummer: ${ref}`);
    return this.withSession(async () => {
      const json = await this.send('GET', `/tickets/${ref}/activity`, 'json', { xhr: true });
      const { timelineHtml, lastPage } = parseActivityResponse(json);
      const timeline = parseTimeline(timelineHtml, lastPage);
      const emails: PuzzelTicketEmail[] = [];
      for (const email of timeline.emails) {
        const html = (await this.send('GET', `/emails/${email.emailId}`, 'html')) as string;
        const body = parseEmailBody(html);
        emails.push({ ...email, bodyText: body.text, bodyHtml: body.html });
      }
      return { emails, complete: lastPage, eventCount: timeline.eventCount };
    });
  }
}
