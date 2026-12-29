import {
  PANEL_MAX_HEIGHT_PX,
  PANEL_MESSAGE,
  PANEL_WIDTH_PX,
  STORAGE_KEYS,
  storageGetBoolean,
  storageSet,
} from '../lib/storage';
import { openChatInPanel } from '../lib/direct-messages';
import { CHROME, PINK, loadTheme, watchTheme, type Theme } from '../lib/theme';
import { getMessages, loadExtensionLocale, watchExtensionLocale, type ExtensionMessages } from '../i18n';
import { startEmmaDisplay } from '../lib/emma-display';
import { isEmmaPage } from '../lib/emma-page';
import { startBookingReviewReplyWatcher } from './booking-review-reply';
import { startChatAlertWatcher } from './chat-alert';
import { startEmmaBernTicketWatcher } from './emma-bernticket';
import { startEmmaBernTicketListWatcher } from './emma-bernticket-list';
import { startEmmaFolioChargesWatcher } from './emma-folio-charges';
import { startEmmaHrsAddressWatcher } from './emma-hrs-address';
import { startEmmaPrintWatcher } from './emma-print';
import { startEmmaRoomSuggestWatcher } from './emma-room-suggest';
import { showPhotoFrame } from './photo-frame';

const HOST_ID = 'prize-panel-host';
const TAB_DOT_ID = 'prize-panel-tab-dot';

/* Frame of the panel and its button. */
const SHELL_RADIUS = '16px 0 0 16px';
const TAB_RADIUS = '13px 0 0 13px';
const TAB_W_PX = 36;
const TAB_H_PX = 66;

let injectMsgs: ExtensionMessages = getMessages('de');
let theme: Theme = 'dark';
/** New team-chat message toasted while the panel was collapsed; cleared when the panel opens. */
let teamUnread = false;
/** Private messages wait to be read. */
let directWaiting = false;

/** Only the sign: the whole logo cannot be read at this size. */
function logoImgHtml() {
  const url = chrome.runtime.getURL('prize-sign.png');
  return `<img src="${url}" alt="" style="width:19px;height:auto;filter:${CHROME[theme].logo};pointer-events:none" />`;
}

function tabDotHtml() {
  return (
    `<span id="${TAB_DOT_ID}" aria-hidden="true" style="position:absolute;top:-4px;left:-4px;` +
    `width:8px;height:8px;box-sizing:content-box;border-radius:50%;background:${PINK};` +
    `border:2px solid #fff;pointer-events:none;display:${teamUnread || directWaiting ? 'block' : 'none'}"></span>`
  );
}

function updateTabDot(tab: HTMLButtonElement) {
  const dot = tab.querySelector<HTMLElement>(`#${TAB_DOT_ID}`);
  if (dot) dot.style.display = teamUnread || directWaiting ? 'block' : 'none';
}

/** The frame and the button take the look that was chosen in the panel. */
function applyColours(shell: HTMLElement, iframe: HTMLElement, tab: HTMLElement) {
  const c = CHROME[theme];
  Object.assign(shell.style, { background: c.surface, borderColor: c.line });
  iframe.style.background = c.surface;
  Object.assign(tab.style, { background: c.button, borderColor: c.buttonLine });
  const logo = tab.querySelector('img');
  if (logo) logo.style.filter = c.logo;
}

function applyCollapsed(shell: HTMLElement, tab: HTMLButtonElement, collapsed: boolean) {
  if (collapsed) {
    shell.style.width = '0';
    shell.style.opacity = '0';
    shell.style.pointerEvents = 'none';
    tab.style.display = 'flex';
    tab.innerHTML = logoImgHtml() + tabDotHtml();
    tab.title = injectMsgs.inject.openPanel;
    tab.setAttribute('aria-label', injectMsgs.inject.openPanel);
    tab.setAttribute('aria-expanded', 'false');
  } else {
    shell.style.width = `${PANEL_WIDTH_PX}px`;
    shell.style.opacity = '1';
    shell.style.pointerEvents = 'auto';
    tab.style.display = 'none';
    tab.title = injectMsgs.inject.panelTitle;
    tab.setAttribute('aria-expanded', 'true');
    teamUnread = false;
    updateTabDot(tab);
  }

  shell.style.borderRadius = SHELL_RADIUS;
  tab.style.borderRadius = TAB_RADIUS;
}

async function togglePanel(
  shell: HTMLElement,
  tab: HTMLButtonElement,
  forceCollapsed?: boolean,
) {
  const current = await storageGetBoolean(STORAGE_KEYS.panelCollapsed);
  const willCollapse = forceCollapsed !== undefined ? forceCollapsed : !current;

  await storageSet({ [STORAGE_KEYS.panelCollapsed]: willCollapse });
  applyCollapsed(shell, tab, willCollapse);

  const iframe = shell.querySelector('iframe');
  iframe?.contentWindow?.postMessage(
    { type: willCollapse ? PANEL_MESSAGE.collapsed : PANEL_MESSAGE.expanded },
    '*',
  );
}

