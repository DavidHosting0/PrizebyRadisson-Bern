import { PANEL_MESSAGE } from '../lib/storage';

let frame: HTMLIFrameElement | null = null;

/** Lays the photo page over the whole window and gives the focus back to `panel` when it is closed. */
export function showPhotoFrame(panel: HTMLIFrameElement) {
  frame?.remove();
  const el = document.createElement('iframe');
  frame = el;
  el.id = 'prize-panel-photos';
  el.src = chrome.runtime.getURL('src/photos/index.html');
  el.allow = 'autoplay; fullscreen'; // videos
  Object.assign(el.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    border: 'none',
    zIndex: '2147483647',
    background: 'transparent',
    // The same as inside, or the browser paints the page behind it white or black.
    colorScheme: 'light',
    backdropFilter: 'blur(10px)',
    // Hidden until the page says it is ready, so a page that fails to load never blocks this one.
    visibility: 'hidden',
  });

  const onMessage = (event: MessageEvent) => {
    if (!el.isConnected) return window.removeEventListener('message', onMessage);
    if (event.source !== el.contentWindow) return;
    if (event.data?.type === PANEL_MESSAGE.photosReady) {
      el.style.visibility = 'visible';
      el.animate([{ backdropFilter: 'blur(0px)' }, { backdropFilter: 'blur(10px)' }], 220);
      el.focus();
    }
    if (event.data?.type === PANEL_MESSAGE.photosClose) {
      el.remove();
      panel.focus();
    }
  };
  window.addEventListener('message', onMessage);
  document.documentElement.appendChild(el);
}
