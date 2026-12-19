const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

export type MeRole = {
  id: string;
  name: string;
  color: string;
  position: number;
};

export type Me = {
  id: string;
  email: string;
  role: string;
  name: string;
  phone?: string | null;
  titlePrefix?: string | null;
  /** Optional chat-only display override; null/undefined → fall back to titlePrefix. */
  chatTitlePrefix?: string | null;
  preferredLocale?: string;
  /** Short-lived presigned GET URL for the user's profile picture, or null. */
  avatarUrl?: string | null;
  /** Effective permission codes (assigned roles ∪ individual grants; ADMIN has all). */
  permissions?: string[];
  /** Discord-style custom roles assigned to this user, sorted top to bottom. */
  roles?: MeRole[];
};

export function getTokens() {
  if (typeof window === 'undefined') return { access: null as string | null, refresh: null as string | null };
  return {
    access: localStorage.getItem('accessToken'),
    refresh: localStorage.getItem('refreshToken'),
  };
}

export function setTokens(access: string, refresh: string) {
  localStorage.setItem('accessToken', access);
  localStorage.setItem('refreshToken', refresh);
}

export function clearTokens() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
}

/**
 * Logs this device out: forgets the tokens and tells the server, which ends the
 * session (shown as "abgemeldet" in the activity log). Never blocks the UI.
 */
export function logoutRequest() {
  const { refresh } = getTokens();
  clearTokens();
  if (!refresh) return;
  void fetch(`${API_BASE}/auth/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: refresh }),
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * In-flight refresh promise, shared across the whole app so that concurrent
 * 401s only trigger one POST /auth/refresh. Without this, two parallel API
 * calls race on the same refresh token: the server invalidates the token after
 * the first request consumes it, so the second one sees 401 and the user gets
 * unceremoniously logged out.
 */
let refreshInFlight: Promise<string | null> | null = null;

export async function refreshAccess(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const { refresh } = getTokens();
    if (!refresh) return null;
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { accessToken: string; refreshToken: string };
      setTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      // Always reset so the next 401 (e.g. after a true session expiry) can try again.
      // Tiny delay so any pending callers grab the cached promise first.
      setTimeout(() => {
        refreshInFlight = null;
      }, 50);
    }
  })();
  return refreshInFlight;
}

export async function api<T>(
  path: string,
  init: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> {
  const { skipAuth, ...rest } = init;
  let access = getTokens().access;
  const headers = new Headers(rest.headers);
  if (!skipAuth && access) {
    headers.set('Authorization', `Bearer ${access}`);
  }
  if (!headers.has('Content-Type') && rest.body && typeof rest.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  let res = await fetch(`${API_BASE}${path}`, { ...rest, headers });
  if (res.status === 401 && !skipAuth) {
    access = await refreshAccess();
    if (access) {
      headers.set('Authorization', `Bearer ${access}`);
      res = await fetch(`${API_BASE}${path}`, { ...rest, headers });
    }
  }
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** NDJSON stream from POST (one JSON object per line). */
export type EmmaOpenFolioStreamLine =
  | { type: 'step'; step: string; message: string }
  | {
      type: 'done';
      ok: true;
      url: string;
      title: string;
      durationMs: number;
      invoicePdfFileName?: string;
      invoicePdfBase64?: string;
    }
  | { type: 'error'; message: string };

/**
 * POST and consume `application/x-ndjson` line streams.
 * Reuses the same 401 → refresh behaviour as {@link api}.
 */
export async function postNdjsonStream(
  path: string,
  body: unknown,
  onLine: (line: EmmaOpenFolioStreamLine) => void,
): Promise<void> {
  const postOnce = async (access: string | null): Promise<Response> => {
    const headers = new Headers();
    headers.set('Content-Type', 'application/json');
    if (access) headers.set('Authorization', `Bearer ${access}`);
    return fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  };

  let access = getTokens().access;
  let res = await postOnce(access);
  if (res.status === 401 && access) {
    access = await refreshAccess();
    if (access) res = await postOnce(access);
  }
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || res.statusText);
  }

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Kein Response-Stream');

  const decoder = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split('\n');
    buf = parts.pop() ?? '';
    for (const line of parts) {
      if (!line.trim()) continue;
      onLine(JSON.parse(line) as EmmaOpenFolioStreamLine);
    }
  }
  if (buf.trim()) {
    onLine(JSON.parse(buf) as EmmaOpenFolioStreamLine);
  }
}

/**
 * Like {@link api}, but returns the raw Response (for binary bodies and
 * response headers). Throws with the body text when the status is not ok.
 */
export async function apiResponse(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  const send = (access: string | null) => {
    if (access) headers.set('Authorization', `Bearer ${access}`);
    return fetch(`${API_BASE}${path}`, { ...init, headers });
  };
  let res = await send(getTokens().access);
  if (res.status === 401) {
    const access = await refreshAccess();
    if (access) res = await send(access);
  }
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || res.statusText);
  }
  return res;
}

/** Authenticated file download (PDF and other attachments). */
export async function downloadApiFile(path: string, filename: string): Promise<void> {
  const fetchOnce = async (access: string | null) => {
    const headers = new Headers();
    if (access) headers.set('Authorization', `Bearer ${access}`);
    return fetch(`${API_BASE}${path}`, { headers });
  };
  let access = getTokens().access;
  let res = await fetchOnce(access);
  if (res.status === 401) {
    access = await refreshAccess();
    if (access) res = await fetchOnce(access);
  }
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || res.statusText);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const headerName = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '');
  anchor.href = url;
  anchor.download = headerName?.[1] || filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function loginRequest(email: string, password: string) {
  const data = await api<{
    accessToken: string;
    refreshToken: string;
    user: Me;
  }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    skipAuth: true,
  });
  setTokens(data.accessToken, data.refreshToken);
  return data;
}

export { API_BASE };
