/** Private chats: who can reach what, on a faked database. All names are invented. */
import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NotificationType, UserRole, UserTitlePrefix } from '@prisma/client';
import {
  arrangeDirectChats,
  type DirectChatDto,
  directFileExtension,
  directUnreadTotal,
  formatFileSize,
  rejectDirectChatFile,
} from '@housekeeping/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { PermissionsService } from '../permissions/permissions.service';
import { type PushPayload, pushPicturePath } from '../push/push.service';
import { DirectChatService, pairKeyOf } from './direct-chat.service';

const person = (id: string, more = {}) => ({
  id,
  name: id,
  isActive: true,
  role: UserRole.RECEPTION,
  titlePrefix: UserTitlePrefix.RECEPTION,
  preferredLocale: 'de',
  permissionGrants: [],
  roleAssignments: [{ role: { permissions: [{ permission: 'TEAM_CHAT_READ' }] } }],
  ...more,
});
const people = [
  person('lena'),
  person('tom'),
  person('ada', { role: UserRole.ADMIN, titlePrefix: UserTitlePrefix.ADMIN }),
  person('gone', { isActive: false }),
];

/** One chat between Lena and Tom with one message of Lena in it. */
function chat() {
  const conversation = {
    id: 'c1',
    pairKey: pairKeyOf('tom', 'lena'),
    members: [{ userId: 'lena' }, { userId: 'tom' }],
  };
  const message = { id: 'm1', conversationId: 'c1', authorId: 'lena', deletedAt: null };
  const created: string[] = [];
  const prisma = {
    user: { findUnique: async ({ where }: { where: { id: string } }) => people.find((p) => p.id === where.id) ?? null },
    directConversation: {
      findFirst: async ({ where }: { where: { pairKey: string; members: { some: { userId: string } } } }) =>
        where.pairKey === conversation.pairKey &&
        conversation.members.some((m) => m.userId === where.members.some.userId)
          ? conversation
          : null,
      findUnique: async ({ where }: { where: { pairKey: string } }) =>
        where.pairKey === conversation.pairKey ? conversation : null,
      create: async ({ data }: { data: { pairKey: string } }) => {
        created.push(data.pairKey);
        return { id: `new-${created.length}` };
      },
    },
    directMessage: {
      findFirst: async ({ where }: { where: { id: string; conversationId: string } }) =>
        where.id === message.id && where.conversationId === message.conversationId ? message : null,
    },
  };
  const s3 = {
    buildDirectChatKey: (id: string, ext: string) => `direct-chat/${id}/x.${ext}`,
    isDirectChatKey: (key: string, id: string) => key.startsWith(`direct-chat/${id}/`),
    presignPut: async (key: string) => ({ url: `https://files/${key}` }),
  };
  const service = new DirectChatService(
    prisma as never,
    {} as never,
    s3 as never,
    new PermissionsService(prisma as never),
    {} as never,
    {} as never,
  );
  return { service, created };
}
const as = (id: string) => people.find((p) => p.id === id) as never;
const status = (code: number) => (e: { getStatus?: () => number }) => e.getStatus?.() === code;

test('nobody but the two people reaches a chat, an admin neither', async () => {
  const { service } = chat();
  for (const other of ['lena', 'tom']) {
    assert.deepEqual(await service.messages(as('ada'), other), { messages: [], otherReadAt: null, hasMore: false });
    await assert.rejects(service.remove(as('ada'), other, 'm1'), status(404));
    await assert.rejects(service.toggleReaction(as('ada'), other, 'm1', '👍'), status(404));
    await assert.rejects(service.read(as('ada'), other, 'm1'), status(404));
    await assert.rejects(service.send(as('ada'), other, { body: 'x', replyToId: 'm1' }), status(400));
  }
});

test('only the author deletes a message', async () => {
  await assert.rejects(chat().service.remove(as('tom'), 'lena', 'm1'), status(403));
});

test('nobody writes to themselves, to an account that is gone or to one that does not exist', async () => {
  const { service, created } = chat();
  for (const other of ['lena', 'gone', 'nobody']) {
    await assert.rejects(service.send(as('lena'), other, { body: 'x' }), status(400));
  }
  assert.deepEqual(created, []);
});

test('files belong to the chat they were uploaded for, and programs are refused', async () => {
  const { service } = chat();
  const { key, contentType } = await service.presign(as('lena'), 'tom', { name: 'Plan.xlsx', contentType: 'text/html', size: 10 });
  assert.equal(key, 'direct-chat/c1/x.xlsx');
  assert.equal(contentType, 'application/octet-stream');
  await assert.rejects(service.presign(as('lena'), 'tom', { name: 'setup.exe', size: 10 }), status(400));
  const stolen = [{ key, name: 'Plan.xlsx' }];
  await assert.rejects(service.send(as('lena'), 'ada', { attachments: stolen }), status(400));
});

