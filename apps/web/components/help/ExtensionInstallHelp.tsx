'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { extensionDownloadUrl } from '@/lib/extension-download';

const bold = (chunks: ReactNode) => <strong className="text-white">{chunks}</strong>;
const code = (chunks: ReactNode) => <code className="text-white">{chunks}</code>;

export function ExtensionInstallHelp() {
  const t = useTranslations('help');

  return (
    <div className="mx-auto max-w-lg space-y-8 px-6 py-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">{t('extension.title')}</h1>
        <p className="mt-2 text-sm text-sidebar-muted">{t('extension.intro')}</p>
      </div>

      <section className="space-y-3 rounded-xl border border-sidebar-border bg-sidebar p-5">
        <h2 className="text-sm font-semibold text-white">{t('extension.storeTitle')}</h2>
        <p className="text-sm text-sidebar-muted">{t('extension.storeText')}</p>
      </section>

      <section className="space-y-3 rounded-xl border border-sidebar-border bg-sidebar p-5">
        <h2 className="text-sm font-semibold text-white">{t('extension.manualTitle')}</h2>
        <p className="text-sm text-sidebar-muted">{t('extension.manualText')}</p>
        <a
          href={extensionDownloadUrl()}
          download="prize-panel-extension.zip"
          className="inline-flex min-h-[44px] items-center justify-center rounded-btn bg-action px-4 text-sm font-medium text-white transition hover:bg-action/90"
        >
          {t('extension.download')}
        </a>
        <ol className="mt-3 list-inside list-decimal space-y-2 text-sm text-sidebar-muted">
          <li>{t('extension.stepUnzip')}</li>
          <li>{t.rich('extension.stepOpen', { b: bold })}</li>
          <li>{t.rich('extension.stepDeveloper', { b: bold })}</li>
          <li>{t.rich('extension.stepLoad', { b: bold, code })}</li>
        </ol>
      </section>

      <section className="space-y-3 rounded-xl border border-sidebar-border bg-sidebar p-5">
        <h2 className="text-sm font-semibold text-white">{t('extension.signInTitle')}</h2>
        <p className="text-sm text-sidebar-muted">{t('extension.signInText')}</p>
      </section>

      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/login" className="font-medium text-white underline underline-offset-2">
          {t('toLogin')}
        </Link>
        <Link href="/extension-privacy" className="font-medium text-sidebar-muted underline underline-offset-2">
          {t('extension.privacy')}
        </Link>
      </div>
    </div>
  );
}
