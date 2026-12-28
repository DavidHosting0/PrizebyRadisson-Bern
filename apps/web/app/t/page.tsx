'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

export default function TechnicianIndexPage() {
  const router = useRouter();
  const t = useTranslations('common');
  useEffect(() => {
    router.replace('/t/maintenance');
  }, [router]);
  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <p className="text-sm text-sidebar-muted">{t('loading')}</p>
    </div>
  );
}
