import type { DirectChatUnreadDto } from '@housekeeping/shared';
import { type DirectShown, onDirectShown } from '../lib/direct-messages';
import { personMark } from '../lib/person-mark';
import {
  PANEL_MESSAGE,
  SIDEBAR_BORDER,
  SIDEBAR_COLOR,
  STORAGE_KEYS,
  storageGetBoolean,
} from '../lib/storage';
import {
  getMessages,
  interpolate,
  loadExtensionLocale,
  watchExtensionLocale,
  type ExtensionMessages,
} from '../i18n';

let msgs: ExtensionMessages = getMessages('de');

const TOAST_HOST_ID = 'prize-panel-chat-toast';
const TOAST_STYLE_ID = 'prize-panel-chat-toast-style';
const POLL_MS = 8_000;
const AUTO_DISMISS_MS = 7_000;

type LatestChatResult = {
  ok: boolean;
  meId?: string | null;
  msg?: { id: string; body: string; author?: { id?: string; name?: string } } | null;
  direct?: DirectChatUnreadDto;
};

function isWebsiteChatPath(pathname: string): boolean {
  // App routes: /r/chat, /r/m/chat, /s/chat, /s/m/chat, /h/chat, /t/chat
  return /\/(?:r|s|h|t)(?:\/m)?\/chat(?:\/|$)/.test(pathname);
}

/** Reception web app already shows Socket.IO chat toasts — avoid a second popup. */
function isReceptionWebAppPath(pathname: string): boolean {
  return pathname === '/r' || pathname.startsWith('/r/');
}

/** The whole website announces private messages itself. */
function isPrizeBernSite(hostname: string): boolean {
  return /(^|\.)prizebern\.com$/i.test(hostname);
}

function previewBody(body: string, max = 72): string {
  const trimmed = body.replace(/\s+/g, ' ').trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

function ensureToastStyles() {
  if (document.getElementById(TOAST_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = TOAST_STYLE_ID;
  style.textContent = `
    @keyframes prize-chat-toast-in {
      from { opacity: 0; transform: translateY(8px) scale(.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes prize-chat-toast-out {
      from { opacity: 1; transform: translateY(0) scale(1); }
      to { opacity: 0; transform: translateY(6px) scale(.98); }
    }
    #${TOAST_HOST_ID}{
      box-sizing:border-box;
      position:fixed;left:16px;bottom:16px;z-index:2147483647;
      width:min(320px,calc(100vw - 32px));
      display:flex;align-items:flex-start;gap:10px;
      padding:12px;
      border-radius:14px;
      background:${SIDEBAR_COLOR};
      color:#E8EDF4;
      border:1px solid ${SIDEBAR_BORDER};
      box-shadow:0 10px 28px rgba(15,23,42,.22), 0 2px 6px rgba(15,23,42,.14);
      font-family:system-ui,-apple-system,"Segoe UI",sans-serif;
      font-size:13px;line-height:1.4;
      cursor:pointer;
      pointer-events:auto;
      animation:prize-chat-toast-in .28s cubic-bezier(.22,1,.36,1) both;
    }
    #${TOAST_HOST_ID} *{box-sizing:border-box;}
    #${TOAST_HOST_ID}.prize-chat-toast-leave{
      animation:prize-chat-toast-out .22s ease forwards;
    }
    @media (prefers-reduced-motion:reduce){
      #${TOAST_HOST_ID},#${TOAST_HOST_ID}.prize-chat-toast-leave{animation-name:none;}
    }
    #${TOAST_HOST_ID} .pb-ct-logo{
      width:28px;height:28px;flex-shrink:0;object-fit:contain;
      filter:brightness(0) invert(1);opacity:.9;margin-top:1px;
    }
    #${TOAST_HOST_ID} .pb-ct-avatar{
      width:28px;height:28px;flex-shrink:0;margin-top:1px;
      display:flex;align-items:center;justify-content:center;
      border-radius:999px;
      font-size:11px;font-weight:600;letter-spacing:.02em;line-height:1;
      user-select:none;
    }
    #${TOAST_HOST_ID} .pb-ct-body{min-width:0;flex:1;padding-top:1px;}
    #${TOAST_HOST_ID} .pb-ct-eyebrow{
      font-size:10px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;
      color:#7C8BA1;margin-bottom:2px;
    }
    #${TOAST_HOST_ID} .pb-ct-title{
      font-weight:600;color:#E8EDF4;margin-bottom:2px;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    }
    #${TOAST_HOST_ID} .pb-ct-title-sub{font-weight:400;color:#94A3B8;}
    #${TOAST_HOST_ID} .pb-ct-preview{
      color:#94A3B8;word-break:break-word;font-size:12px;line-height:1.45;
    }
    #${TOAST_HOST_ID} .pb-ct-close{
      appearance:none;border:none;background:transparent;color:#7C8BA1;
      cursor:pointer;flex-shrink:0;margin:-2px -2px 0 0;padding:0;
      width:24px;height:24px;border-radius:7px;
      display:flex;align-items:center;justify-content:center;
      transition:background-color .15s,color .15s;
    }
    #${TOAST_HOST_ID} .pb-ct-close svg{
      width:12px;height:12px;display:block;
      fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;
    }
    #${TOAST_HOST_ID} .pb-ct-close:hover{color:#E8EDF4;background:rgba(255,255,255,.06);}
    #${TOAST_HOST_ID} .pb-ct-close:focus-visible{outline:2px solid #3B6FA0;outline-offset:1px;}
  `;
  document.documentElement.appendChild(style);
}

let dismissTimer: number | null = null;

function dismissToast(animated = true) {
  const el = document.getElementById(TOAST_HOST_ID);
  if (!el) return;
  if (dismissTimer) {
    window.clearTimeout(dismissTimer);
    dismissTimer = null;
  }
  if (!animated) {
    el.remove();
    return;
  }
  el.classList.add('prize-chat-toast-leave');
  window.setTimeout(() => el.remove(), 220);
}

function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.1, now + 0.02);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    master.connect(ctx.destination);

    const tone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.9, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    tone(784, now, 0.14);
    tone(1046.5, now + 0.12, 0.22);

    window.setTimeout(() => {
      void ctx.close();
    }, 600);
  } catch {
    // Autoplay policies / missing AudioContext — ignore
  }
}

