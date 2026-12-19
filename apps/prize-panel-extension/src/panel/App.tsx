import { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import clsx from 'clsx';
import { AuthProvider, useAuth } from '@/lib/auth-context';
import { PANEL_MESSAGE } from '@/lib/storage';
import { useI18n } from '@/i18n';
import { BrandLogo } from '@/components/BrandLogo';
import { LoginForm } from '@/components/LoginForm';
import { ShiftHandoverBoard } from '@/components/ShiftHandoverBoard';
import { ShiftNotesBoard } from '@/components/ShiftNotesBoard';
import { ComplaintsBoard } from '@/components/ComplaintsBoard';
import { BreakfastWishesBoard } from '@/components/BreakfastWishesBoard';
import { LoansBoard } from '@/components/LoansBoard';
import { TeamChatBoard } from '@/components/TeamChatBoard';
import { AnnouncementGate } from '@/components/team-chat/Announcements';
import { BernTicketBoard } from '@/components/BernTicketBoard';
import { EmmaDisplayView } from '@/components/home/EmmaDisplayView';
import { HomeView, type AreaView } from '@/components/home/HomeView';
import { HeaderButton, Icon, PanelNavProvider, usePanelNav } from '@/components/ui/panel-ui';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1 },
  },
});

type PanelView = 'home' | AreaView;

/** Signed-out and loading screens: logo + collapse. */
function BrandBar() {
  const { m } = useI18n();
  const nav = usePanelNav();
  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-2 pl-3.5 pr-1">
      <BrandLogo compact onDark className="opacity-90" />
      <HeaderButton label={m.nav.collapse} onClick={nav.collapse}>
        <Icon name="chevronRight" size={16} />
      </HeaderButton>
    </header>
  );
}

function PanelBody({ view, onOpen }: { view: PanelView; onOpen: (v: AreaView) => void }) {
  const { user, loading } = useAuth();
  const { m } = useI18n();

  if (loading) {
    return (
      <div className="flex h-full flex-col">
        <BrandBar />
        <p className="px-3.5 py-3 text-xs text-sidebar-muted">{m.nav.loadingApp}</p>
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

  if (view === 'home') return <HomeView onOpen={onOpen} />;
  if (view === 'bernticket') return <BernTicketBoard />;
  if (view === 'chat') return <TeamChatBoard />;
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
  const isLogin = !loading && !user;

  useEffect(() => {
    const type = view === 'chat' ? PANEL_MESSAGE.chatOpen : PANEL_MESSAGE.chatClosed;
    window.parent.postMessage({ type }, '*');
  }, [view]);

  const nav = useMemo(
    () => ({
      back: () => setView('home'),
      collapse: () => window.parent.postMessage({ type: PANEL_MESSAGE.toggle }, '*'),
    }),
    [],
  );

  return (
    <PanelNavProvider value={nav}>
      <div className="flex h-full flex-col overflow-hidden bg-sidebar text-[13px] text-slate-100">
        <main className={clsx('min-h-0 flex-1 bg-sidebar', isLogin ? 'overflow-y-auto' : 'overflow-hidden')}>
          <PanelBody view={user ? view : 'home'} onOpen={setView} />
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
