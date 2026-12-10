/**
 * Reads tickets and emails through Puzzel's own HTTP endpoints, using the
 * cookies of the logged-in Playwright browser context. Playwright is only
 * needed for the login; every read here is a plain HTTP request.
 *
 * Read-only by design: the only POST is the list query `table.json`, which
 * Puzzel stores as the account's current list search. The account's previous
 * search is posted back afterwards so a person using the same account keeps
 * their filter.
 */
import type { APIRequestContext } from 'playwright';
import type { PuzzelScrapedMessage, PuzzelScrapedRow } from './puzzel-scraper';
import {
  buildListSearch,
  buildTableRequest,
  listRowToScrapedRow,
  parseActivityResponse,
  parseEmailBody,
  parseListRow,
  parseTableResponse,
  parseTicketsPage,
  parseTimeline,
  timelineEmailToMessage,
  type PuzzelListFilter,
  type PuzzelTableResponse,
  type PuzzelTicketsPageState,
} from './puzzel-http-parse';

export class PuzzelSessionExpiredError extends Error {}

export type PuzzelHttpReaderOptions = {
  request: APIRequestContext;
  baseUrl: string;
  ticketsPath?: string;
  /** Runs the Playwright login (or confirms the session) so cookies are fresh. */
  relogin: () => Promise<void>;
  progress?: (message: string) => void;
  /** Minimum pause between two requests, to keep the load on Puzzel low. */
  minIntervalMs?: number;
  pageSize?: number;
  maxTickets?: number;
  timeoutMs?: number;
};

export type PuzzelTicketMessagesResult = {
  messages: PuzzelScrapedMessage[];
  /** False when the timeline has older pages that were not loaded. */
  complete: boolean;
  eventCount: number;
};

type Expect = 'json' | 'html';

export class PuzzelHttpReader {
  private readonly baseUrl: string;
  private readonly ticketsPath: string;
  private csrfToken: string | null = null;
  private lastRequestAt = 0;
  private draw = 1;

  constructor(private readonly opts: PuzzelHttpReaderOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    const path = opts.ticketsPath?.trim() || '/tickets';
    this.ticketsPath = path.startsWith('/') ? path.replace(/\/+$/, '') : `/${path.replace(/\/+$/, '')}`;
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
    const res = await this.opts.request.fetch(`${this.baseUrl}${path}`, {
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
      this.progress(`[Puzzel] Sitzung nicht gültig (${e.message}) — melde neu an`);
      this.csrfToken = null;
      await this.opts.relogin();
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

  private async postTable(search: Record<string, unknown>, page: number, perPage: number): Promise<PuzzelTableResponse> {
    const json = await this.send('POST', `${this.ticketsPath}/table.json`, 'json', {
      form: buildTableRequest(search, page, perPage, this.draw++),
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
        `[Puzzel] Warnung: Die vorherige Listen-Suche des Kontos konnte nicht wiederhergestellt werden (${(e as Error).message})`,
      );
    }
  }

  async readTicketList(filter: PuzzelListFilter): Promise<{ rows: PuzzelScrapedRow[]; recordsFiltered: number }> {
    const pageSize = this.opts.pageSize ?? 100;
    const maxTickets = this.opts.maxTickets ?? 2000;
    // Remember the account's search from the first attempt, even if a retry follows.
    let searchToRestore: Record<string, unknown> | null | undefined;
    return this.withSession(async () => {
      const state = await this.loadTicketsPage();
      if (searchToRestore === undefined) searchToRestore = state.currentSearch;
      const { search, teamIds, statusIds } = buildListSearch(state, filter);
      this.progress(`[Puzzel] Ticketliste per HTTP: Team-IDs ${teamIds.join(', ')}, Status-IDs ${statusIds.join(', ')}`);
      const rows = new Map<string, PuzzelScrapedRow>();
      let recordsFiltered = 0;
      try {
        for (let page = 1; ; page++) {
          const res = await this.postTable(search, page, pageSize);
          recordsFiltered = res.recordsFiltered;
          for (const raw of res.data) {
            const row = parseListRow(raw);
            if (!row) continue;
            const scraped = listRowToScrapedRow(row, this.baseUrl);
            rows.set(scraped.externalKey, scraped);
          }
          if (!res.data.length || page * pageSize >= recordsFiltered) break;
          if (rows.size >= maxTickets) {
            this.progress(`[Puzzel] Warnung: mehr als ${maxTickets} Tickets im Filter — Rest übersprungen`);
            break;
          }
        }
      } finally {
        await this.restoreSearch(searchToRestore ?? null);
      }
      this.progress(`[Puzzel] Ticketliste per HTTP: ${rows.size} von ${recordsFiltered} Tickets gelesen`);
      return { rows: [...rows.values()], recordsFiltered };
    });
  }

  async readTicketMessages(ref: string): Promise<PuzzelTicketMessagesResult> {
    if (!/^\d+$/.test(ref)) throw new Error(`Ungültige Puzzel-Ticketnummer: ${ref}`);
    return this.withSession(async () => {
      const json = await this.send('GET', `/tickets/${ref}/activity`, 'json', { xhr: true });
      const { timelineHtml, lastPage } = parseActivityResponse(json);
      const timeline = parseTimeline(timelineHtml, lastPage);
      const messages: PuzzelScrapedMessage[] = [];
      for (let i = 0; i < timeline.emails.length; i++) {
        const email = timeline.emails[i];
        const html = (await this.send('GET', `/emails/${email.emailId}`, 'html')) as string;
        messages.push(timelineEmailToMessage(email, parseEmailBody(html), i));
      }
      if (!lastPage) {
        this.progress(`[Puzzel] Ticket ${ref}: Die Timeline hat ältere Seiten; nur die neueste wurde gelesen`);
      }
      return { messages, complete: lastPage, eventCount: timeline.eventCount };
    });
  }
}
