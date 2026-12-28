'use client';

import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { ReceptionRoomBoard } from '@/components/reception/ReceptionRoomBoard';
import { useTranslations } from 'next-intl';

export default function ReceptionMobileRoomsPage() {
  const tNav = useTranslations('nav');
  const t = useTranslations('reception.roomsPage');

  return (
    <>
      <AppPageChrome title={tNav('rooms')} description={t('mobileSubtitle')} />
      <div className="flex min-h-0 flex-1 flex-col space-y-4 p-4">
        <ReceptionRoomBoard compact />
      </div>
    </>
  );
}
