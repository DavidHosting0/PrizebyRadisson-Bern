import {
  PANEL_BORDER_RADIUS_PX,
  PANEL_MAX_HEIGHT_PX,
  PANEL_MESSAGE,
  PANEL_WIDTH_PX,
  SIDEBAR_BORDER,
  SIDEBAR_COLOR,
  STORAGE_KEYS,
  TAB_HEIGHT_PX,
  TAB_WIDTH_PX,
  storageGetBoolean,
  storageSet,
} from '../lib/storage';
import { getMessages, loadExtensionLocale, watchExtensionLocale, type ExtensionMessages } from '../i18n';
import { startBookingReviewReplyWatcher } from './booking-review-reply';
import { startChatAlertWatcher } from './chat-alert';
import { startEmmaBernTicketWatcher } from './emma-bernticket';
import { startEmmaBernTicketListWatcher } from './emma-bernticket-list';
import { startEmmaRoomSuggestWatcher } from './emma-room-suggest';

const HOST_ID = 'prize-panel-host';

let injectMsgs: ExtensionMessages = getMessages('de');

function logoImgHtml() {
  const url = chrome.runtime.getURL('PrizeByRadisson.png');
  return `<img src="${url}" alt="Prize by Radisson Bern" style="width:28px;height:auto;max-height:34px;object-fit:contain;filter:brightness(0) invert(1);pointer-events:none" />`;
}

function applyCollapsed(shell: HTMLElement, tab: HTMLButtonElement, collapsed: boolean) {
  const radius = `${PANEL_BORDER_RADIUS_PX}px 0 0 ${PANEL_BORDER_RADIUS_PX}px`;

  if (collapsed) {
    shell.style.width = '0';
    shell.style.opacity = '0';
    shell.style.pointerEvents = 'none';
    tab.style.display = 'flex';
    tab.innerHTML = logoImgHtml();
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
  }

  shell.style.borderRadius = radius;
  tab.style.borderRadius = radius;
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

  const radius = `${PANEL_BORDER_RADIUS_PX}px 0 0 ${PANEL_BORDER_RADIUS_PX}px`;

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
    background: SIDEBAR_COLOR,
    border: `1px solid ${SIDEBAR_BORDER}`,
    borderRight: 'none',
    borderRadius: radius,
    boxShadow: '-4px 0 24px rgba(26, 35, 50, 0.22), -1px 0 0 rgba(45, 58, 79, 0.5)',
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
    background: SIDEBAR_COLOR,
  });
  shell.appendChild(iframe);

  const tab = document.createElement('button');
  tab.id = 'prize-panel-tab';
  tab.type = 'button';
  Object.assign(tab.style, {
    width: `${TAB_WIDTH_PX}px`,
    height: `${TAB_HEIGHT_PX}px`,
    minWidth: `${TAB_WIDTH_PX}px`,
    border: `1px solid ${SIDEBAR_BORDER}`,
    borderRight: 'none',
    background: `linear-gradient(180deg, ${SIDEBAR_COLOR} 0%, #141c28 100%)`,
    color: 'white',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius,
    boxShadow: '-4px 0 20px rgba(26, 35, 50, 0.25)',
    transition: 'filter 150ms ease, transform 150ms ease',
    pointerEvents: 'auto',
  });
  tab.innerHTML = logoImgHtml();
  tab.addEventListener('mouseenter', () => {
    tab.style.filter = 'brightness(1.12)';
  });
  tab.addEventListener('mouseleave', () => {
    tab.style.filter = '';
  });
  tab.addEventListener('click', () => {
    void togglePanel(shell, tab);
  });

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
  });

  // Keep collapsed flag in sync when togglePanel updates storage
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[STORAGE_KEYS.panelCollapsed]) {
      panelCollapsed = Boolean(changes[STORAGE_KEYS.panelCollapsed].newValue);
    }
  });

  startChatAlertWatcher(chatFocused);
  startEmmaBernTicketWatcher();
  startEmmaBernTicketListWatcher();
  startEmmaRoomSuggestWatcher();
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
