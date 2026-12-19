import { io, Socket } from 'socket.io-client';
import { API_BASE, getTokens, refreshAccess } from './api';

const apiOrigin = API_BASE.replace(/\/api\/v1\/?$/, '');

/** Waiting time before the next attempt after the server refused or cut the connection. */
const RETRY_FIRST_MS = 1_000;
const RETRY_MAX_MS = 60_000;

/** One connection per tab. It stays the same object, so listeners survive token refreshes. */
let socket: Socket | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = RETRY_FIRST_MS;
/** Token of the last attempt, to see whether another tab or request has refreshed it since. */
let lastToken: string | null = null;

function stopRetry() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
}

/**
 * The server only accepts signed-in people, and an access token lasts 15 minutes.
 * socket.io reconnects by itself after a network drop, but not after a refusal:
 * then get a new token when the old one is no longer good, and try again.
 */
function retryLater(s: Socket, refusal: string) {
  if (retryTimer || !getTokens().access) return;
  const delay = retryDelay;
  retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
  retryTimer = setTimeout(async () => {
    if (refusal === 'unauthorized' && getTokens().access === lastToken) await refreshAccess();
    retryTimer = null;
    if (getTokens().access && !s.connected) s.connect();
  }, delay);
}

function createSocket(): Socket {
  const s = io(`${apiOrigin}/operations`, {
    transports: ['websocket'],
    autoConnect: false,
    // Asked on every (re)connect, so a reconnect never uses an old token.
    auth: (cb) => {
      lastToken = getTokens().access;
      cb({ token: lastToken ?? '' });
    },
  });
  s.on('connect', () => {
    stopRetry();
    retryDelay = RETRY_FIRST_MS;
  });
  s.on('connect_error', (err) => {
    // active = socket.io retries by itself (server not reachable).
    if (!s.active) retryLater(s, err.message);
  });
  s.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') retryLater(s, 'unauthorized');
  });
  return s;
}

/** The live connection of this tab, or null while nobody is signed in. */
export function getSocket(accessToken: string | null): Socket | null {
  if (typeof window === 'undefined') return null;
  if (!accessToken) return null;
  socket ??= createSocket();
  if (!socket.connected && !socket.active && !retryTimer) socket.connect();
  return socket;
}

/** On logout. The next getSocket() connects again as whoever is signed in then. */
export function disconnectSocket() {
  stopRetry();
  retryDelay = RETRY_FIRST_MS;
  socket?.disconnect();
}