type Toast = {
  /** Null = no name known: logo + "Neue Nachricht von Team". */
  authorName: string | null;
  /** Grey after the name: which chat it is about. */
  place?: string;
  text: string;
  onClick?: () => void;
};

function showChatToast({ authorName, place, text: line, onClick }: Toast) {
  ensureToastStyles();
  dismissToast(false);

  const el = document.createElement('div');
  el.id = TOAST_HOST_ID;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  let mark: HTMLElement;
  if (authorName) {
    mark = document.createElement('div');
    mark.className = 'pb-ct-avatar';
    mark.setAttribute('aria-hidden', 'true');
    const { initials, background, color } = personMark(authorName);
    mark.textContent = initials;
    Object.assign(mark.style, { background, color });
  } else {
    const logo = document.createElement('img');
    logo.className = 'pb-ct-logo';
    logo.alt = '';
    logo.src = chrome.runtime.getURL('PrizeByRadisson.png');
    mark = logo;
  }

  const text = document.createElement('div');
  text.className = 'pb-ct-body';
  text.innerHTML =
    (authorName ? '' : `<div class="pb-ct-eyebrow"></div>`) +
    `<div class="pb-ct-title"></div>` +
    `<div class="pb-ct-preview"></div>`;
  const eyebrowEl = text.querySelector<HTMLElement>('.pb-ct-eyebrow');
  const titleEl = text.querySelector('.pb-ct-title') as HTMLElement;
  const previewEl = text.querySelector('.pb-ct-preview') as HTMLElement;
  if (eyebrowEl) eyebrowEl.textContent = msgs.toast.eyebrow;
  if (authorName) {
    const nameEl = document.createElement('span');
    nameEl.textContent = authorName;
    titleEl.append(nameEl);
    if (place) {
      const subEl = document.createElement('span');
      subEl.className = 'pb-ct-title-sub';
      subEl.textContent = ` · ${place}`;
      titleEl.append(subEl);
    }
    titleEl.title = authorName;
  } else {
    titleEl.textContent = interpolate(msgs.toast.newMessageFrom, { author: 'Team' });
  }
  previewEl.textContent = previewBody(line);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'pb-ct-close';
  close.setAttribute('aria-label', msgs.toast.close);
  close.title = msgs.toast.close;
  close.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  close.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissToast(true);
  });

  el.addEventListener('click', () => {
    dismissToast(true);
    onClick?.();
  });

  el.appendChild(mark);
  el.appendChild(text);
  el.appendChild(close);
  document.documentElement.appendChild(el);

  playNotificationSound();

  dismissTimer = window.setTimeout(() => {
    dismissToast(true);
  }, AUTO_DISMISS_MS);
}

