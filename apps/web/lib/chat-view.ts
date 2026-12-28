'use client';

import { useSearchParams } from 'next/navigation';

export type ChatSide = 'team' | 'private';
export type ChatView = { side: ChatSide; personId: string | null };

/** `?chat=private` is the list of the private chats, `?with=<user id>` the chat with that person. */
export function readChatView(search: { get(name: string): string | null }): ChatView {
  const personId = search.get('with');
  return { side: personId || search.get('chat') === 'private' ? 'private' : 'team', personId };
}

export function chatSearch(side: ChatSide, personId?: string | null): string {
  if (personId) return `?with=${encodeURIComponent(personId)}`;
  return side === 'private' ? '?chat=private' : '';
}

/** What the chat page shows. It stands in the address, so links, "back" and the bar at the bottom share it. */
export function useChatView() {
  return readChatView(useSearchParams());
}

function url(side: ChatSide, personId?: string | null) {
  return window.location.pathname + chatSearch(side, personId);
}

/** On the chat page itself; Next.js follows the browser's own history calls. */
export function showChatSide(side: ChatSide) {
  window.history.replaceState(null, '', url(side));
}

/** `overList`: the chat covers the list, so "back" on the phone leads to it again. */
export function openDirectChat(personId: string, overList: boolean) {
  if (overList) window.history.pushState({ chatOverList: true }, '', url('private', personId));
  else window.history.replaceState(null, '', url('private', personId));
}

export function closeDirectChat() {
  if (window.history.state?.chatOverList) window.history.back();
  else showChatSide('private');
}
