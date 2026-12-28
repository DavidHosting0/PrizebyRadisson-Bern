'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { useTranslations } from 'next-intl';
import { DuoTranslate } from '@/components/nav/duotone-icons';
import { useLocale } from '@/lib/locale-context';

export type DescribedDamage = {
  /** What is damaged, as it was written. */
  description: string;
  /** The same in the other languages, by language code. */
  descriptionTranslations: Record<string, string> | null;
};

/** What is damaged, in the language of the reader; the words as they were written are one tap away. */
export function DamageDescription({
  dmg,
  max = Infinity,
  className,
  footClassName,
}: {
  dmg: DescribedDamage;
  /** Longer texts are cut off here. */
  max?: number;
  className?: string;
  footClassName?: string;
}) {
  const t = useTranslations('chat');
  const { locale } = useLocale();
  const [showOriginal, setShowOriginal] = useState(false);
  const translation = dmg.descriptionTranslations?.[locale];
  const text = ((!showOriginal && translation) || dmg.description).trim();
  if (!text) return null;
  return (
    <>
      <p className={clsx('whitespace-pre-line [overflow-wrap:anywhere]', className)}>
        {text.length <= max ? text : `${text.slice(0, max)}…`}
      </p>
      {translation && (
        <div className={footClassName ?? 'mt-1.5 flex items-center gap-1.5 text-xs text-sidebar-muted'}>
          <DuoTranslate className="h-4 w-4 shrink-0" />
          <span className="min-w-0 truncate">{showOriginal ? t('originalText') : t('aiTranslated')}</span>
          <button type="button" className="-my-2 shrink-0 py-2 pl-2 font-semibold text-white hover:underline" onClick={() => setShowOriginal((v) => !v)}>
            {showOriginal ? t('showTranslation') : t('showOriginal')}
          </button>
        </div>
      )}
    </>
  );
}
