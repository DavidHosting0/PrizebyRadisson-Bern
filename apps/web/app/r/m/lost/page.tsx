'use client';

import { LostFoundManager } from '@/components/lost-found/LostFoundManager';
import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { useTranslations } from 'next-intl';

export default function ReceptionMobileLostPage() {
  const t = useTranslations('lostFound');

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome title={t('title')} description={t('subtitleMobile')} />
      <LostFoundManager tone="dark" embedded />
    </div>
  );
}
