import { directUnreadTotal } from '@housekeeping/shared';
import { TeamChatBoard } from '@/components/TeamChatBoard';
import { OpenStripButton } from '@/components/team-chat/ChatFeed';
import { AreaHeader, CountBadge, Segmented } from '@/components/ui/panel-ui';
import { useDirectChats } from '@/lib/direct-chats';
import { useI18n } from '@/i18n';
import { PrivateChatList } from './PrivateChatList';
import { PrivateTalk } from './PrivateTalk';

export type ChatPlace = {
  side: 'team' | 'private';
  /** Open private chat; without one the list is shown. */
  personId: string | null;
};

/** The chat of the panel: the team chat everybody reads, and the private ones. */
export function ChatArea({ place, onPlace }: { place: ChatPlace; onPlace: (place: ChatPlace) => void }) {
  const { m } = useI18n();
  const { data: chats } = useDirectChats('chat');
  const switcher = (
    <div className="mx-2.5 mb-1.5 flex shrink-0 gap-1.5">
      <Segmented
        className="min-w-0 flex-1"
        value={place.side}
        onChange={(side) => onPlace({ side, personId: null })}
        options={[
          ['team', m.direct.team],
          [
            'private',
            <span key="private" className="inline-flex items-center gap-1.5">
              {m.direct.private}
              <CountBadge count={directUnreadTotal(chats)} />
            </span>,
          ],
        ]}
      />
      <OpenStripButton onOpen={() => onPlace({ side: 'team', personId: null })} />
    </div>
  );

  if (place.side === 'team') return <TeamChatBoard top={switcher} />;
  return (
    <div className="relative flex h-full min-h-0 flex-col bg-p-canvas">
      {/* Stays below an open chat, so it is still where it was on the way back; keys do not reach it there. */}
      <div className="flex min-h-0 flex-1 flex-col" {...(place.personId ? { inert: '' } : null)}>
        <AreaHeader title={m.nav.chatTitle} />
        {switcher}
        <PrivateChatList onOpen={(personId) => onPlace({ side: 'private', personId })} />
      </div>
      {place.personId && (
        <PrivateTalk
          key={place.personId}
          personId={place.personId}
          onBack={() => onPlace({ side: 'private', personId: null })}
        />
      )}
    </div>
  );
}
