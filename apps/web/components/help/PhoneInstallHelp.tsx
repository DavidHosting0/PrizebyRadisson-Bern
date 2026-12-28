'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

const bold = (chunks: ReactNode) => <strong className="text-white">{chunks}</strong>;

export function PhoneInstallHelp() {
  const t = useTranslations('help');

  return (
    <div className="mx-auto max-w-lg space-y-8 px-6 py-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">{t('phone.title')}</h1>
        <p className="mt-2 text-sm text-sidebar-muted">{t('phone.intro')}</p>
      </div>

      <section className="space-y-3 rounded-xl border border-sidebar-border bg-sidebar p-5">
        <h2 className="text-sm font-semibold text-white">iPhone (Safari)</h2>
        <ol className="list-inside list-decimal space-y-2 text-sm text-sidebar-muted">
          <li>{t('phone.iosOpen')}</li>
          <li>{t.rich('phone.iosShare', { b: bold })}</li>
          <li>{t.rich('phone.iosAdd', { b: bold })}</li>
          <li>{t('phone.iosConfirm')}</li>
        </ol>
      </section>

      <section className="space-y-3 rounded-xl border border-sidebar-border bg-sidebar p-5">
        <h2 className="text-sm font-semibold text-white">Android (Chrome)</h2>
        <ol className="list-inside list-decimal space-y-2 text-sm text-sidebar-muted">
          <li>{t('phone.androidOpen')}</li>
          <li>{t.rich('phone.androidInstall', { b: bold })}</li>
          <li>{t.rich('phone.androidAlternative', { b: bold })}</li>
        </ol>
      </section>

      <Link href="/login" className="inline-block text-sm font-medium text-white underline underline-offset-2">
        {t('toLogin')}
      </Link>
    </div>
  );
}
