'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth-context';
import { getPhoneHome } from '@/lib/phone-mode';

export default function ReceptionMobileIndexPage() {
  const router = useRouter();
  const { user } = useAuth();
  const t = useTranslations('common');
  useEffect(() => {
    if (user) router.replace(getPhoneHome(user, 'reception'));
  }, [router, user]);
  return (
    <div className="flex flex-1 items-center justify-center p-4">
      <p className="text-sm text-sidebar-muted">{t('loading')}</p>
    </div>
  );
}
