import { Logger } from '@nestjs/common';
import { chromium, type Browser, type Page } from 'playwright';
import type { MirusShift } from './mirus-shift.types';
import {
  addDaysLocal,
  BROWSER_UA,
  isoDateLocal,
  mirusAuthenticatedFetch,
  mirusFetchSwagger,
  mirusLogin,
  mirusScoreShiftPath,
  MirusCookieJar,
  type MirusSessionStored,
} from './mirus-http-auth';

const logger = new Logger('MirusShiftSync');

/** The Mirus account the sync logs in with. Mirus never lists this person in the team list. */
export type MirusSelfPerson = {
  externalUserId: string;
  displayName: string;
  /** Ids earlier syncs used for this account (e-mail, user name, photo UUID), lowercase. */
  aliases: string[];
};

const LOGIN_ID_PREFIX = 'login:';

/**
 * Id of the login account in the employee map. Built from the configured user name only,
 * so a mapping stays valid no matter what Mirus shows on the settings page.
 */
export function mirusLoginAccountId(username: string): string {
  return `${LOGIN_ID_PREFIX}${username.trim().toLowerCase()}`;
}

/**
 * Runs inside the Mirus page.
 *
 * `scope: 'own'` reads the login account's own shift from the compact day page. It must run
 * before the team list is opened: the team list leaves this person out and can take the
 * place of the compact page.
 * Structure: day card with initials + badge, `Arbeitszeit` in `.card-text.small` (col-4/col-8),
 * and the nested team card `.card.p-4` below it.
 *
 * `scope: 'team'` reads the opened team list.
 * Structure: `.card.card-default .row.mb-3` with name + "Arbeitszeit" + "HH:MM - HH:MM",
 * and above it the note of the shift, if there is one.
 *
 * `scope: 'all'` is for days where 'own' found nothing: team list, own day card if it is
 * still shown, and the page text as a last resort.
 */
