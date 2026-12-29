import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { localizeTeamChatMessage, mergeTeamChatMessage, SUPPORTED_LOCALES } from '@housekeeping/shared';
import type { TranslateOptions } from '../translation/translation.service';
import { TeamChatService } from './team-chat.service';

type Row = { id: string; body: string; authorId: string; replyToId: string | null; createdAt: Date; deletedAt: Date | null; sourceLocale?: string };

/** The team chat with its messages and translations in memory. `answer` is what the translation says. */
function chat(answer: (body: string) => Promise<{ sourceLocale: string | null; byLocale: Record<string, string>; complete?: boolean }>) {
  const rows: Row[] = [];
  const stored = new Map<string, Record<string, string>>();
  const sent: { id: string; body: string; replyTo?: { body: string } | null; translationsByLocale: Record<string, string> }[] = [];
  const asked: { body: string; options: TranslateOptions }[] = [];
  const full = (row: Row | undefined): object | null =>
    row
      ? {
          ...row,
          photoS3Key: null,
          photoS3Keys: [],
          author: { id: row.authorId, name: row.authorId, titlePrefix: '', avatarS3Key: null },
          replyTo: row.replyToId ? full(rows.find((r) => r.id === row.replyToId)) : null,
          reactions: [],
          mentions: [],
        }
      : null;
  let now = Date.parse('2026-12-29T10:00:00Z');
  const prisma = {
    teamChatMessage: {
      create: async ({ data }: { data: Row }) => {
        rows.push({ ...data, id: `m${rows.length + 1}`, createdAt: new Date((now += 1000)), deletedAt: null });
        return full(rows.at(-1));
      },
      findUnique: async ({ where }: { where: { id: string } }) => full(rows.find((r) => r.id === where.id)),
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) =>
        Object.assign(rows.find((r) => r.id === where.id)!, data),
      findMany: async ({ where, take }: { where: { createdAt?: { lt: Date }; OR?: unknown }; take: number }) =>
        rows
          .filter((r) => !r.deletedAt && (!where.createdAt || r.createdAt < where.createdAt.lt))
          .filter((r) => !where.OR || SUPPORTED_LOCALES.some((l) => !(l in (stored.get(r.id) ?? {}))))
          .reverse()
          .slice(0, take)
          .map(full),
    },
    teamChatMessageTranslation: {
      findUnique: async ({ where: { messageId_locale: at } }: { where: { messageId_locale: { messageId: string; locale: string } } }) => {
        const body = stored.get(at.messageId)?.[at.locale];
        return body === undefined ? null : { body };
      },
      findMany: async ({ where }: { where: { messageId: string | { in: string[] }; locale?: string } }) =>
        [...stored]
          .filter(([id]) => (typeof where.messageId === 'string' ? id === where.messageId : where.messageId.in.includes(id)))
          .flatMap(([messageId, texts]) => Object.entries(texts).map(([locale, body]) => ({ messageId, locale, body })))
          .filter((t) => !where.locale || t.locale === where.locale),
      upsert: async ({ create }: { create: { messageId: string; locale: string; body: string } }) =>
        stored.set(create.messageId, { ...stored.get(create.messageId), [create.locale]: create.body }),
    },
    user: { findMany: async () => [] },
    $transaction: (work: Promise<unknown>[]) => Promise.all(work),
  };
  const service = new TeamChatService(
    prisma as never,
    { emitTeamChatMessage: (m: (typeof sent)[number]) => sent.push(m) } as never,
    {} as never,
    {} as never,
    { notifyTeamChatMention: async () => {}, notifyTeamChatMessage: async () => {} } as never,
    {
      translateChatBodyToAllLocales: async (body: string, options: TranslateOptions) => {
        asked.push({ body, options });
        const { sourceLocale, byLocale, complete = true } = await answer(body);
        return { sourceLocale, byLocale: new Map(Object.entries(byLocale)), complete };
      },
    } as never,
  );
  const user = (id: string, preferredLocale: string) => ({ id, name: id, preferredLocale }) as never;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  return { service, rows, stored, sent, asked, user, settle };
}

const toTurkish = async (body: string) => ({ sourceLocale: 'de', byLocale: { tr: `tr: ${body}`, en: `en: ${body}` } });

