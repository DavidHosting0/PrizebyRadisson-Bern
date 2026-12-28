import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import type { DirectAttachmentDto } from '@housekeeping/shared';
import { Icon, type IconName } from '@/components/ui/panel-ui';
import { useI18n } from '@/i18n';

const button =
  'flex h-8 w-8 items-center justify-center rounded-[9px] bg-black/50 text-white transition hover:bg-black/80';

/** Photos and videos of one message, as large as the panel allows. */
export function MediaView({
  photos,
  index: start,
  onClose,
}: {
  photos: DirectAttachmentDto[];
  index: number;
  onClose: () => void;
}) {
  const { m } = useI18n();
  const [index, setIndex] = useState(start);
  const photo = photos[index]!;
  const url = photo.url ?? undefined;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(photos.length - 1, i + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, photos.length]);

  const step = (icon: IconName, to: number, side: string) =>
    photos[to] && (
      <button
        type="button"
        aria-label={`${to + 1} / ${photos.length}`}
        className={clsx(button, 'absolute top-1/2 -translate-y-1/2', side)}
        onClick={(e) => {
          e.stopPropagation();
          setIndex(to);
        }}
      >
        <Icon name={icon} size={16} />
      </button>
    );

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      {photo.kind === 'VIDEO' ? (
        <video
          key={photo.id}
          src={url}
          controls
          autoPlay
          className="max-h-full max-w-full"
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <img src={url} alt="" className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
      )}
      <div className="absolute right-2 top-2 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
        <a href={url} target="_blank" rel="noopener noreferrer" title={m.direct.openLarge} aria-label={m.direct.openLarge} className={button}>
          <Icon name="external" size={15} />
        </a>
        <button type="button" onClick={onClose} title={m.panel.close} aria-label={m.panel.close} className={button}>
          <Icon name="x" size={16} />
        </button>
      </div>
      {step('back', index - 1, 'left-2')}
      {step('chevronRight', index + 1, 'right-2')}
    </div>,
    document.body,
  );
}
