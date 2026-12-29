import { PANEL_MESSAGE } from './storage';

/**
 * Panel and content script of one tab talk about private chats through the browser and not with
 * `postMessage`: the page around the panel could read that, and could open a chat itself.
 */

/** Without a person it is the team chat. */
type OpenMessage = { type: typeof PANEL_MESSAGE.openChat; personId: string | null };
/** What the panel shows: the chat with one person, the list of all chats, or neither. */
export type DirectShown = { personId: string | null } | null;
type ShownMessage = { type: typeof PANEL_MESSAGE.directShown; shown: DirectShown };

/** Content script → panel of the same tab. */
export function openChatInPanel(personId: string | null) {
  const message: OpenMessage = { type: PANEL_MESSAGE.openChat, personId };
  void chrome.runtime.sendMessage(message).catch(() => undefined);
}

/** In the panel; every open tab has its own one and all of them get the message. */
export function onOpenChat(open: (personId: string | null) => void): () => void {
  const listener = (message: OpenMessage, sender: chrome.runtime.MessageSender) => {
    if (message?.type !== PANEL_MESSAGE.openChat) return;
    void chrome.tabs.getCurrent().then((tab) => {
      if (tab && tab.id === sender.tab?.id) open(message.personId);
    });
  };
  chrome.runtime.onMessage.addListener(listener);
  return () => chrome.runtime.onMessage.removeListener(listener);
}

/** Panel → content script of the same tab. */
export function tellDirectShown(shown: DirectShown) {
  const message: ShownMessage = { type: PANEL_MESSAGE.directShown, shown };
  void chrome.tabs
    .getCurrent()
    .then((tab) => tab?.id !== undefined && chrome.tabs.sendMessage(tab.id, message))
    .catch(() => undefined);
}

/** In the content script. */
export function onDirectShown(tell: (shown: DirectShown) => void) {
  chrome.runtime.onMessage.addListener((message: ShownMessage) => {
    if (message?.type === PANEL_MESSAGE.directShown) tell(message.shown);
  });
}
