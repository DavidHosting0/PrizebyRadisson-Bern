import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import { createRoot } from 'react-dom/client';
import { isTeamChatVideoUrl } from '@housekeeping/shared';
import { openPhotoView } from '@web/components/team-chat/photo-view';
import { Avatar } from '@/components/Avatar';
import { takePhotos } from '@/lib/photos';
import { PANEL_MESSAGE } from '@/lib/storage';
import '../panel/index.css';
import './photos.css';

/** Lies over the whole web page (content/photo-frame), because the panel is too small for photos. */
const tell = (type: string) => window.parent.postMessage({ type }, '*');
const close = () => tell(PANEL_MESSAGE.photosClose);

void takePhotos().then((set) => {
  if (!set) return close();
  const { urls, index, name, avatarUrl, time, alt, labels, keyboard } = set;
  const view = openPhotoView({
    items: urls.map((src) => ({ src, video: isTeamChatVideoUrl(src) })),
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
