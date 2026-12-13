'use client';

import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { BREAKFAST_WISH_TAGS, type BreakfastWishTag } from '@housekeeping/shared';
import { BREAKFAST_ALLERGY_TAG } from '@/lib/breakfast-board';
import {
  IconAlertTriangle,
  IconBan,
  IconCarrot,
  IconLeaf,
  IconMilkOff,
  IconNote,
  IconWheatOff,
} from './BreakfastIcons';

type TagIcon = (props: { className?: string; strokeWidth?: number }) => JSX.Element;

const TAG_ICONS: Record<BreakfastWishTag, TagIcon> = {
  glutenfrei: IconWheatOff,
  vegan: IconLeaf,
  vegetarisch: IconCarrot,
  laktosefrei: IconMilkOff,
  schweinefleischfrei: IconBan,
  allergie: IconAlertTriangle,
  andere: IconNote,
};

export function isKnownWishTag(tag: string): tag is BreakfastWishTag {
  return (BREAKFAST_WISH_TAGS as readonly string[]).includes(tag);
}

/** Translated label for a wish tag; free-text tags are shown as typed. */
export function useWishTagLabel() {
  const t = useTranslations('breakfastWishes');
  return (tag: string) => (isKnownWishTag(tag) ? t(`tag.${tag}`) : tag);
}

/**
 * Dietary / special wish tags as chips with an icon each. Allergy is red, everything else amber.
 * `fallbackWish` shows one neutral "Wish" chip for users who may not read wish details.
 */
export function BreakfastWishChips({
  tags,
  fallbackWish = false,
  size = 'sm',
  className,
}: {
  tags: string[];
  fallbackWish?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const t = useTranslations('kitchen');
  const label = useWishTagLabel();
  if (tags.length === 0 && !fallbackWish) return null;

  const chip = (key: string, text: string, Icon: TagIcon, allergy: boolean) => (
    <span
      key={key}
      className={clsx(
        'inline-flex items-center rounded-full border',
        size === 'sm'
          ? 'gap-1 py-0.5 pl-1.5 pr-2 text-xs font-semibold'
          : 'gap-1.5 py-1 pl-2 pr-2.5 text-[13px] font-bold',
        allergy
          ? 'border-red-400/50 bg-red-500/20 text-red-200'
          : 'border-amber-400/30 bg-amber-500/15 text-amber-200',
      )}
    >
      <Icon
        className={size === 'sm' ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
        strokeWidth={allergy ? 2.4 : 2.2}
      />
      {text}
    </span>
  );

  return (
    <span className={clsx('flex flex-wrap', size === 'sm' ? 'gap-1' : 'gap-1.5', className)}>
      {tags.map((tag) =>
        chip(
          tag,
          label(tag),
          isKnownWishTag(tag) ? TAG_ICONS[tag] : IconNote,
          tag === BREAKFAST_ALLERGY_TAG,
        ),
      )}
      {tags.length === 0 && fallbackWish && chip('wish', t('wishBadge'), IconNote, false)}
    </span>
  );
}
