'use client';

import { useTranslations } from 'next-intl';
import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { OpenCleaningTasksView } from '@/components/supervisor/OpenCleaningTasksView';

export default function SupervisorMobileTasksPage() {
  const tNav = useTranslations('nav');
  const tSup = useTranslations('supervisor');

  return (
    <>
      <AppPageChrome title={tNav('openTasks')} description={tSup('openTasksSubtitle')} />
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <div className="flex min-h-0 flex-1 flex-col">
          <OpenCleaningTasksView roomHref={(id) => `/s/m/room/${id}`} layout="stack" />
        </div>
      </div>
    </>
  );
}
