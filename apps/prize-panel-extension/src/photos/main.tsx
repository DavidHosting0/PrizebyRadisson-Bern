import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import { createRoot } from 'react-dom/client';
import { openPhotoView } from '@web/components/team-chat/photo-view';
import { Avatar } from '@/components/Avatar';
import { takePhotos } from '@/lib/photos';
import { PANEL_MESSAGE } from '@/lib/storage';
import { applyTheme, loadTheme } from '@/lib/theme';
import '../panel/index.css';
import './photos.css';

/** Lies over the whole web page (content/photo-frame), because the panel is too small for photos. */
const tell = (type: string) => window.parent.postMessage({ type }, '*');
const close = () => tell(PANEL_MESSAGE.photosClose);

void Promise.all([takePhotos(), loadTheme()]).then(([set, theme]) => {
  if (!set) return close();
  applyTheme(theme);
  const { urls, videos, index, name, avatarUrl, time, alt, labels, keyboard } = set;
  const view = openPhotoView({
    items: urls.map((src, i) => ({ src, video: videos[i] })),
    index,
    title: name,
    sub: time,
    alt,
    labels,
    onClose: close,
  });
  createRoot(view.badge).render(<Avatar name={name} url={avatarUrl} size={40} />);
  if (!keyboard) (document.activeElement as HTMLElement | null)?.blur();
  tell(PANEL_MESSAGE.photosReady);
});
