import { PANEL_MESSAGE } from './storage';

/** Photos of one message, for the page that shows them over the whole window (src/photos). */
export type PhotoSet = {
  urls: string[];
  /** For each link whether it is a video. */
  videos: boolean[];
  index: number;
  /** Who sent them, and when. */
  name: string;
  avatarUrl?: string | null;
  time: string;
  alt: string;
  labels: { close: string; prev: string; next: string };
  /** Opened with the keyboard: show where the focus is. */
  keyboard: boolean;
};

const KEY = 'photos';

/**
 * The web page around the panel only hears that photos are ready. The links go through the storage of the
 * extension, because whoever has a link can open the photo.
 */
export async function openPhotos(set: PhotoSet) {
  // The browser forgets the focus in the panel while the photos are open.
  const from = document.activeElement as HTMLElement | null;
  window.addEventListener('focus', () => from?.focus({ preventScroll: true }), { once: true });
  await chrome.storage.session.set({ [KEY]: set });
  window.parent.postMessage({ type: PANEL_MESSAGE.photosOpen }, '*');
}

/** Hands the photos out once. */
export async function takePhotos(): Promise<PhotoSet | undefined> {
  const stored = await chrome.storage.session.get(KEY);
  await chrome.storage.session.remove(KEY);
  return stored[KEY] as PhotoSet | undefined;
}