export function scrapeShiftsInBrowser(args: {
  dateStr: string;
  selfPerson: Pick<MirusSelfPerson, 'externalUserId' | 'displayName'> | null;
  scope: 'own' | 'team' | 'all';
}) {
  const { dateStr, selfPerson, scope } = args;
  const TIME = /(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/;

  function combine(date: string, time: string): string | null {
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    const tm = /^(\d{1,2}):(\d{2})/.exec(time);
    if (!dm || !tm) return null;
    const d = new Date(
      Number(dm[1]),
      Number(dm[2]) - 1,
      Number(dm[3]),
      Number(tm[1]),
      Number(tm[2]),
    );
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  const out: Array<{
    displayName: string;
    externalUserId: string;
    startsAt: string;
    endsAt: string;
    label: string | null;
    note: string | null;
    sourceId: string;
  }> = [];
  const seen = new Set<string>();

  const WEEKDAY_DATE =
    /^(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/i;
  const LOOKS_LIKE_CALENDAR =
    /\b\d{1,2}\.\s*(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)\b/i;

  function isPersonName(name: string): boolean {
    const n = name.trim();
    if (n.length < 3) return false;
    if (WEEKDAY_DATE.test(n)) return false;
    if (LOOKS_LIKE_CALENDAR.test(n)) return false;
    if (/^(Arbeitszeit|Pause|Anwesend|Abwesend|Absenz|Ferien)$/i.test(n)) return false;
    if (/^[A-Z]{1,4}$/.test(n)) return false;
    return true;
  }

  function pushShift(
    displayName: string,
    externalUserId: string,
    workStart: string,
    workEnd: string,
    label: string | null,
    note: string | null,
  ) {
    const startsAt = combine(dateStr, workStart);
    let endsAt = combine(dateStr, workEnd);
    if (!startsAt || !endsAt) return;
    if (new Date(endsAt) <= new Date(startsAt)) {
      const end = new Date(endsAt);
      end.setDate(end.getDate() + 1);
      endsAt = end.toISOString();
    }
    const key = `${externalUserId}|${startsAt}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      displayName,
      externalUserId,
      startsAt,
      endsAt,
      label,
      note,
      sourceId: `${externalUserId}-${startsAt}`,
    });
  }

  function extractArbeitszeit(root: Element): { start: string; end: string } | null {
    for (const lineRow of root.querySelectorAll('.row.mb-1')) {
      const cols = lineRow.querySelectorAll('[class*="col-"]');
      if (cols.length < 2) continue;
      const labelText = cols[0]?.textContent?.trim() ?? '';
      const valueText = cols[1]?.textContent?.trim() ?? '';
      if (!/^Arbeitszeit$/i.test(labelText)) continue;
      const m = TIME.exec(valueText);
      if (m) return { start: m[1], end: m[2] };
    }
    const text = root.textContent ?? '';
    const idx = text.search(/Arbeitszeit/i);
    if (idx < 0) return null;
    const m = TIME.exec(text.slice(idx));
    return m ? { start: m[1], end: m[2] } : null;
  }

  /** The note is a line of its own with a single column, above `Arbeitszeit`. */
  function extractNote(root: Element | null | undefined): string | null {
    const lines: string[] = [];
    for (const lineRow of root?.querySelectorAll('.row.mb-1') ?? []) {
      if (lineRow.closest('.card.p-4') !== root?.closest('.card.p-4')) continue;
      const cols = lineRow.querySelectorAll('[class*="col-"]');
      if (cols.length !== 1) continue;
      const line = cols[0].textContent?.replace(/\s+/g, ' ').trim();
      if (line) lines.push(line);
    }
    return lines.length > 0 ? lines.join(' · ').slice(0, 500) : null;
  }

  if (scope === 'own') {
    if (!selfPerson) return out;
    // Team list already open: `Arbeitszeit` could belong to anyone.
    for (const row of document.querySelectorAll('.row.mb-3')) {
      if (/Arbeitszeit/i.test(row.textContent ?? '')) return out;
    }
    for (const labelEl of document.querySelectorAll('div, span, td, label, p, strong')) {
      if (labelEl.children.length > 0) continue;
      if (!/^Arbeitszeit\s*:?$/i.test(labelEl.textContent?.trim() ?? '')) continue;
      if (labelEl.closest('.card.p-4')) continue;
      let line: Element | null = labelEl;
      let times: RegExpExecArray | null = null;
      for (let up = 0; up < 3 && line && !times; up++) {
        line = line.parentElement;
        times = TIME.exec(line?.textContent ?? '');
      }
      if (!times) continue;
      const badge = labelEl
        .closest('.card')
        ?.querySelector('.row.mb-2 .badge')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim();
      pushShift(
        selfPerson.displayName,
        selfPerson.externalUserId,
        times[1],
        times[2],
        badge && !/^Absenz/i.test(badge) ? badge : null,
        extractNote(labelEl.closest('.row.mb-1')?.parentElement),
      );
    }
    return out;
  }

  // --- Own day card (logged-in user; not in team avatar strip) ---
  if (scope === 'all' && selfPerson) {
    const dayCards = document.querySelectorAll('.card.card-default.shadow.p-2, .card.card-default.shadow.mb-5');
    for (const dayCard of dayCards) {
      const subtitle = dayCard.querySelector('.card-subtitle')?.textContent?.trim() ?? '';
      if (!subtitle && !dayCard.querySelector(':scope > .row.mb-2 .mud-avatar')) continue;
      // Own schedule lives in `.card-text.small` that is NOT inside the nested team card.
      for (const block of dayCard.querySelectorAll('.card-text.small')) {
        if (block.closest('.card.p-4')) continue;
        if (block.querySelector('.team-color-container')) continue;
        const text = block.textContent ?? '';
        if (!/Arbeitszeit/i.test(text)) continue;
        if (/Absenztyp/i.test(text) && !/Arbeitszeit/i.test(text)) continue;
        const times = extractArbeitszeit(block);
        if (!times) continue;
        const badge =
          dayCard.querySelector(':scope > .row.mb-2 .badge, .row.mb-2 .badge')?.textContent?.trim() ||
          null;
        pushShift(
          selfPerson.displayName,
          selfPerson.externalUserId,
          times.start,
          times.end,
          badge ? badge.replace(/\s+/g, ' ') : null,
          extractNote(block),
        );
      }
    }
  }

  const rows = document.querySelectorAll('.card.card-default .row.mb-3, .card .row.mb-3');
  for (const row of rows) {
    const text = row.textContent ?? '';
    if (!/Arbeitszeit/i.test(text)) continue;
    if (/Absenztyp|Ferien|\bAbsenz\b/i.test(text) && !/Arbeitszeit/i.test(text)) continue;

    const nameEl = row.querySelector('.fw-bold, .small.fw-bold');
    let displayName = nameEl?.textContent?.trim() || '';
    if (!displayName) {
      const lines = text
        .split(/\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      displayName =
        lines.find(
          (l) =>
            isPersonName(l) &&
            !TIME.test(l),
        ) || '';
    }
    if (!isPersonName(displayName)) continue;

    const img = row.querySelector('img[src*="/Persons/"]') as HTMLImageElement | null;
    const personMatch = img?.getAttribute('src')?.match(/\/Persons\/([0-9a-f-]{36})\//i);
    const externalUserId = (personMatch?.[1] || displayName.toLowerCase().replace(/\s+/g, ' ')).trim();

    const times = extractArbeitszeit(row);
    if (!times) continue;

    const badge = row.querySelector('.badge')?.textContent?.trim();
    pushShift(
      displayName,
      externalUserId,
      times.start,
      times.end,
      badge ? badge.replace(/\s+/g, ' ') : null,
      extractNote(row),
    );
  }

  // Fallback: parse body text blocks if card markup not found
  if (scope === 'all' && out.length === 0) {
    const body = document.body?.innerText || '';
    const lines = body.split(/\n/).map((l) => l.trim()).filter(Boolean);
    let i = 0;
    while (i < lines.length) {
      if (lines[i] === 'Arbeitszeit' && lines[i + 1] && TIME.test(lines[i + 1])) {
        const m = TIME.exec(lines[i + 1])!;
        let displayName = '';
        for (let j = i - 1; j >= Math.max(0, i - 6); j--) {
          const l = lines[j];
          if (/^(Pause|Anwesend|Abwesend|K\d|H|T|F\d)$/i.test(l)) continue;
          if (/^[A-Z]{1,4}$/.test(l)) continue;
          if (TIME.test(l)) continue;
          if (!isPersonName(l)) continue;
          if (l.length > 3) {
            displayName = l;
            break;
          }
        }
        if (displayName && isPersonName(displayName)) {
          pushShift(
            displayName,
            displayName.toLowerCase().replace(/\s+/g, ' '),
            m[1],
            m[2],
            null,
            null,
          );
        } else if (selfPerson) {
          // Own Arbeitszeit line without a name above it (self day card)
          pushShift(selfPerson.displayName, selfPerson.externalUserId, m[1], m[2], null, null);
        }
      }
      i += 1;
    }
  }

  return out;
}

function normalizeApiShifts(payload: unknown, dateStr: string): MirusShift[] {
  const out: MirusShift[] = [];
  const walk = (node: unknown, depth = 0): void => {
    if (depth > 8 || node == null) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    if (typeof node !== 'object') return;
    const o = node as Record<string, unknown>;
    const startsRaw =
      o.startsAt ?? o.start ?? o.from ?? o.begin ?? o.startTime ?? o.startDateTime;
    const endsRaw = o.endsAt ?? o.end ?? o.until ?? o.endTime ?? o.endDateTime;
    const nameRaw =
      o.displayName ??
      o.fullName ??
      o.employeeName ??
      o.userName ??
      (typeof o.user === 'object' && o.user
        ? ((o.user as Record<string, unknown>).fullName ??
          (o.user as Record<string, unknown>).name)
        : undefined) ??
      o.name;
    const idRaw = o.employeeId ?? o.userId ?? o.personId ?? o.id ?? nameRaw;

    if (startsRaw && endsRaw && nameRaw) {
      const startsAt = new Date(String(startsRaw));
      let endsAt = new Date(String(endsRaw));
      if (!Number.isNaN(startsAt.getTime()) && !Number.isNaN(endsAt.getTime())) {
        if (endsAt <= startsAt) {
          endsAt = new Date(endsAt.getTime() + 86400000);
        }
        const displayName = String(nameRaw).trim();
        const externalUserId = String(idRaw ?? displayName).trim();
        out.push({
          externalUserId,
          displayName: displayName,
          startsAt,
          endsAt,
          sourceId: String(o.id ?? `${externalUserId}-${startsAt.toISOString()}`),
          label:
            o.label != null
              ? String(o.label)
              : o.shortDescription != null
                ? String(o.shortDescription)
                : null,
        });
      }
    }

    for (const v of Object.values(o)) {
      if (v && typeof v === 'object') walk(v, depth + 1);
    }
  };
  walk(payload);
  void dateStr;
  return out;
}

async function tryApiPaths(
  jar: MirusCookieJar,
  origin: string,
  from: Date,
  to: Date,
  swaggerPaths: string[],
): Promise<MirusShift[]> {
  const scored = [...swaggerPaths]
    .map((p) => ({ p, score: mirusScoreShiftPath(p) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const all: MirusShift[] = [];
  const cursor = new Date(from);
  cursor.setHours(0, 0, 0, 0);
  const last = new Date(to);

  while (cursor < last) {
    const dateStr = isoDateLocal(cursor);
    for (const { p } of scored) {
      const urlPath = p
        .replace(/\{date\}/gi, dateStr)
        .replace(/\{from\}/gi, dateStr)
        .replace(/\{to\}/gi, dateStr)
        .replace(/\{startDate\}/gi, dateStr)
        .replace(/\{endDate\}/gi, dateStr);
      if (/\{[^}]+\}/.test(urlPath)) continue;
      const url = `${origin}${urlPath.startsWith('/') ? '' : '/'}${urlPath}`;
      try {
        const res = await mirusAuthenticatedFetch(jar, url, {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') ?? '';
        if (!ct.includes('json')) continue;
        const json = (await res.json()) as unknown;
        all.push(...normalizeApiShifts(json, dateStr));
      } catch {
        /* next path */
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return all;
}

/**
 * Team times are only in the expanded day list (`.row.mb-3` under the team card).
 * The logged-in user's own day card often already shows `Arbeitszeit` — that must NOT
 * count as "detail open", or we skip the avatar click and only scrape self.
 */
async function openDayDetail(page: Page): Promise<boolean> {
  const teamListOpen = async () =>
    page.evaluate(() => {
      const teamRows = document.querySelectorAll(
        '.card.card-default .row.mb-3, .card.p-4 .row.mb-3, .card .row.mb-3',
      );
      for (const row of teamRows) {
        if (/Arbeitszeit/i.test(row.textContent ?? '')) return true;
      }
      // Expanded list with people but only Absenz/Ferien still means expand worked
      if (teamRows.length > 0) return true;
      const body = document.body?.innerText || '';
      return /\bAnwesend\b/i.test(body) && /Arbeitszeit\s*\n?\s*\d{1,2}:\d{2}/.test(body);
    });

  if (await teamListOpen()) return true;

  // Prefer team strip clicks — never bare `.mud-avatar` (hits self header avatar)
  const clicked = await page.evaluate(() => {
    const candidates = [
      document.querySelector('.team-color-container'),
      document.querySelector('.bg-lightgrey.pointer'),
      document.querySelector('.card.p-4.card-default .pointer'),
      document.querySelector('.card.p-4 .team-color-container'),
      document.querySelector('.weekCalendarTableContainer'),
    ].filter(Boolean) as HTMLElement[];
    for (const el of candidates) {
      el.click();
      return true;
    }
    return false;
  });
  if (clicked) {
    await page.waitForTimeout(3500);
    if (await teamListOpen()) return true;
  }

  const avatars = page.locator('.team-color-container');
  const n = await avatars.count();
  for (let i = 0; i < Math.min(n, 5); i++) {
    await avatars.nth(i).click({ timeout: 10000, force: true }).catch(() => undefined);
    await page.waitForTimeout(3000);
    if (await teamListOpen()) return true;
  }

  await page
    .waitForFunction(
      () => {
        const teamRows = document.querySelectorAll(
          '.card.card-default .row.mb-3, .card.p-4 .row.mb-3, .card .row.mb-3',
        );
        for (const row of teamRows) {
          if (/Arbeitszeit/i.test(row.textContent ?? '')) return true;
        }
        return teamRows.length > 0;
      },
      null,
      { timeout: 15000 },
    )
    .catch(() => undefined);

  return teamListOpen();
}

async function resolveSelfPerson(page: Page, origin: string, loginHint: string): Promise<MirusSelfPerson | null> {
  // Blazor draws the header after the page has loaded.
  await page
    .waitForSelector('.userProfileMenu img', { state: 'attached', timeout: 10000 })
    .catch(() => undefined);
  const fromHeader = await page.evaluate(() => {
    const img = document.querySelector('.userProfileMenu img');
    const alt = img?.getAttribute('alt')?.trim() || '';
    const email = alt.includes('@') ? alt : '';
    return { email };
  });

  let personId: string | null = null;
  let displayName = '';

  try {
    await page.goto(`${origin}/webapp/common/settings`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForLoadState('networkidle', { timeout: 45000 }).catch(() => undefined);
    await page.waitForTimeout(2500);

    const fromSettings = await page.evaluate(() => {
      const personImg = document.querySelector(
        'img[src*="/Persons/"]',
      ) as HTMLImageElement | null;
      const uuid =
        personImg?.getAttribute('src')?.match(/\/Persons\/([0-9a-f-]{36})\//i)?.[1] ?? null;
      const alt = personImg?.getAttribute('alt')?.trim() || '';

      const body = document.body?.innerText || '';
      const lines = body
        .split(/\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      // With input fields the next line is the next label, not the value.
      const FIELD_LABEL =
        /^(vorname|nachname|name|e-?mail.*|benutzer.*|telefon.*|mobile?.*|handy.*|adresse.*|strasse.*|plz.*|ort|land|sprache.*|passwort.*|geburt.*|speichern|abbrechen)\s*[:*]?$/i;
      const valueAfter = (i: number): string => {
        const next = lines[i + 1] ?? '';
        return FIELD_LABEL.test(next) ? '' : next;
      };
      let first = '';
      let last = '';
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (/^vorname$/i.test(l)) first = valueAfter(i);
        if (/^nachname$/i.test(l)) last = valueAfter(i);
        if (/^name$/i.test(l) && !first) first = valueAfter(i);
      }

      const inputs = [...document.querySelectorAll('input, textarea')];
      const byLabel = (re: RegExp): string => {
        for (const el of inputs) {
          const id = el.getAttribute('id') || '';
          const name = el.getAttribute('name') || '';
          const aria = el.getAttribute('aria-label') || '';
          const placeholder = el.getAttribute('placeholder') || '';
          const label = [...((el as HTMLInputElement).labels ?? [])]
            .map((l) => l.textContent ?? '')
            .join(' ');
          const hay = `${id} ${name} ${aria} ${placeholder} ${label}`;
          if (!re.test(hay)) continue;
          const v = (el as HTMLInputElement).value?.trim();
          if (v) return v;
        }
        return '';
      };
      if (!first) first = byLabel(/first|vorname|given/i);
      if (!last) last = byLabel(/last|nachname|family|surname/i);

      const composed = [first, last].filter(Boolean).join(' ').trim();
      const name =
        (alt && alt.length > 2 && !alt.includes('@') ? alt : '') ||
        composed ||
        '';

      return { uuid, name };
    });

    personId = fromSettings.uuid;
    displayName = fromSettings.name;
  } catch (err) {
    logger.warn(`Mirus settings probe failed: ${(err as Error).message}`);
  }

  const email = fromHeader.email || (loginHint.includes('@') ? loginHint.trim() : '');
  if (!displayName) {
    displayName = email || loginHint.trim() || 'Mirus-Konto (eigene Schicht)';
  }
  const login = loginHint.trim().toLowerCase();
  if (!login) return null;

  const aliases = [
    ...new Set([personId, email, login].filter((v): v is string => !!v).map((v) => v.toLowerCase())),
  ];
  logger.log(`Mirus self person: ${displayName} (${aliases.join(', ')})`);
  return { externalUserId: mirusLoginAccountId(login), displayName, aliases };
}

async function scrapeDay(
  page: Page,
  origin: string,
  dateStr: string,
  selfPerson: MirusSelfPerson | null,
): Promise<MirusShift[]> {
  const url = `${origin}/webapp/shifts/shift/${dateStr}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => undefined);
  // Blazor needs time to render the avatar strip / own day card
  await page
    .waitForSelector('.team-color-container, .card.card-default', { timeout: 15000 })
    .catch(() => undefined);
  await page.waitForTimeout(2000);

  if (page.url().includes('/Account/Login')) {
    throw new Error('Mirus session expired while opening shift plan');
  }

  // Own shift first: opening the team list can remove the own day card from the page.
  const ownRows = await page.evaluate(scrapeShiftsInBrowser, {
    dateStr,
    selfPerson,
    scope: 'own' as const,
  });

  const opened = await openDayDetail(page);
  if (!opened) {
    logger.warn(
      `Mirus day ${dateStr}: team day list not opened (self Arbeitszeit alone is not enough)`,
    );
  } else {
    await page.waitForTimeout(1500);
  }

  const listed = await page.evaluate(scrapeShiftsInBrowser, {
    dateStr,
    selfPerson,
    scope: ownRows.length > 0 ? ('team' as const) : ('all' as const),
  });
  const rows = [...ownRows, ...listed];
  const selfCount = rows.filter((r) => r.externalUserId === selfPerson?.externalUserId).length;
  logger.log(
    `Mirus ${dateStr}: scraped ${rows.length} (self=${selfCount}, team=${rows.length - selfCount}, expanded=${opened})`,
  );

  return rows.map((r) => ({
    externalUserId: r.externalUserId,
    displayName: r.displayName,
    startsAt: new Date(r.startsAt),
    endsAt: new Date(r.endsAt),
    sourceId: r.sourceId,
    label: r.label,
    note: r.note,
  }));
}

async function playwrightScrapeWithSession(
  baseUrl: string,
  jar: MirusCookieJar,
  from: Date,
  to: Date,
  loginHint: string,
): Promise<{ shifts: MirusShift[]; selfPerson: MirusSelfPerson | null }> {
  const origin = baseUrl.replace(/\/+$/, '');
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
    const context = await browser.newContext({
      userAgent: BROWSER_UA,
      locale: 'de-CH',
      timezoneId: 'Europe/Zurich',
    });
    const host = new URL(origin).hostname;
    await context.addCookies(
      jar.toJSON().map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain || host,
        path: c.path || '/',
        secure: true,
        httpOnly: /^mirusWeb$/i.test(c.name) || /Antiforgery|ARRAffinity/i.test(c.name),
      })),
    );

    const page = await context.newPage();

    await page.goto(`${origin}/webapp/Home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (page.url().includes('/Account/Login') || (await page.locator('#password').count()) > 0) {
      throw new Error('Mirus session cookie rejected — re-save credentials and sync again');
    }

    const selfPerson = await resolveSelfPerson(page, origin, loginHint);

    const all: MirusShift[] = [];
    const cursor = new Date(from);
    cursor.setHours(0, 0, 0, 0);
    const last = new Date(to);

    while (cursor < last) {
      const dateStr = isoDateLocal(cursor);
      try {
        const dayShifts = await scrapeDay(page, origin, dateStr, selfPerson);
        all.push(...dayShifts);
      } catch (err) {
        logger.warn(`Mirus ${dateStr} scrape failed: ${(err as Error).message}`);
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    return { shifts: dedupeShifts(all), selfPerson };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}

function dedupeShifts(shifts: MirusShift[]): MirusShift[] {
  const seen = new Set<string>();
  const out: MirusShift[] = [];
  for (const s of shifts) {
    const key = `${s.externalUserId}|${s.startsAt.toISOString()}|${s.endsAt.toISOString()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

export type MirusSyncOpts = {
  baseUrl: string;
  username: string;
  password: string;
  windowDays: number;
  session: MirusSessionStored | null;
};

export type MirusSyncResult = {
  shifts: MirusShift[];
  session: MirusSessionStored;
  /** Logged-in Mirus account (own day card) — always upsert into employee map. */
  selfPerson: MirusSelfPerson | null;
};

export async function syncMirusShifts(opts: MirusSyncOpts): Promise<MirusSyncResult> {
  const origin = opts.baseUrl.replace(/\/+$/, '');
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const to = addDaysLocal(from, opts.windowDays);

  let jar: MirusCookieJar;
  const sessionFresh =
    opts.session?.savedAt &&
    Date.now() - new Date(opts.session.savedAt).getTime() < 8 * 3600_000;

  if (sessionFresh && opts.session?.cookies?.length) {
    jar = MirusCookieJar.fromJSON(opts.session.cookies);
    if (!jar.hasAuthCookie()) {
      jar = await mirusLogin(origin, opts.username, opts.password);
      logger.log('Mirus HTTP login ok (stale session replaced)');
    } else {
      logger.log('Mirus reusing stored HTTP session');
    }
  } else {
    jar = await mirusLogin(origin, opts.username, opts.password);
    logger.log('Mirus HTTP login ok');
  }

  let shifts: MirusShift[] = [];
  let selfPerson: MirusSelfPerson | null = null;

  const swagger = await mirusFetchSwagger(jar, origin).catch(() => null);
  let apiShifts: MirusShift[] = [];
  if (swagger?.paths.length) {
    apiShifts = dedupeShifts(await tryApiPaths(jar, origin, from, to, swagger.paths));
    if (apiShifts.length) {
      logger.log(`Mirus API paths returned ${apiShifts.length} candidate shifts`);
    }
  }

  // Dienstplan is Blazor UI — Playwright is the reliable source. Prefer it whenever
  // it finds Arbeitszeit rows; only fall back to API JSON if the DOM scrape is empty.
  const scraped = await playwrightScrapeWithSession(origin, jar, from, to, opts.username);
  selfPerson = scraped.selfPerson;
  shifts = scraped.shifts.length > 0 ? scraped.shifts : apiShifts;

  if (shifts.length === 0 && !selfPerson) {
    throw new Error(
      'Mirus sync found no shifts — login worked, but no Arbeitszeit rows were found on the Dienstplan',
    );
  }

  return {
    shifts,
    selfPerson,
    session: {
      cookies: jar.toJSON(),
      savedAt: new Date().toISOString(),
    },
  };
}

export { normalizeApiShifts, dedupeShifts };