describe('translations in the team chat', () => {
  it('a Turkish reader gets German with "ü" in Turkish, a German reader as it was written', async () => {
    const { service, user, settle, stored, rows } = chat(toTurkish);
    await service.create('Tür 204 defekt', user('sam', 'de'));
    await settle();
    const [turkish] = await service.list(10, user('ali', 'tr'));
    assert.deepEqual([turkish!.body, turkish!.bodyTranslated, turkish!.isTranslated], ['tr: Tür 204 defekt', 'Tür 204 defekt', true]);
    const [german] = await service.list(10, user('eva', 'de'));
    assert.deepEqual([german!.body, german!.isTranslated], ['Tür 204 defekt', false]);
    assert.equal(rows[0]!.sourceLocale, 'de');
    assert.deepEqual(Object.keys(stored.get('m1')!).sort(), [...SUPPORTED_LOCALES].sort());
  });

  it('a translation that comes late still reaches the open chats, unless the message is deleted', async () => {
    let arrive = () => {};
    const late = new Promise<void>((resolve) => (arrive = resolve));
    const { service, user, settle, sent, rows } = chat(async (body) => (await late, toTurkish(body)));
    await service.create('Bitte Müll holen', user('sam', 'de'));
    await service.create('Falscher Chat', user('sam', 'de'));
    assert.deepEqual(sent.map((m) => m.translationsByLocale), [{}, {}]);
    rows[1]!.deletedAt = new Date();
    arrive();
    await settle();
    assert.deepEqual(sent.slice(2).map((m) => [m.id, m.translationsByLocale.tr]), [['m1', 'tr: Bitte Müll holen']]);
  });

  it('the message that is answered is translated as well, and helps to understand the answer', async () => {
    const { service, user, settle, sent, asked } = chat(toTurkish);
    await service.create('Bin im 3. Stock', user('sam', 'de'));
    await service.create('305 fertig?', user('eva', 'de'));
    await settle();
    const own = await service.create('Noch nicht', user('sam', 'tr'), 'm2');
    await settle();
    assert.equal(own.replyTo!.body, 'tr: 305 fertig?');
    const live = sent.findLast((m) => m.id === 'm3')!;
    assert.equal(localizeTeamChatMessage(live as never, 'tr').replyTo!.body, 'tr: 305 fertig?');
    assert.equal(localizeTeamChatMessage(live as never, 'de').replyTo!.body, '305 fertig?');
    assert.deepEqual(asked.at(-1)!.options.context, {
      replyTo: '305 fertig?',
      before: [{ sameAuthor: true, text: 'Bin im 3. Stock' }],
    });
  });

  it('after a start only messages that lack a language are translated, and not for long without Claude', async () => {
    let up = false;
    const { service, user, settle, asked, stored } = chat(async (body) =>
      up ? toTurkish(body) : { sourceLocale: null, byLocale: {}, complete: false },
    );
    for (const text of ['eins', 'zwei', 'drei', 'vier']) await service.create(text, user('sam', 'de'));
    await settle();
    asked.length = 0;
    await service.translateMissed(new Date('2026-12-29T12:00:00Z'));
    assert.deepEqual(asked.map((a) => a.body), ['vier', 'drei', 'zwei']);
    up = true;
    await service.translateMissed(new Date('2026-12-29T12:00:00Z'));
    assert.equal(stored.get('m1')!.tr, 'tr: eins');
    asked.length = 0;
    await service.translateMissed(new Date('2026-12-29T12:00:00Z'));
    assert.deepEqual(asked, []);
  });

  it('late translations keep the reactions that came in between', () => {
    const author = { id: 'sam' };
    const shown = { id: 'm1', body: 'Müll', author, reactions: [{ emoji: '👍', count: 1 }] };
    const late = localizeTeamChatMessage({ id: 'm1', body: 'Müll', author, reactions: [], translationsByLocale: { tr: 'Çöp' } }, 'tr');
    const [merged] = mergeTeamChatMessage([shown], late as never);
    assert.deepEqual([merged!.body, merged!.reactions.length], ['Çöp', 1]);
  });
});
