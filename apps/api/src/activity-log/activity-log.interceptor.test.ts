import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Controller, Delete, ExecutionContext, Get, Post, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of, throwError } from 'rxjs';
import { ActivityLogInterceptor } from './activity-log.interceptor';
import { ActivityLogService } from './activity-log.service';
import { ActivityTargetResolver } from './activity-targets';
import { LoginFailedException } from '../auth/login-failed.exception';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

@Controller('rooms')
class FakeRoomsController {
  @Post(':roomId/mark-clean')
  markClean() {}
}

@Controller('auth')
class FakeAuthController {
  @Post('login')
  login() {}
  @Post('refresh')
  refresh() {}
  @Post('logout')
  logout() {}
  @Get('me')
  me() {}
}

@Controller('puzzle')
class FakePuzzleController {
  @Get('tickets/:id')
  ticket() {}
}

@Controller('team-chat')
class FakeChatController {
  @Post('messages')
  post() {}
  @Delete('messages/:messageId')
  deleteMessage() {}
}

type Row = Record<string, unknown>;

function setup() {
  const rows: Row[] = [];
  const calls: string[] = [];
  const prisma = {
    room: { findUnique: async () => ({ roomNumber: '214' }) },
    user: {
      findUnique: async ({ where }: { where: { email?: string } }) =>
        where.email === 'maria@hotel.ch' ? { id: 'u1', email: 'maria@hotel.ch', name: 'Maria Muster' } : null,
    },
    refreshToken: {
      findFirst: async () => ({ sessionId: 's9', user: { id: 'u2', email: 'bea@hotel.ch', name: 'Bea Beispiel' } }),
    },
    puzzelTicket: { findFirst: async () => ({ reference: '4711', subject: 'Späte Anreise' }) },
    teamChatMessage: {
      findUnique: async () => {
        calls.push('lookup message');
        return { body: 'Lift ist defekt', author: { name: 'Carla' } };
      },
    },
    activityLog: {
      create: async ({ data }: { data: Row }) => {
        rows.push(data);
        return data;
      },
      findFirst: async () => null,
    },
  };
  const service = new ActivityLogService(prisma as never);
  const resolver = new ActivityTargetResolver(prisma as never);
  const interceptor = new ActivityLogInterceptor(service, resolver, new Reflector());
  return { rows, calls, interceptor };
}

function context(
  controller: object,
  handler: (...args: never[]) => unknown,
  req: Record<string, unknown>,
  statusCode = 200,
): ExecutionContext {
  const request = {
    headers: { 'user-agent': IPHONE },
    params: {},
    body: {},
    originalUrl: '/api/v1/test',
    ip: '10.0.0.5',
    ...req,
  };
  return {
    getType: () => 'http',
    getClass: () => controller,
    getHandler: () => handler,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({ statusCode }) }),
  } as unknown as ExecutionContext;
}

const maria = { id: 'u1', email: 'maria@hotel.ch', name: 'Maria Muster', sessionId: 's1' };

async function settle() {
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
}

test('a room marked clean becomes a readable sentence', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeRoomsController, FakeRoomsController.prototype.markClean, {
    method: 'POST',
    user: maria,
    params: { roomId: 'room-1' },
  });
  await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ ok: true }) }));
  await settle();

  assert.equal(rows.length, 1);
  const row = rows[0]!;
  assert.equal(row.summary, 'hat Zimmer 214 als sauber gemeldet');
  assert.equal(row.actorName, 'Maria Muster');
  assert.equal(row.area, 'ROOMS');
  assert.equal(row.importance, 'NORMAL');
  assert.equal(row.kind, 'CHANGE');
  assert.equal(row.targetLabel, 'Zimmer 214');
  assert.equal(row.resourceType, 'room');
  assert.equal(row.resourceId, 'room-1');
  assert.equal(row.device, 'iPhone · Safari');
  assert.equal(row.ipAddress, '10.0.0.5');
  assert.equal(row.sessionId, 's1');
});

test('token refresh is not logged', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeAuthController, FakeAuthController.prototype.refresh, { method: 'POST' });
  await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({}) }));
  await settle();
  assert.equal(rows.length, 0);
});

test('normal page loads (GET) are not logged', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeAuthController, FakeAuthController.prototype.me, { method: 'GET', user: maria });
  await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({}) }));
  await settle();
  assert.equal(rows.length, 0);
});