function injectPanel() {
  if (document.getElementById(HOST_ID)) return;

  let panelChatOpen = false;
  let panelCollapsed = true;

  const chatFocused = () => panelChatOpen && !panelCollapsed;

  const host = document.createElement('div');
  host.id = HOST_ID;
  Object.assign(host.style, {
    position: 'fixed',
    top: '50%',
    right: '0',
    transform: 'translateY(-50%)',
    zIndex: '2147483646',
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    pointerEvents: 'none',
    fontFamily: 'system-ui, sans-serif',
  });

  const shell = document.createElement('div');
  shell.id = 'prize-panel-shell';
  Object.assign(shell.style, {
    height: `${PANEL_MAX_HEIGHT_PX}px`,
    maxHeight: 'min(72vh, 500px)',
    overflow: 'hidden',
    border: '1px solid',
    borderRight: 'none',
    borderRadius: SHELL_RADIUS,
    boxShadow: '-8px 0 28px rgba(15, 23, 42, 0.14), -1px 0 3px rgba(15, 23, 42, 0.08)',
    transition:
      'width 220ms cubic-bezier(0.4, 0, 0.2, 1), opacity 220ms cubic-bezier(0.4, 0, 0.2, 1)',
    pointerEvents: 'auto',
  });

  const iframe = document.createElement('iframe');
  iframe.id = 'prize-panel-iframe';
  iframe.src = chrome.runtime.getURL('src/panel/index.html');
  iframe.title = injectMsgs.inject.panelTitle;
  Object.assign(iframe.style, {
    width: `${PANEL_WIDTH_PX}px`,
    height: '100%',
    border: 'none',
    display: 'block',
  });
  shell.appendChild(iframe);

  const tab = document.createElement('button');
  tab.id = 'prize-panel-tab';
  tab.type = 'button';
  Object.assign(tab.style, {
    position: 'relative',
    boxSizing: 'border-box',
    width: `${TAB_W_PX}px`,
    height: `${TAB_H_PX}px`,
    minWidth: `${TAB_W_PX}px`,
    margin: '0',
    padding: '0',
    border: '1px solid',
    borderRight: 'none',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: TAB_RADIUS,
    boxShadow: '0 8px 22px -8px rgba(10, 16, 26, 0.45)',
    transition: 'width 150ms ease',
    pointerEvents: 'auto',
  });
  tab.innerHTML = logoImgHtml() + tabDotHtml();
  tab.addEventListener('mouseenter', () => {
    tab.style.width = `${TAB_W_PX + 4}px`;
  });
  tab.addEventListener('mouseleave', () => {
    tab.style.width = `${TAB_W_PX}px`;
  });
  tab.addEventListener('click', () => {
    void togglePanel(shell, tab);
  });

  applyColours(shell, iframe, tab);
  const setTheme = (next: Theme) => {
    theme = next;
    applyColours(shell, iframe, tab);
  };
  void loadTheme().then(setTheme);
  watchTheme(setTheme);

  host.appendChild(shell);
  host.appendChild(tab);
  document.documentElement.appendChild(host);

  void storageGetBoolean(STORAGE_KEYS.panelCollapsed).then((collapsed) => {
    panelCollapsed = collapsed;
    applyCollapsed(shell, tab, collapsed);
  });

  window.addEventListener('message', (event) => {
    if (event.data?.type === PANEL_MESSAGE.toggle) {
      void togglePanel(shell, tab);
    }
    if (event.data?.type === PANEL_MESSAGE.chatOpen) {
      panelChatOpen = true;
      if (chatFocused()) {
        document.getElementById('prize-panel-chat-toast')?.remove();
      }
    }
    if (event.data?.type === PANEL_MESSAGE.chatClosed) {
      panelChatOpen = false;
    }
    if (event.data?.type === PANEL_MESSAGE.photosOpen && event.source === iframe.contentWindow) {
      showPhotoFrame(iframe);
    }
  });

  // Keep collapsed flag in sync when togglePanel updates storage
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[STORAGE_KEYS.panelCollapsed]) {
      panelCollapsed = Boolean(changes[STORAGE_KEYS.panelCollapsed].newValue);
    }
  });

  startChatAlertWatcher({
    getPanelChatOpen: chatFocused,
    onTeamToast: () => {
      // Unread dot only while the tab is what this page shows (panel collapsed here).
      if (tab.style.display === 'none') return;
      teamUnread = true;
      updateTabDot(tab);
    },
    onDirectWaiting: (waiting) => {
      directWaiting = waiting;
      updateTabDot(tab);
    },
    getTheme: () => theme,
    openChat: (personId) => {
      openChatInPanel(personId);
      void togglePanel(shell, tab, false);
    },
  });
  // These show activation codes and room suggestions, so they run on EMMA only.
  if (isEmmaPage()) {
    void startEmmaDisplay().then(() => {
      startEmmaBernTicketWatcher();
      startEmmaBernTicketListWatcher();
      startEmmaRoomSuggestWatcher();
      startEmmaFolioChargesWatcher();
      startEmmaPrintWatcher();
      startEmmaHrsAddressWatcher();
    });
  }
  startBookingReviewReplyWatcher();

  void loadExtensionLocale().then((locale) => {
    injectMsgs = getMessages(locale);
    applyCollapsed(shell, tab, panelCollapsed);
    iframe.title = injectMsgs.inject.panelTitle;
  });
  watchExtensionLocale((locale) => {
    injectMsgs = getMessages(locale);
    applyCollapsed(shell, tab, panelCollapsed);
    iframe.title = injectMsgs.inject.panelTitle;
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectPanel);
} else {
  injectPanel();
}
