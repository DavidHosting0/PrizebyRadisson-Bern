import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isAllowedTeamChatUploadMime,
  isTeamChatPhotoTooLarge,
  isTeamChatStoredMediaTooLarge,
  isTeamChatVideoContentType,
  isTeamChatVideoFile,
  isTeamChatVideoUrl,
  mergeTeamChatMessage,
  orderTeamChatWindow,
  rejectTeamChatMediaFile,
  sniffTeamChatMediaPrefix,
  TEAM_CHAT_MAX_STORED_PHOTO_BYTES,
  TEAM_CHAT_MAX_STORED_VIDEO_BYTES,
} from '@housekeeping/shared';
import { TeamChatService } from './team-chat.service';

describe('team chat media guards', () => {
  it('allows videos within the source size cap', () => {
    assert.equal(
      rejectTeamChatMediaFile({ type: 'video/mp4', name: 'clip.mp4', size: 1_000_000 }),
      null,
    );
    assert.equal(
      rejectTeamChatMediaFile({ type: '', name: 'IMG_1234.MOV', size: 1_000_000 }),
      null,
    );
    assert.equal(isTeamChatVideoFile({ type: 'video/mp4', name: 'a.mp4' }), true);
  });

  it('allows normal photos', () => {
    assert.equal(
      rejectTeamChatMediaFile({ type: 'image/jpeg', name: 'room.jpg', size: 800_000 }),
      null,
    );
    assert.equal(
      rejectTeamChatMediaFile({ type: 'image/heic', name: 'IMG_1.HEIC', size: 2_000_000 }),
      null,
    );
  });

  it('rejects oversized source files and non-media', () => {
    assert.equal(
      rejectTeamChatMediaFile({ type: 'image/jpeg', name: 'huge.jpg', size: 40 * 1024 * 1024 }),
      'tooLarge',
    );
    assert.equal(
      rejectTeamChatMediaFile({
        type: 'video/mp4',
        name: 'huge.mp4',
        size: 300 * 1024 * 1024,
      }),
      'tooLarge',
    );
    assert.equal(
      rejectTeamChatMediaFile({ type: 'application/pdf', name: 'x.pdf', size: 1000 }),
      'notSupported',
    );
  });

  it('allows jpeg/png/webp and compressed video mime for presign', () => {
    assert.equal(isAllowedTeamChatUploadMime('image/jpeg'), true);
    assert.equal(isAllowedTeamChatUploadMime('image/png; charset=binary'), true);
    assert.equal(isAllowedTeamChatUploadMime('image/heic'), false);
    assert.equal(isAllowedTeamChatUploadMime('video/mp4'), true);
    assert.equal(isAllowedTeamChatUploadMime('video/webm'), true);
  });

  it('sniffs jpeg vs mp4 ftyp vs heic ftyp', () => {
    assert.equal(sniffTeamChatMediaPrefix(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)), 'image');
    const mp4 = new Uint8Array(12);
    mp4.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]); // ftyp isom
    assert.equal(sniffTeamChatMediaPrefix(mp4), 'video');
    const heic = new Uint8Array(12);
    heic.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]); // ftyp heic
    assert.equal(sniffTeamChatMediaPrefix(heic), 'image');
  });

  it('treats stored objects over the chat media caps as too large', () => {
    assert.equal(isTeamChatPhotoTooLarge(TEAM_CHAT_MAX_STORED_PHOTO_BYTES + 1), true);
    assert.equal(isTeamChatPhotoTooLarge(400_000), false);
    assert.equal(
      isTeamChatStoredMediaTooLarge(TEAM_CHAT_MAX_STORED_VIDEO_BYTES + 1, 'video/webm'),
      true,
    );
    assert.equal(isTeamChatStoredMediaTooLarge(5_000_000, 'video/mp4', 'team-chat/a.mp4'), false);
    assert.equal(isTeamChatVideoContentType('video/mp4'), true);
    assert.equal(isTeamChatVideoContentType('image/jpeg'), false);
    assert.equal(isTeamChatVideoUrl('https://cdn/x/team-chat/a.webm?X-Amz=1'), true);
    assert.equal(isTeamChatVideoUrl('https://cdn/x/team-chat/a.jpg'), false);
  });

  it('returns the newest window in chronological order for the chat UI', () => {
    const newestFirst = [{ id: 'c' }, { id: 'b' }, { id: 'a' }];
    assert.deepEqual(
      orderTeamChatWindow(newestFirst, 'asc').map((r) => r.id),
      ['a', 'b', 'c'],
    );
    assert.deepEqual(
      orderTeamChatWindow(newestFirst, 'desc').map((r) => r.id),
      ['c', 'b', 'a'],
    );
  });
});

