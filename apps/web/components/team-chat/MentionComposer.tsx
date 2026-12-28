'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ChangeEvent,
  type FocusEvent,
  type ReactNode,
} from 'react';
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Avatar } from '@/components/ui/Avatar';
import { formatUserWithTitlePrefix } from '@/lib/userTitlePrefix';

type Mentionable = {
  id: string;
  name: string;
  titlePrefix: string;
  avatarUrl?: string | null;
};

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Both missing in the private chats, where nobody else can be mentioned. */
  mentionUserIds?: string[];
  onMentionUserIdsChange?: (ids: string[]) => void;
  placeholder?: string;
  maxLength?: number;
  className?: string;
  /** Shown inside the field on the right, below the sm breakpoint only (phone camera). */
  phoneTrailing?: ReactNode;
  /** Larger type / min height for iPad kitchen chat. */
  density?: 'default' | 'tablet';
  onSubmitShortcut?: () => void;
  onFocus?: () => void;
  onBlur?: (e?: FocusEvent<HTMLTextAreaElement>) => void;
};

const NOBODY: string[] = [];

function preferNewlineOnEnter(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(max-width: 767px)').matches ||
    navigator.maxTouchPoints > 0
  );
}

export function MentionComposer({
  value,
  onChange,
  mentionUserIds = NOBODY,
  onMentionUserIdsChange,
  placeholder,
  maxLength = 2000,
  className,
  phoneTrailing,
  density = 'default',
  onSubmitShortcut,
  onFocus,
  onBlur,
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState<number | null>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [newlineOnEnter, setNewlineOnEnter] = useState(false);
  const tablet = density === 'tablet';
  // Starts as a single line and grows with the text up to about five lines, then it scrolls
  // inside. Both limits are the min-height and max-height of .ch-input in chat.css.

  const fitHeight = useCallback(
    (el: HTMLTextAreaElement, text: string) => {
      // Empty field must stay single-line. Measuring scrollHeight with a wrapped
      // placeholder otherwise leaves a tall empty box after blur.
      if (!text) {
        el.style.height = '';
        return;
      }
      // Collapsing it to measure can reset the inner scroll position; keep it.
      const scrollTop = el.scrollTop;
      el.style.height = '0px';
      el.style.height = `${el.scrollHeight}px`;
      el.scrollTop = scrollTop;
    },
    [],
  );

  useEffect(() => {
    setNewlineOnEnter(preferNewlineOnEnter());
    const mq = window.matchMedia('(pointer: coarse), (max-width: 767px)');
    const sync = () => setNewlineOnEnter(preferNewlineOnEnter());
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const resizeToContent = useCallback(() => {
    const el = textareaRef.current;
    if (el) fitHeight(el, value);
  }, [value, fitHeight]);

  useLayoutEffect(() => {
    resizeToContent();
  }, [value, resizeToContent]);

  const { data: suggestions = [] } = useQuery({
    queryKey: ['team-chat-mentionables', mentionQuery ?? ''],
    queryFn: () =>
      api<Mentionable[]>(
        `/team-chat/mentionables?q=${encodeURIComponent(mentionQuery ?? '')}`,
      ),
    enabled: mentionQuery !== null,
    staleTime: 30_000,
  });

  const closeMentions = useCallback(() => {
    setMentionQuery(null);
    setMentionStart(null);
    setHighlightIdx(0);
  }, []);

  const pickMention = useCallback(
    (user: Mentionable) => {
      if (mentionStart === null) return;
      const before = value.slice(0, mentionStart);
      const afterAt = value.slice(mentionStart);
      const afterQuery = afterAt.replace(/^@[^\s]*/, '');
      const insert = `@${user.name} `;
      const next = before + insert + afterQuery;
      onChange(next.slice(0, maxLength));
      if (!mentionUserIds.includes(user.id)) {
        onMentionUserIdsChange?.([...mentionUserIds, user.id]);
      }
      closeMentions();
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
        resizeToContent();
      });
    },
    [
      mentionStart,
      value,
      onChange,
      maxLength,
      mentionUserIds,
      onMentionUserIdsChange,
      closeMentions,
      resizeToContent,
    ],
  );

  const onInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value;
    onChange(next);

    const el = e.target;
    fitHeight(el, next);

    const pos = el.selectionStart ?? next.length;
    const before = next.slice(0, pos);
    const atMatch = onMentionUserIdsChange ? before.match(/@([^\s@]*)$/) : null;
    if (atMatch) {
      setMentionStart(pos - atMatch[0].length);
      setMentionQuery(atMatch[1]);
      setHighlightIdx(0);
    } else {
      closeMentions();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionQuery !== null && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((i) => Math.min(i + 1, suggestions.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        pickMention(suggestions[highlightIdx]);
      } else if (e.key === 'Escape') {
        closeMentions();
      }
      return;
    }

    const modSend = (e.metaKey || e.ctrlKey) && e.key === 'Enter';
    if (modSend) {
      e.preventDefault();
      onSubmitShortcut?.();
      return;
    }

    // Phone / touch: Enter inserts a newline; send via the button.
    // Desktop: Enter sends, Shift+Enter inserts a newline.
    if (e.key === 'Enter' && !e.shiftKey && !newlineOnEnter) {
      e.preventDefault();
      onSubmitShortcut?.();
    }
  };

  useEffect(() => {
    if (highlightIdx >= suggestions.length) setHighlightIdx(0);
  }, [suggestions.length, highlightIdx]);

  return (
    <div className="relative min-w-0 flex-1">
      <textarea
        ref={textareaRef}
        rows={1}
        enterKeyHint={newlineOnEnter ? 'enter' : 'send'}
        className={clsx(
          // block: an inline-block textarea leaves a gap under it, which pushed the field
          // above the plus and send buttons.
          'ch-input box-border block w-full resize-none overflow-y-auto overscroll-contain focus:outline-none',
          !tablet && phoneTrailing ? 'has-camera' : null,
          className,
        )}
        placeholder={placeholder}
        value={value}
        onChange={onInputChange}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={(e) => {
          if (!value && textareaRef.current) {
            textareaRef.current.style.height = '';
          } else {
            resizeToContent();
          }
          onBlur?.(e);
        }}
        maxLength={maxLength}
        autoComplete="off"
      />

      {!tablet && phoneTrailing && (
        <div className="absolute bottom-0 right-0 sm:hidden">{phoneTrailing}</div>
      )}

      {mentionQuery !== null && suggestions.length > 0 && (
        <ul
          className="ch-pop ch-names"
          role="listbox"
        >
          {suggestions.map((u, i) => (
            <li key={u.id} role="option" aria-selected={i === highlightIdx}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pickMention(u)}
                className={clsx('ch-item', i === highlightIdx && 'is-on')}
              >
                <Avatar name={u.name} url={u.avatarUrl} size={tablet ? 36 : 28} />
                <span className="min-w-0 truncate font-medium">
                  {formatUserWithTitlePrefix(u.name, u.titlePrefix)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