test('a failed login is important, names the typed e-mail and the reason', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeAuthController, FakeAuthController.prototype.login, {
    method: 'POST',
    body: { email: 'Someone@Hotel.ch', password: 'secret' },
  });
  await assert.rejects(
    lastValueFrom(interceptor.intercept(ctx, { handle: () => throwError(() => new LoginFailedException('WRONG_PASSWORD')) })),
  );
  await settle();

  assert.equal(rows.length, 1);
  const row = rows[0]!;
  assert.equal(row.summary, 'konnte sich nicht anmelden (falsches Passwort)');
  assert.equal(row.errorMessage, 'Invalid credentials');
  assert.equal(row.success, false);
  assert.equal(row.statusCode, 401);
  assert.equal(row.importance, 'IMPORTANT');
  assert.equal(row.actorEmail, 'someone@hotel.ch');
  assert.equal(row.actorUserId, null);
  assert.equal(JSON.stringify(row.metadata ?? {}).includes('secret'), false);
});

test('a failed login for an existing account shows up under that person', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeAuthController, FakeAuthController.prototype.login, {
    method: 'POST',
    body: { email: ' Maria@Hotel.ch ', password: 'wrong' },
  });
  await assert.rejects(
    lastValueFrom(interceptor.intercept(ctx, { handle: () => throwError(() => new LoginFailedException('WRONG_PASSWORD')) })),
  );
  await settle();
  assert.equal(rows[0]!.actorUserId, 'u1');
  assert.equal(rows[0]!.actorName, 'Maria Muster');
  assert.equal(rows[0]!.summary, 'konnte sich nicht anmelden (falsches Passwort)');
});

test('a successful login names the person from the response', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeAuthController, FakeAuthController.prototype.login, {
    method: 'POST',
    body: { email: 'maria@hotel.ch', password: 'secret' },
  });
  await lastValueFrom(
    interceptor.intercept(ctx, { handle: () => of({ user: maria, accessToken: 'x', sessionId: 's-new' }) }),
  );
  await settle();
  assert.equal(rows[0]!.summary, 'hat sich angemeldet');
  assert.equal(rows[0]!.actorUserId, 'u1');
  assert.equal(rows[0]!.sessionId, 's-new');
});

test('logout knows who it was from the refresh token', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeAuthController, FakeAuthController.prototype.logout, {
    method: 'POST',
    body: { refreshToken: 'abc' },
  });
  await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ ok: true }) }));
  await settle();
  assert.equal(rows[0]!.summary, 'hat sich abgemeldet');
  assert.equal(rows[0]!.actorName, 'Bea Beispiel');
  assert.equal(rows[0]!.sessionId, 's9');
});

test('other errors keep the plain failed sentence', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeAuthController, FakeAuthController.prototype.login, {
    method: 'POST',
    body: { email: 'x@hotel.ch' },
  });
  await assert.rejects(
    lastValueFrom(interceptor.intercept(ctx, { handle: () => throwError(() => new UnauthorizedException('nope')) })),
  );
  await settle();
  assert.equal(rows[0]!.summary, 'konnte sich nicht anmelden');
});

test('opening a ticket is logged once per 30 minutes', async () => {
  const { rows, interceptor } = setup();
  for (let i = 0; i < 3; i++) {
    const ctx = context(FakePuzzleController, FakePuzzleController.prototype.ticket, {
      method: 'GET',
      user: maria,
      params: { id: 't1' },
    });
    await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ id: 't1' }) }));
    await settle();
  }
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.kind, 'VIEW');
  assert.equal(rows[0]!.summary, 'hat Ticket #4711 „Späte Anreise“ geöffnet');
});

test('a failed view is not logged', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(
    FakePuzzleController,
    FakePuzzleController.prototype.ticket,
    { method: 'GET', user: maria, params: { id: 't1' } },
    404,
  );
  await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({}) }));
  await settle();
  assert.equal(rows.length, 0);
});

test('team chat text is kept as detail', async () => {
  const { rows, interceptor } = setup();
  const ctx = context(FakeChatController, FakeChatController.prototype.post, {
    method: 'POST',
    user: maria,
    body: { body: 'Zimmer 214 ist fertig', photoS3Keys: ['k1'] },
  });
  await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ id: 'm1' }) }));
  await settle();
  assert.equal(rows[0]!.summary, 'hat im Team-Chat geschrieben');
  assert.deepEqual(rows[0]!.metadata, { body: { body: 'Zimmer 214 ist fertig' } });
});

test('deleting looks up the name before the delete runs', async () => {
  const { rows, calls, interceptor } = setup();
  const ctx = context(FakeChatController, FakeChatController.prototype.deleteMessage, {
    method: 'DELETE',
    user: maria,
    params: { messageId: 'm1' },
  });
  await lastValueFrom(
    interceptor.intercept(ctx, {
      handle: () => {
        calls.push('delete');
        return of({ ok: true });
      },
    }),
  );
  await settle();
  assert.deepEqual(calls, ['lookup message', 'delete']);
  assert.equal(rows[0]!.summary, 'hat die Nachricht von Carla „Lift ist defekt“ gelöscht');
});