function askLatestChat(): Promise<LatestChatResult> {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type: PANEL_MESSAGE.latestChat }, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false });
          return;
        }
        resolve((res as LatestChatResult) ?? { ok: false });
      });
    } catch {
      resolve({ ok: false });
    }
  });
}

type Watcher = {
  getPanelChatOpen: () => boolean;
  /** Right after a toast for a new team message appears. */
  onTeamToast: () => void;
  /** Whether private messages wait that are not muted; asked again with every look at the server. */
  onDirectWaiting: (waiting: boolean) => void;
  openDirect: (personId: string) => void;
};

export function startChatAlertWatcher({ getPanelChatOpen, onTeamToast, onDirectWaiting, openDirect }: Watcher) {
  let stopped = false;
  /** Time of the newest private message known here; null until the first look. */
  let lastDirectAt: string | null = null;
  let directShown: DirectShown = null;
  /** In-memory per tab so every window can toast independently. */
  let lastSeenId: string | null = null;
  let notificationsEnabled = true;

  void loadExtensionLocale().then((locale) => {
    msgs = getMessages(locale);
  });
  const unwatchLocale = watchExtensionLocale((locale) => {
    msgs = getMessages(locale);
  });

  void storageGetBoolean(STORAGE_KEYS.chatNotificationsEnabled, true).then((v) => {
    notificationsEnabled = v;
  });

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[STORAGE_KEYS.chatNotificationsEnabled]) {
        const next = changes[STORAGE_KEYS.chatNotificationsEnabled].newValue;
        notificationsEnabled = next === undefined ? true : Boolean(next);
        if (!notificationsEnabled) {
          dismissToast(false);
          onDirectWaiting(false);
        }
      }
    });
  } catch {
    // ignore
  }

  onDirectShown((shown) => {
    directShown = shown;
  });

  const lookAtDirect = ({ latest }: DirectChatUnreadDto) => {
    onDirectWaiting(!!latest);
    const before = lastDirectAt;
    lastDirectAt = latest && latest.createdAt > (before ?? '') ? latest.createdAt : (before ?? '');
    // Older messages show up again as the newest unread one once a later one has been read.
    if (!latest || before === null || latest.createdAt <= before) return;
    // The list and the open chat show it themselves.
    if (directShown && (directShown.personId ?? latest.person.id) === latest.person.id) return;
    if (isPrizeBernSite(window.location.hostname)) return;
    showChatToast({
      authorName: latest.person.name,
      // Never the text: at the desk others look at the same screen.
      text: msgs.direct.newMessage,
      onClick: () => openDirect(latest.person.id),
    });
  };

  const lookAtTeam = ({ msg, meId }: LatestChatResult) => {
    if (!msg?.id) return;

    if (lastSeenId === null) {
      lastSeenId = msg.id;
      return;
    }
    if (msg.id === lastSeenId) return;
    lastSeenId = msg.id;

    if (msg.author?.id && meId && msg.author.id === meId) return;
    if (getPanelChatOpen()) return;
    if (isWebsiteChatPath(window.location.pathname)) return;
    if (isReceptionWebAppPath(window.location.pathname)) return;

    showChatToast({
      authorName: msg.author?.name?.trim() || null,
      place: msgs.nav.chatTitle,
      text: msg.body ?? '',
    });
    onTeamToast();
  };

  const tick = async () => {
    if (stopped) return;
    try {
      if (!notificationsEnabled) return;

      const result = await askLatestChat();
      if (!result.ok) {
        // Signed out, or the server cannot be reached.
        onDirectWaiting(false);
        return;
      }
      lookAtTeam(result);
      if (result.direct) lookAtDirect(result.direct);
    } catch {
      // Ignore network / auth errors — next poll retries.
    }
  };

  void tick();
  const intervalId = window.setInterval(() => {
    void tick();
  }, POLL_MS);

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    unwatchLocale();
    dismissToast(false);
  };
}
