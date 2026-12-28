'use client';

import { ChatPage } from '@/components/direct-chat/ChatPage';
import { useTranslations } from 'next-intl';
import { AppPageChrome } from '@/components/nav/AppPageChrome';
import { AppChromeTools } from '@/components/nav/AppChromeTools';
import { useReceptionMobileMode } from '@/lib/reception-mobile-context';

export default function ReceptionTeamChatPage() {
  const tNav = useTranslations('nav');
  const { enterMobile } = useReceptionMobileMode();

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <AppPageChrome title={tNav('chat')} actions={<AppChromeTools onEnterMobile={enterMobile} />} />
      <ChatPage embedOperationsSocket={false} />
    </div>
  );
}