test('which files can be sent', () => {
  const mb = 1024 * 1024;
  assert.equal(rejectDirectChatFile({ name: 'Plan.pdf', size: 25 * mb }), null);
  assert.equal(rejectDirectChatFile({ name: 'Plan.pdf', size: 25 * mb + 1 }), 'tooLarge');
  assert.equal(rejectDirectChatFile({ name: 'leer.txt', size: 0 }), 'empty');
  for (const name of ['a.EXE', 'rechnung.pdf.js', 'x.bat. .', 'seite.html', 'bild.svg']) {
    assert.equal(rejectDirectChatFile({ name, size: 1 }), 'notAllowed', name);
  }
  assert.equal(directFileExtension('Dienst.Plan.xlsx'), 'XLSX');
  assert.equal(directFileExtension('ohne'), '');
  assert.equal(formatFileSize(10), '1 KB');
  assert.equal(formatFileSize(2.44 * mb, 'de'), '2,4 MB');
});

test('the list: pinned on top, then the newest, then everyone else by name', () => {
  const entry = (name: string, at?: string, more: Partial<DirectChatDto> = {}): DirectChatDto => ({
    person: { id: name, name, titlePrefix: 'CLEANER', avatarUrl: null },
    canWrite: true,
    pinned: false,
    muted: false,
    unread: 0,
    marked: false,
    last: at ? { id: at, mine: false, body: '', attachment: null, deleted: false, createdAt: at, read: false } : null,
    ...more,
  });
  const chats = [
    entry('Zoé'),
    entry('Alt', '2026-01-01', { unread: 2 }),
    entry('Neu', '2026-01-03', { marked: true }),
    entry('Fest', undefined, { pinned: true }),
    entry('Oben', '2026-01-02', { pinned: true, unread: 1, marked: true }),
    entry('Bea'),
  ];
  const names = (query?: string) =>
    Object.values(arrangeDirectChats(chats, query, () => 'Housekeeping')).map((g) => g.map((c) => c.person.name));
  assert.deepEqual(names(), [['Oben', 'Fest'], ['Neu', 'Alt'], ['Bea', 'Zoé']]);
  assert.deepEqual(names('zoe house'), [[], [], ['Zoé']]);
  assert.equal(directUnreadTotal(chats), 4);
});

test('the bell keeps one entry per person, whatever the setting for the team chat is', async () => {
  let rows: { userId: string; type: string; title: string; body: string; linkPath: string; metadata: { authorId: string } }[] = [];
  const prisma = {
    user: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) => people.filter((p) => where.id.in.includes(p.id)),
    },
    notification: {
      deleteMany: async ({ where }: { where: { userId: string; type: string; metadata: { equals: string } } }) => {
        rows = rows.filter(
          (r) => !(r.userId === where.userId && r.type === where.type && r.metadata.authorId === where.metadata.equals),
        );
      },
      createManyAndReturn: async ({ data }: { data: typeof rows }) => {
        rows.push(...data);
        return data.map((d, i) => ({ ...d, id: `n${i}`, readAt: null, createdAt: new Date() }));
      },
      groupBy: async () => [],
    },
  };
  const sent: PushPayload[] = [];
  const service = new NotificationsService(
    prisma as never,
    { emitToUser: () => {} } as never,
    { sendToUsers: async (messages: { payload: PushPayload }[]) => void sent.push(...messages.map((m) => m.payload)) } as never,
    { presignGet: async (key: string) => ({ url: `https://files/${key}` }) } as never,
  );
  const from = (authorId: string, id: string, text: string, file?: string) =>
    service.notifyDirectMessage(
      {
        id,
        authorId,
        authorName: authorId,
        authorAvatarKey: `avatars/${authorId}.jpg`,
        text,
        translations: {},
        attachment: file ? { kind: 'FILE', name: file } : null,
      },
      'lena',
    );
  await from('tom', '1', 'Hallo');
  await from('ada', '2', '', 'Plan.pdf');
  await from('tom', '3', 'Bist du da?');
  assert.ok(rows.every((r) => r.type === NotificationType.DIRECT_MESSAGE));
  assert.deepEqual(
    rows.map((r) => [r.title, r.body, r.linkPath]),
    [
      ['ada · Privat', 'Datei: Plan.pdf', '/r/chat?with=ada'],
      ['tom · Privat', 'Bist du da?', '/r/chat?with=tom'],
    ],
  );

  // On the phone: one message per person, with their picture. The team chat's button "Antworten" and
  // its joined message must never appear here, or a private answer would go to everyone.
  await new Promise(setImmediate);
  assert.deepEqual(sent.map((p) => p.tag), ['hk-direct-tom', 'hk-direct-ada', 'hk-direct-tom']);
  assert.ok(sent.every((p) => !p.buttons && !p.group));
  assert.equal(sent[0]!.person?.picture, pushPicturePath('avatars/tom.jpg'));
});
