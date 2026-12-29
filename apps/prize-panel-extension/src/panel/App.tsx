import { useCallback, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import clsx from 'clsx';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { onOpenChat, tellDirectShown } from '@/lib/direct-messages';
import { usePanelSeen } from '@/lib/panel-seen';
import { loadThemeOf } from '@/lib/theme';
import { PANEL_MESSAGE } from '@/lib/storage';
import { useI18n } from '@/i18n';
import { LoginForm } from '@/components/LoginForm';
import { ShiftHandoverBoard } from '@/components/ShiftHandoverBoard';
import { ShiftNotesBoard } from '@/components/ShiftNotesBoard';
import { ComplaintsBoard } from '@/components/ComplaintsBoard';
import { BreakfastWishesBoard } from '@/components/BreakfastWishesBoard';
import { LoansBoard } from '@/components/LoansBoard';
import { ChatArea, type ChatPlace } from '@/components/private-chat/ChatArea';
import { AnnouncementGate } from '@/components/team-chat/Announcements';
import { BernTicketBoard } from '@/components/BernTicketBoard';
import { EmmaDisplayView } from '@/components/home/EmmaDisplayView';
import { HomeView, type AreaView } from '@/components/home/HomeView';
import { CollapseButton, PanelNavProvider } from '@/components/ui/panel-ui';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1 },
  },
});

type PanelView = 'home' | AreaView;

/** Signed-out and loading screens: logo + collapse. */
function BrandBar() {
  return (
    <header className="flex h-[54px] shrink-0 items-center justify-end gap-2 pl-3.5 pr-2">
      <CollapseButton />
    </header>
  );
}

function PanelBody({
  view,
  chat,
  onOpen,
  onChat,
}: {
  view: PanelView;
  chat: ChatPlace;
  onOpen: (v: AreaView) => void;
  onChat: (place: ChatPlace) => void;
}) {
  const { user, loading } = useAuth();
  const { m } = useI18n();

  if (loading) {
    return (
      <div className="flex h-full flex-col">
        <BrandBar />
        <p className="px-3.5 py-3 text-xs text-p-muted">{m.nav.loadingApp}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-full flex-col">
        <BrandBar />
        <LoginForm />
      </div>
    );
  }

  if (view === 'home') return <HomeView onOpen={onOpen} onChat={onChat} />;
  if (view === 'bernticket') return <BernTicketBoard />;
  if (view === 'chat') return <ChatArea place={chat} onPlace={onChat} />;
  if (view === 'todo') return <ShiftHandoverBoard />;
  if (view === 'notes') return <ShiftNotesBoard />;
  if (view === 'complaints') return <ComplaintsBoard />;
  if (view === 'breakfastWishes') return <BreakfastWishesBoard />;
  if (view === 'emmaDisplay') return <EmmaDisplayView />;
  return <LoansBoard />;
}

function AppInner() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<PanelView>('home');
  const [chat, setChat] = useState<ChatPlace>({ side: 'team', personId: null });
  const isLogin = !loading && !user;
  const openChat = useCallback((place: ChatPlace) => {
    setChat(place);
    setView('chat');
  }, []);

  const inTeamChat = view === 'chat' && chat.side === 'team';
  useEffect(() => {
    window.parent.postMessage({ type: inTeamChat ? PANEL_MESSAGE.chatOpen : PANEL_MESSAGE.chatClosed }, '*');
  }, [inTeamChat]);

  const seen = usePanelSeen();
  const inPrivate = seen && !!user && view === 'chat' && chat.side === 'private';
  const { personId } = chat;
  useEffect(() => tellDirectShown(inPrivate ? { personId } : null), [inPrivate, personId]);
  // A click on the message in the corner of the page.
  useEffect(() => onOpenChat((personId) => openChat({ side: personId ? 'private' : 'team', personId })), [openChat]);

  const userId = user?.id;
  useEffect(() => {
    if (userId) void loadThemeOf(userId);
  }, [userId]);

  const nav = useMemo(
    () => ({
      back: () => setView('home'),
      collapse: () => window.parent.postMessage({ type: PANEL_MESSAGE.toggle }, '*'),
    }),
    [],
  );

  return (
    <PanelNavProvider value={nav}>
      <div className="flex h-full flex-col overflow-hidden bg-p-canvas text-[13px] text-p-text">
        <main className={clsx('min-h-0 flex-1 bg-p-canvas', isLogin ? 'overflow-y-auto' : 'overflow-hidden')}>
          <PanelBody view={user ? view : 'home'} chat={chat} onOpen={setView} onChat={openChat} />
        </main>
        {user && <AnnouncementGate />}
      </div>
    </PanelNavProvider>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppInner />
      </AuthProvider>
    </QueryClientProvider>
  );
}
