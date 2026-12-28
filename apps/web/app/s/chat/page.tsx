'use client';

import { useTranslations } from 'next-intl';
import { ChatPage } from '@/components/direct-chat/ChatPage';
import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useSupervisorMobileMode } from '@/lib/supervisor-mobile-context';

export default function SupervisorTeamChatPage() {
  const tNav = useTranslations('nav');
  const { enterMobile } = useSupervisorMobileMode();

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <AppPageChrome title={tNav('chat')} actions={<AppChromeTools onEnterMobile={enterMobile} />} />
      <ChatPage />
    </div>
  );
}
