import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SUPPORTED_LOCALES } from '@housekeeping/shared';
import type { AnnouncementText } from '../translation/announcement-prompt';
import { TeamChatAnnouncementsService } from './team-chat-announcements.service';

type Row = {
  id: string;
  title: string;
  body: string;
  translations: object | null;
  authorId: string;
  createdAt: Date;
  expiresAt: Date;
  endedAt: Date | null;
  pollMultiple: boolean;
  options: { id: string; label: string; votes: { userId: string; user: { name: string } }[] }[];
  seenBy: { userId: string }[];
};
type Told = { userIds: string[]; translations: Record<string, AnnouncementText> };

const inDay = () => new Date(Date.now() + 86_400_000);

/** The announcements in memory. `answer` is what the translation says. */
function announcements(answer: (text: AnnouncementText) => Promise<Record<string, AnnouncementText> | null>) {
  const rows: Row[] = [];
  const told: Told[] = [];
  const events: string[] = [];
  const asked: AnnouncementText[] = [];
  const active = (r: Row) => !r.endedAt && r.expiresAt > new Date();
  const prisma = {
    teamChatAnnouncement: {
      create: async ({ data }: { data: any }) => {
        const row: Row = {
          ...data,
          id: `a${rows.length + 1}`,
          translations: null,
          createdAt: new Date(),
          endedAt: null,
          options: data.options.create.map((o: { label: string }, i: number) => ({ id: `o${i}`, label: o.label, votes: [] })),
          seenBy: [data.seenBy.create],
        };
        rows.push(row);
        return { ...row, author: { id: row.authorId, name: row.authorId } };
      },
      findFirst: async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id && active(r)) ?? null,
      findMany: async ({ where }: { where: { createdAt?: { lt: Date } } }) =>
        rows
          .filter((r) => active(r) && (!where.createdAt || r.createdAt < where.createdAt.lt))
          .map((r) => ({ ...r, author: { id: r.authorId, name: r.authorId } })),
      // Postgres does not keep the order of the keys.
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) =>
        Object.assign(rows.find((r) => r.id === where.id)!, data, data.translations && { translations: sortKeys(data.translations) }),
    },
  };
  const service = new TeamChatAnnouncementsService(
    prisma as never,
    { emitTeamChatAnnouncement: ({ id }: { id: string }) => events.push(id) } as never,
    { listChatReaders: async () => [{ id: 'ayse' }, { id: 'tom' }] } as never,
    {
      notifyAnnouncement: async ({ translations }: Told, _author: string, userIds: string[]) =>
        void told.push({ translations, userIds }),
      removeForAnnouncement: async () => {},
    } as never,
    {
      translateAnnouncement: async (text: AnnouncementText) => {
        asked.push(text);
        const byLocale = await answer(text);
        return { sourceLocale: 'de', byLocale: new Map(Object.entries(byLocale ?? {})), complete: byLocale !== null };
      },
    } as never,
  );
  const admin = { id: 'ada', name: 'Ada', role: 'ADMIN', preferredLocale: 'de' } as never;
  const reader = (preferredLocale: string, id = 'ayse') => ({ id, name: id, role: 'HOUSEKEEPER', preferredLocale }) as never;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  return { service, rows, told, events, asked, admin, reader, settle };
}

const sortKeys = (json: object): object =>
  JSON.parse(JSON.stringify(json), (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v,
  );

const party = () => ({ title: 'Weihnachtsessen', body: 'Freitag, 18 Uhr', expiresAt: inDay().toISOString(), pollOptions: ['Ja', 'Nein'] });
const turkish = { title: 'Noel yemeği', body: 'Cuma 18.00', answers: ['Evet', 'Hayır'] };

describe('announcements', () => {
  it('everybody reads title, text and answers in their language, the author as written', async () => {
    const { service, told, asked, admin, reader, settle } = announcements(async () => ({ tr: turkish }));
    const own = await service.create(party() as never, admin);
    assert.deepEqual([own.title, own.original], ['Weihnachtsessen', null]);
    await settle();
    assert.deepEqual(asked, [{ title: 'Weihnachtsessen', body: 'Freitag, 18 Uhr', answers: ['Ja', 'Nein'] }]);

    const [tr] = await service.listActive(reader('tr'));
    assert.deepEqual([tr!.title, tr!.body, tr!.poll!.options.map((o) => o.label)], ['Noel yemeği', 'Cuma 18.00', ['Evet', 'Hayır']]);
    assert.deepEqual(tr!.original, { title: 'Weihnachtsessen', body: 'Freitag, 18 Uhr', answers: ['Ja', 'Nein'] });
    const [de] = await service.listActive(reader('de'));
    assert.deepEqual([de!.title, de!.original], ['Weihnachtsessen', null]);
    const [author] = await service.listActive({ id: 'ada', role: 'ADMIN', preferredLocale: 'tr' } as never);
    assert.equal(author!.title, 'Weihnachtsessen');

    assert.deepEqual([told[0]!.translations.tr, told[0]!.userIds], [turkish, ['ayse', 'tom']]);
  });

  it('nobody hears of it before it is translated, and nobody at all once it is ended', async () => {
    let finish = (_: Record<string, AnnouncementText>) => {};
    const { service, told, events, admin, settle } = announcements(() => new Promise((resolve) => (finish = resolve)));
    await service.create(party() as never, admin);
    await settle();
    assert.deepEqual([events, told], [[], []]);
    finish({ tr: turkish });
    await settle();
    assert.deepEqual([events, told.length], [['a1'], 1]);

    await service.create(party() as never, admin);
    await settle();
    await service.end('a2', admin);
    finish({ tr: turkish });
    await settle();
    assert.equal(told.length, 1);
  });

  it('whoever closed the window already gets no notification for it', async () => {
    const { service, rows, told, admin, settle } = announcements(async () => {
      rows[0]!.seenBy.push({ userId: 'tom' });
      return {};
    });
    await service.create(party() as never, admin);
    await settle();
    assert.deepEqual(told[0]!.userIds, ['ayse']);
  });

  it('goes out as written when Claude cannot be reached, and is made up for after a start', async () => {
    let works = false;
    const { service, rows, told, events, asked, admin, reader, settle } = announcements(async () => (works ? { tr: turkish } : null));
    await service.create(party() as never, admin);
    await settle();
    assert.deepEqual([told.length, told[0]!.translations], [1, {}]);
    assert.equal((await service.listActive(reader('tr')))[0]!.title, 'Weihnachtsessen');

    works = true;
    const later = new Date(Date.now() + 1000);
    await service.translateMissed(later);
    assert.equal((await service.listActive(reader('tr')))[0]!.title, 'Noel yemeği');
    assert.deepEqual(Object.keys(rows[0]!.translations!).sort(), [...SUPPORTED_LOCALES].sort());
    assert.deepEqual([events.length, told.length], [2, 1]);

    await service.translateMissed(later);
    assert.equal(asked.length, 2);
  });
});
