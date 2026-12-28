import { useReducer, useRef, useState } from 'react';
import clsx from 'clsx';
import { isTeamChatVideoUrl } from '@housekeeping/shared';
import type { ChatUiStrings } from '@/lib/chat-ui';
import { openPhotos } from '@/lib/photos';

const path = (url: string) => url.split('?')[0]!;

/**
 * Photos of a message: up to four tiles, the last one says how many more there are. A click opens
 * them over the whole window.
 */
export function ChatPhotos({
  urls,
  videos = urls.map(isTeamChatVideoUrl),
  author,
  time,
  hasText,
  ui,
  onFailed,
}: {
  urls: string[];
  /** Which of them are videos, when the links do not show it. */
  videos?: boolean[];
  author: { name: string; avatarUrl?: string | null };
  time: string;
  hasText: boolean;
  ui: ChatUiStrings;
  /** This browser cannot show it; its tile goes away. */
  onFailed?: (index: number) => void;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // Every poll signs the links anew. A tile keeps its first link, so its picture is not loaded again.
  const first = useRef(new Map<string, string>());
  const tiles = urls.flatMap((url, index) => {
    const key = path(url);
    if (failed.includes(key)) return [];
    if (!first.current.has(key)) first.current.set(key, url);
    return [{ key, index, src: first.current.get(key)!, video: videos[index] }];
  });
  if (tiles.length === 0) return null;
  const show = tiles.slice(0, 4);
  const more = tiles.length - show.length;
  const open = (index: number, keyboard: boolean) =>
    void openPhotos({
      urls,
      videos,
      index,
      name: author.name,
      avatarUrl: author.avatarUrl,
      time,
      alt: ui.photoAlt,
      labels: { close: ui.close, prev: ui.prevPhoto, next: ui.nextPhoto },
      keyboard,
    });

  return (
    <div
      className={clsx(
        '-mx-1.5 grid w-[204px] max-w-[calc(100%+12px)] gap-[2px] overflow-hidden rounded-[10px]',
        show.length > 1 && 'grid-cols-2',
        hasText ? '-mt-0.5 mb-1.5' : '-my-0.5',
      )}
    >
      {show.map(({ key, index, src, video }, i) => {
        const media = {
          src,
          className: 'absolute inset-0 h-full w-full object-cover',
          onError: () => {
            const now = urls[index]!;
            if (src !== now) {
              // The first link ran out before the tile came into sight.
              first.current.set(key, now);
              return redraw();
            }
            setFailed((prev) => [...prev, key]);
            onFailed?.(index);
          },
        };
        const last = more > 0 && i === show.length - 1;
        return (
          <button
            key={key}
            type="button"
            aria-label={`${ui.photoAlt} ${index + 1}`}
            onClick={(e) => {
              e.stopPropagation();
              open(index, e.detail === 0);
            }}
            className={clsx(
              'relative cursor-zoom-in overflow-hidden bg-black/20',
              show.length === 1 ? 'aspect-[4/3]' : show.length === 3 && i === 0 ? 'row-span-2' : 'aspect-square',
            )}
          >
            {video ? (
              <video {...media} muted playsInline preload="metadata" />
            ) : (
              <img {...media} alt="" loading="lazy" decoding="async" />
            )}
            {(video || last) && (
              <span
                className={clsx(
                  'absolute inset-0 grid place-items-center text-[19px] font-semibold text-white',
                  last && 'bg-black/60',
                )}
              >
                {last ? (
                  `+${more}`
                ) : (
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-black/55">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export type PickedPhoto = { file: File; url: string };

/** Photos that go out with the next message. */
export function PickedPhotos({
  photos,
  ui,
  onRemove,
}: {
  photos: PickedPhoto[];
  ui: ChatUiStrings;
  onRemove: (photo: PickedPhoto) => void;
}) {
  if (photos.length === 0) return null;
  return (
    <div className="shrink-0 border-t border-[#243044] px-2.5 pb-1 pt-2">
      <div className="panel-scroll-hidden flex gap-1.5 overflow-x-auto">
        {photos.map((photo) => (
          <div key={photo.url} className="relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[10px]">
            <img src={photo.url} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => onRemove(photo)}
              aria-label={ui.removePhoto}
              className="absolute right-[3px] top-[3px] grid h-[18px] w-[18px] place-items-center rounded-[6px] bg-black/60 text-white"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-sidebar-muted">{ui.photosReady(photos.length)}</p>
    </div>
  );
}
