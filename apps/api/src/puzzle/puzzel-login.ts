/**
 * Logs in to Puzzel with Chromium (Puzzel login, Radisson ADFS / Entra,
 * password, TOTP) and returns the cookies of the Puzzel app. Everything
 * after the login uses plain HTTP with these cookies.
 *
 * Credentials and one-time codes are never logged; progress messages only
 * name the step and the host.
 */
import { chromium, type Locator, type Page } from 'playwright';
import { generateSync } from 'otplib';

export type PuzzelLoginInput = {
  baseUrl: string;
  ticketsPath: string;
  email: string;
  password: string;
  totpSecret?: string;
  headless: boolean;
  progress?: (message: string) => void;
};

export type PuzzelCookie = {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'Strict' | 'Lax' | 'None';
};

export const PUZZEL_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const LOGIN_URL_PATTERNS = [
  /\/Account\/Login/i,
  /\/adfs\/ls/i,
  /\/connect\/authorize/i,
  /login\.microsoftonline\.com/i,
  /login\.microsoft\.com/i,
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** Host and path only, so tokens in query strings never reach a log. */
function where(page: Page): string {
  try {
    const u = new URL(page.url());
    return `${u.hostname}${u.pathname}`;
  } catch {
    return '(unbekannt)';
  }
}

/** Waits until the element is there (isVisible answers at once, and a slow page then looks like one without the field). */
function appears(loc: Locator, timeout: number): Promise<boolean> {
  return loc.waitFor({ state: 'visible', timeout }).then(
    () => true,
    () => false,
  );
}

async function loginRequired(page: Page): Promise<boolean> {
  if (LOGIN_URL_PATTERNS.some((re) => re.test(page.url()))) return true;
  return appears(
    page
      .locator(
        '#Input_Username:visible, #Input_Password:visible, #userNameInput:visible, #passwordInput:visible, input#i0116:visible, input#i0118:visible',
      )
      .first(),
    800,
  );
}

/** Login pages change; try the known submit controls one after another. */
async function clickSubmit(page: Page, step: string, prepend: Locator[] = []): Promise<void> {
  const candidates: Locator[] = [
    ...prepend,
    page.locator('form#mainForm button.submit-button'),
    page.locator('button.submit-button'),
    page.locator('#idSIButton9'),
    page.locator('input.win-button.button_primary[type="submit"]'),
    page.locator('input#submitButton'),
    page.getByRole('button', { name: /^next$/i }),
    page.getByRole('button', { name: /^weiter$/i }),
    page.getByRole('button', { name: /^continue$/i }),
    page.getByRole('button', { name: /sign in|log in|anmelden|einloggen|absenden/i }),
    page.locator('form button[type="submit"]'),
    page.locator('button[type="submit"]'),
    page.locator('input[type="submit"]'),
  ];
  for (const loc of candidates) {
    const el = loc.first();
    try {
      await el.waitFor({ state: 'visible', timeout: 2000 });
      await el.click({ timeout: 8000 });
      return;
    } catch {
      continue;
    }
  }
  throw new Error(`${step}: kein Weiter-Knopf gefunden (${where(page)})`);
}

const USER_FIELDS = '#Input_Username, input[name="Input.Username"], #userNameInput, input[name="UserName"], input[placeholder="someone@example.com"]';
const PASSWORD_FIELDS = '#Input_Password, input[name="Input.Password"], #passwordInput, input#password, input[type="password"]';
// Never a user name field: the code would be typed into it.
const CODE_FIELDS = `:is(#challengeQuestionInput, input[autocomplete="one-time-code"], input[name*="otp" i], input[name*="code" i], input[placeholder*="code" i], input[type="tel"], input[type="text"]):not(${USER_FIELDS})`;
/** The first of these to appear says which step the page is at. */
const KNOWN_FIELDS_MS = 15_000;

async function runLoginSteps(page: Page, input: PuzzelLoginInput) {
  const progress = (m: string) => input.progress?.(m);

  const userField = page.locator(USER_FIELDS).first();
  const passField = page.locator(PASSWORD_FIELDS).first();
  const codeField = page.locator(CODE_FIELDS).first();
  await appears(page.locator(`:is(${USER_FIELDS}, ${PASSWORD_FIELDS}):visible, ${CODE_FIELDS}:visible, #idSIButton9:visible`).first(), KNOWN_FIELDS_MS);
  if (await userField.isVisible().catch(() => false)) {
    progress('Login 1/4: E-Mail');
    await userField.fill(input.email);
    await clickSubmit(page, 'Login 1/4');
    await sleep(1200);
  }

  const adfsUserField = page
    .locator('#userNameInput, input[name="UserName"], input[placeholder="someone@example.com"]')
    .first();
  if (await adfsUserField.isVisible().catch(() => false)) {
    progress('Login 2/4: E-Mail bei der Anmeldestelle');
    await adfsUserField.fill(input.email);
  }

  // Neither the password nor the code field yet: the page is still on its way.
  await appears(page.locator(`:is(${PASSWORD_FIELDS}):visible, ${CODE_FIELDS}:visible`).first(), KNOWN_FIELDS_MS);
  if (await passField.isVisible().catch(() => false)) {
    progress('Login 3/4: Passwort');
    await passField.fill(input.password);
    await clickSubmit(page, 'Login 3/4');
    await sleep(2000);
  }

  // Not once Puzzel itself is open: its search field is no code field.
  const arrived = hostOf(page.url()) === hostOf(input.baseUrl) && !(await loginRequired(page));
  if (input.totpSecret && !arrived && (await appears(codeField, 6000))) {
    progress('Login 4/4: 2FA-Code');
    const code = generateSync({ secret: input.totpSecret.replace(/\s+/g, '').toUpperCase() });
    await codeField.fill(code);
    await clickSubmit(page, 'Login 4/4', [page.getByRole('button', { name: /verify|bestätigen|abschließen/i })]);
    await sleep(2500);
  }

  // Microsoft "Stay signed in?" prompt
  const staySignedIn = page.locator('#idSIButton9, #KmsiCheckboxField').first();
  if (/login\.microsoft/i.test(page.url()) && (await appears(staySignedIn, 1500))) {
    await page.locator('#idSIButton9').first().click({ timeout: 5000 }).catch(() => undefined);
    await sleep(1500);
  }
}

/** Log in and return the Puzzel app cookies. Throws when the login fails. */
export async function puzzelBrowserLogin(input: PuzzelLoginInput): Promise<PuzzelCookie[]> {
  const base = input.baseUrl.replace(/\/+$/, '');
  const target = `${base}${input.ticketsPath}`;
  const appHost = hostOf(base);
  const browser = await chromium.launch({ headless: input.headless });
  try {
    const context = await browser.newContext({ userAgent: PUZZEL_USER_AGENT, locale: 'de-CH' });
    const page = await context.newPage();
    input.progress?.(`Öffne ${appHost}`);
    await page.goto(target, { timeout: 120_000, waitUntil: 'domcontentloaded' });

    for (let round = 0; round < 3 && (await loginRequired(page)); round++) {
      await runLoginSteps(page, input);
      await page.waitForLoadState('domcontentloaded').catch(() => undefined);
      await sleep(800);
    }

    if (hostOf(page.url()) !== appHost || !page.url().startsWith(target)) {
      await page.goto(target, { timeout: 120_000, waitUntil: 'domcontentloaded' });
    }
    if (await loginRequired(page)) {
      throw new Error(`Puzzel-Login fehlgeschlagen: Anmeldeseite bleibt offen (${where(page)})`);
    }
    if (hostOf(page.url()) !== appHost) {
      throw new Error(`Puzzel-Login fehlgeschlagen: falsche Seite nach dem Login (${where(page)})`);
    }
    const csrf = await page.locator('meta[name="csrf-token"]').getAttribute('content', { timeout: 10_000 }).catch(() => null);
    if (!csrf) {
      throw new Error(`Puzzel-Login fehlgeschlagen: Ticketseite nicht geladen (${where(page)})`);
    }
    const cookies = (await context.cookies(base)) as PuzzelCookie[];
    if (!cookies.length) throw new Error('Puzzel-Login fehlgeschlagen: keine Cookies erhalten');
    input.progress?.(`Angemeldet bei ${appHost}`);
    return cookies;
  } finally {
    await browser.close().catch(() => undefined);
  }
}
