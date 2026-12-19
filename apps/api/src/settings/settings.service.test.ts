import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MirusService } from '../mirus/mirus.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { SettingsService } from './settings.service';

/** Invented values only. */
const stored = {
  puzzelLogin: { email: 'it@hotel.example', passwordEnc: 'ENC-PUZZEL' },
  emmaLogin: { adfsEmail: 'it@hotel.example', adfsPasswordEnc: 'ENC-EMMA', baseUrl: 'https://emma.rhg.radissonhotels.com' },
  emmaHttpSessionEnc: 'ENC-SESSION',
  emmaHttpSession: { cookies: [{ name: 'SAP', value: 'COOKIE' }], savedAt: '2026-12-01' },
  aiConfig: { puzzel: { keyEnc: 'ENC-AI' } },
  somethingNew: 'SECRET-ADDED-LATER',
};

function setup() {
  let row = {
    id: 'h1',
    name: 'Testhotel',
    timezone: 'Europe/Zurich',
    updatedAt: new Date('2026-12-19T10:00:00Z'),
    settings: structuredClone(stored) as Record<string, unknown>,
  };
  const hotelSettings = {
    findFirst: async () => row,
    update: async ({ data }: { data: Record<string, unknown> }) => {
      row = { ...row, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) };
      return row;
    },
  };
  const cipher = { encrypt: (s: string) => `ENC(${s})`, decryptSafe: () => null };
  return { service: new SettingsService({ hotelSettings } as never, cipher as never), row: () => row };
}

test('GET /settings gives name and time zone, never anything from the stored logins', async () => {
  const { service } = setup();
  assert.deepEqual(await service.get(), {
    id: 'h1',
    name: 'Testhotel',
    timezone: 'Europe/Zurich',
    updatedAt: new Date('2026-12-19T10:00:00Z'),
  });
});

test('PATCH /settings changes the name and answers without secrets', async () => {
  const { service, row } = setup();
  const answer = await service.update({ name: 'Neuer Name' });
  assert.equal(answer.name, 'Neuer Name');
  assert.doesNotMatch(JSON.stringify(answer), /ENC|COOKIE|SECRET/);
  assert.deepEqual(row().settings, stored);
});

test('PATCH /settings refuses the raw settings object', async () => {
  const dto = plainToInstance(UpdateSettingsDto, { name: 'X', settings: { emmaLogin: {} } });
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  assert.deepEqual(errors.map((e) => e.property), ['settings']);
});

test('EMMA: the address can only be a Radisson server, everything else still saves', async () => {
  const { service, row } = setup();
  await assert.rejects(service.updateEmmaLogin({ baseUrl: 'https://evil.example' }), BadRequestException);
  assert.deepEqual(row().settings, stored);
  const meta = await service.updateEmmaLogin({ baseUrl: 'https://emma2.rhg.radissonhotels.com', sapUser: 'U1' });
  assert.equal(meta.baseUrl, 'https://emma2.rhg.radissonhotels.com');
  assert.equal(meta.sapUser, 'U1');
  assert.equal(meta.hasAdfsPassword, true);
});

test('BernTicket: the address can only be a bern.com server; empty means the default', async () => {
  const { service } = setup();
  await assert.rejects(service.updateBernTicketPuma({ baseUrl: 'https://evil.example' } as never), BadRequestException);
  assert.equal((await service.updateBernTicketPuma({ baseUrl: '', username: 'u' } as never)).baseUrl, null);
  assert.equal(
    (await service.updateBernTicketPuma({ baseUrl: 'https://api.bern.com' } as never)).baseUrl,
    'https://api.bern.com',
  );
});

test('Mirus: the address can only be a mirus.ch server; saving the form unchanged still works', async () => {
  const updates: Record<string, unknown>[] = [];
  const row = { id: 'default', baseUrl: 'https://neo.mirus.ch', mirusPasswordEnc: 'ENC-MIRUS' };
  const prisma = {
    favurIntegration: {
      upsert: async () => row,
      update: async ({ data }: { data: Record<string, unknown> }) => (updates.push(data), { ...row, ...data }),
    },
    favurUserMap: { count: async () => 0 },
  };
  const mirus = new MirusService(prisma as never, { encrypt: (s: string) => `ENC(${s})` } as never, {} as never);
  await assert.rejects(mirus.updateConfig({ baseUrl: 'https://evil.example' }), BadRequestException);
  assert.equal(updates.length, 0);
  const saved = await mirus.updateConfig({ baseUrl: 'https://neo.mirus.ch/', windowDays: 14, enabled: true });
  assert.equal(saved.baseUrl, 'https://neo.mirus.ch');
  assert.equal(saved.hasMirusPassword, true);
});
