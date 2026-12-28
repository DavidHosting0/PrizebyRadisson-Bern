'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { getStartPath } from '@/lib/phone-mode';

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const t = useTranslations('common');

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    router.replace(getStartPath(user));
  }, [user, loading, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#121a26]">
      <div className="h-8 w-8 animate-pulse rounded-full bg-white/10 ring-2 ring-white/15" />
      <p className="text-sm text-sidebar-muted">{t('loading')}</p>
    </div>
  );
}