describe('mergeTeamChatMessage', () => {
  it('appends a new server message and replaces a matching temp row', () => {
    const temp = { id: 'temp-1', body: 'Hallo', author: { id: 'u1' } };
    const server = { id: 'real-1', body: 'Hallo', author: { id: 'u1' } };
    assert.deepEqual(mergeTeamChatMessage([temp], server), [server]);
    assert.deepEqual(mergeTeamChatMessage([], server), [server]);
  });

  it('replaces photo-only optimistic rows', () => {
    const temp = { id: 'temp-2', body: '', photoUrl: 'blob:x', author: { id: 'u1' } };
    const server = { id: 'real-2', body: '', photoUrl: 'https://cdn/p.jpg', author: { id: 'u1' } };
    assert.deepEqual(mergeTeamChatMessage([temp], server), [server]);
  });
});

describe('photos sent one after the other', () => {
  /** The chat with an empty history. `post` waits until everybody has been told. */
  function chat() {
    const rows: Record<string, unknown>[] = [];
    const told: string[] = [];
    let now = Date.parse('2026-12-28T10:00:00Z');
    const prisma = {
      teamChatMessage: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const author = { id: data.authorId, name: data.authorId, titlePrefix: '', avatarS3Key: null };
          const row = { ...data, id: `m${rows.length + 1}`, createdAt: new Date(now), deletedAt: null, author, replyTo: null, reactions: [], mentions: [] };
          rows.push(row);
          return row;
        },
        findUnique: async ({ where }: { where: { id: string } }) => rows.find((r) => r.id === where.id),
        findMany: async ({ where }: { where: { createdAt: { lt: Date } } }) =>
          rows.filter((r) => !r.deletedAt && (r.createdAt as Date) < where.createdAt.lt).reverse(),
      },
      teamChatMessageTranslation: { findMany: async () => [] },
      user: { findMany: async () => [] },
    };
    const service = new TeamChatService(
      prisma as never,
      { emitTeamChatMessage: () => {} } as never,
      { presignGet: async (key: string) => ({ url: key }), headObject: async () => null, getObjectPrefix: async () => null } as never,
      {} as never,
      {
        notifyTeamChatMention: async () => {},
        notifyTeamChatMessage: async (m: { id: string; mediaKeys: string[] }) => told.push(`${m.id}: ${m.mediaKeys.length}`),
        updateAlbum: async (id: string, keys: string[]) => told.push(`${id} now ${keys.map((k) => k.slice(10)).join('')}`),
      } as never,
      { detectLocale: () => 'de', translateToAllLocales: async () => ({}) } as never,
    );
    Object.assign(service, { ensureMessageFullyTranslated: async () => true });
    const post = async (author: string, body: string, photos: string, seconds: number, replyTo?: string) => {
      now += seconds * 1000;
      const user = { id: author, name: author, preferredLocale: 'de' };
      await service.create(body, user as never, replyTo, [], [...photos].map((p) => `team-chat/${p}`));
      await new Promise((r) => setTimeout(r, 5));
    };
    return { post, told, rows };
  }

  it('are announced once, however many follow', async () => {
    const { post, told } = chat();
    for (const p of 'abcdefgh') await post('sam', '', p, 60);
    assert.deepEqual([told[0], told.length, told.at(-1)], ['m1: 1', 8, 'm1 now abcdefgh']);
  });

  it('are announced again after a pause, a word or somebody else', async () => {
    const { post, told, rows } = chat();
    await post('sam', '', 'abc', 0);
    await post('sam', '', 'd', 121);
    await post('jane', '', 'e', 5);
    await post('sam', '', 'f', 5);
    await post('sam', 'Zimmer 204', 'g', 5);
    await post('sam', '', 'h', 5);
    await post('sam', '', 'i', 5, 'm1');
    assert.deepEqual(told, ['m1: 3', 'm2: 1', 'm3: 1', 'm4: 1', 'm5: 1', 'm6: 1', 'm7: 1']);
    rows[6]!.deletedAt = new Date();
    await post('sam', '', 'j', 5);
    assert.equal(told.at(-1), 'm6 now hj', 'a deleted message is not in between');
  });
});
