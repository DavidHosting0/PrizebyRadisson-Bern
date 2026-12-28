'use client';

import { useTranslations } from 'next-intl';
import { RoomHoldsBoard } from '@/components/reception/RoomHoldsBoard';
import { AppPageBody, AppPageChrome } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

export default function RoomHoldsPage() {
  const tNav = useTranslations('nav');
  const t = useTranslations('roomHolds');
  const { enterMobile } = useReceptionMobileMode();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <AppPageChrome
        title={tNav('roomHolds')}
        description={t('description')}
        actions={<AppChromeTools onEnterMobile={enterMobile} />}
      />
      <AppPageBody>
        <div className="mx-auto max-w-[1400px] p-4 md:p-6">
          <RoomHoldsBoard />
        </div>
      </AppPageBody>
    </div>
  );
}
