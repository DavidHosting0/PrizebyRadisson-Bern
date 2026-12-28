'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { isTeamChatVideoUrl } from '@housekeeping/shared';
import { openPhotoView } from './photo-view';

/** Defer attaching media `src` until the album is near the viewport. */
function useNearViewport(rootMargin = '200px'): [RefObject<HTMLDivElement>, boolean] {
  const ref = useRef<HTMLDivElement>(null!);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near, rootMargin]);
  return [ref, near];
}

type LightboxProps = {
  urls: string[];
  index: number;
  alt: string;
  /** The small picture that was clicked. */
  from?: HTMLElement | null;
  /** First line of the bar: who sent it, or what was reported. */
  title: string;
  sub?: string;
  badge?: ReactNode;
  closeLabel: string;
  prevLabel: string;
  nextLabel: string;
  /** When URLs are blob: previews without extensions, mark video slots explicitly. */
  videoFlags?: boolean[];
  onClose: () => void;
};

/** Photo view over the dimmed chat; everything it does with mouse and fingers is in photo-view.ts. */
export function ChatPhotoLightbox(props: LightboxProps) {
  const first = useRef(props);
  const onClose = useRef(props.onClose);
  onClose.current = props.onClose;
  const [badgeSlot, setBadgeSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const { urls, index, alt, from, title, sub, closeLabel, prevLabel, nextLabel, videoFlags } = first.current;
    const view = openPhotoView({
      items: urls.map((src, i) => ({ src, video: videoFlags?.[i] ?? isTeamChatVideoUrl(src) })),
      index: Math.max(0, Math.min(index, urls.length - 1)),
      from,
      title,
      sub,
      alt,
      labels: { close: closeLabel, prev: prevLabel, next: nextLabel },
      onClose: () => onClose.current(),
    });
    setBadgeSlot(view.badge);
    return view.destroy;
  }, []);
  return badgeSlot && props.badge ? createPortal(props.badge, badgeSlot) : null;
}

type GalleryProps = {
  urls: string[];
  alt: string;
  hasText: boolean;
  moreLabel: (n: number) => string;
  onOpen: (index: number, from: HTMLElement) => void;
};

/** WhatsApp-style tile grid: up to 4 tiles, last shows +N when more remain. */
export function ChatPhotoAlbum({ urls, alt, hasText, moreLabel, onOpen }: GalleryProps) {
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const [rootRef, near] = useNearViewport('240px');
  const visible = urls.filter((_, i) => !failed[i]);
  if (visible.length === 0) return null;

  const show = visible.slice(0, 4);
  const overflow = Math.max(0, visible.length - 4);

  const gridClass =
    show.length === 1
      ? 'grid-cols-1'
      : show.length === 3
        ? 'grid-cols-2 grid-rows-2'
        : 'grid-cols-2';

  return (
    <div
      ref={rootRef}
      data-photos
      className={clsx(
        'ch-album',
        gridClass,
        hasText && 'has-text',
        show.length === 1 && 'is-one',
      )}
    >
      {show.map((url, i) => {
        const isLast = i === show.length - 1 && overflow > 0;
        const isVideo = isTeamChatVideoUrl(url);
        const cell =
          show.length === 1
            ? 'min-h-[150px] max-h-72'
            : show.length === 3 && i === 0
              ? 'row-span-2'
              : 'aspect-square';
        return (
          <button
            key={`${url}-${i}`}
            type="button"
            data-photo
            aria-label={alt}
            onClick={(e) => {
              e.stopPropagation();
              const originalIndex = urls.indexOf(url);
              onOpen(originalIndex >= 0 ? originalIndex : i, e.currentTarget);
            }}
            className={clsx(
              'ch-photo',
              cell,
            )}
          >
            {near && isVideo ? (
              <video
                src={url}
                muted
                playsInline
                preload="metadata"
                className="h-full w-full object-cover"
                onError={() => setFailed((prev) => ({ ...prev, [urls.indexOf(url)]: true }))}
              />
            ) : near ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={url}
                alt={alt}
                loading="lazy"
                decoding="async"
                onError={() => setFailed((prev) => ({ ...prev, [urls.indexOf(url)]: true }))}
                className="h-full w-full object-cover"
              />
            ) : null}
            {isVideo && !isLast && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white shadow">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </span>
            )}
            {isLast && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-2xl font-semibold text-white">
                {moreLabel(overflow)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
