import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import { ACTIVITY_EVENTS, actionLabel, dataKeysText, routeKey } from './activity-events';
import { retentionCutoff } from './activity-log-retention.service';
import { activityTextFor, fillActivityText, pickBody } from './activity-text';
import { describeDevice } from './device';

const HTTP_DECORATORS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete']);
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SRC = path.resolve(__dirname, '..');

function controllerFiles(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) controllerFiles(full, out);
    else if (name.endsWith('.controller.ts')) out.push(full);
  }
  return out;
}

function decoratorCall(node: ts.Node, names: Set<string>): { name: string; arg?: string } | null {
  if (!ts.isDecorator(node) || !ts.isCallExpression(node.expression)) return null;
  const callee = node.expression.expression;
  if (!ts.isIdentifier(callee) || !names.has(callee.text)) return null;
  const first = node.expression.arguments[0];
  const arg = first && ts.isStringLiteralLike(first) ? first.text : undefined;
  return { name: callee.text, arg };
}

/** All routes declared in the controllers, as catalogue keys ("POST /rooms/:roomId/mark-clean"). */
function declaredRoutes(): string[] {
  const keys: string[] = [];
  for (const file of controllerFiles(SRC)) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    source.forEachChild((node) => {
      if (!ts.isClassDeclaration(node)) return;
      const controller = (ts.getDecorators(node) ?? [])
        .map((d) => decoratorCall(d, new Set(['Controller'])))
        .find(Boolean);
      if (!controller) return;
      for (const member of node.members) {
        if (!ts.isMethodDeclaration(member)) continue;
        for (const d of ts.getDecorators(member) ?? []) {
          const http = decoratorCall(d, HTTP_DECORATORS);
          if (http) keys.push(routeKey(http.name, controller.arg, http.arg));
        }
      }
    });
  }
  return keys;
}

test('every write route has an activity log entry', () => {
  const routes = declaredRoutes();
  assert.ok(routes.length > 100, `found only ${routes.length} routes — is the scan broken?`);
  const missing = routes.filter((key) => MUTATING.has(key.split(' ')[0]!) && !ACTIVITY_EVENTS[key]);
  assert.deepEqual(missing, [], 'add these routes to ACTIVITY_EVENTS in activity-events.ts');
});

test('every activity log entry matches a real route', () => {
  const routes = new Set(declaredRoutes());
  const unknown = Object.keys(ACTIVITY_EVENTS).filter((key) => !routes.has(key));
  assert.deepEqual(unknown, [], 'these ACTIVITY_EVENTS keys match no controller route');
});

test('every placeholder in a sentence has a target', () => {
  const problems: string[] = [];
  for (const [key, ev] of Object.entries(ACTIVITY_EVENTS)) {
    if (ev.importance === 'SKIP') continue;
    const texts = typeof ev.text === 'function' ? [ev.text({}), ev.text({ served: false, completed: false, userId: 'x' })] : [ev.text];
    for (const text of texts) {
      for (const [, name] of text.matchAll(/\{(\w+)\}/g)) {
        if (!ev.targets?.[name!]) problems.push(`${key}: {${name}}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('action names are unique', () => {
  const seen = new Map<string, string>();
  const dupes: string[] = [];
  for (const [key, ev] of Object.entries(ACTIVITY_EVENTS)) {
    const other = seen.get(ev.action);
    if (other) dupes.push(`${ev.action}: ${other} + ${key}`);
    seen.set(ev.action, key);
  }
  assert.deepEqual(dupes, []);
});

test('routeKey joins controller and handler paths', () => {
  assert.equal(routeKey('post', 'rooms/:roomId/photos', 'complete'), 'POST /rooms/:roomId/photos/complete');
  assert.equal(routeKey('GET', 'users', undefined), 'GET /users');
  assert.equal(routeKey('GET', 'users', '/'), 'GET /users');
  assert.equal(routeKey('PATCH', ['guides'], ':id'), 'PATCH /guides/:id');
  assert.equal(routeKey('GET', '', ''), 'GET /');
});

test('fillActivityText fills placeholders and falls back to a neutral word', () => {
  assert.equal(
    fillActivityText('hat {room} an {user} zugeteilt', { room: 'Zimmer 214', user: 'Maria Muster' }),
    'hat Zimmer 214 an Maria Muster zugeteilt',
  );
  assert.equal(fillActivityText('hat {room} kontrolliert', {}, { room: 'room' }), 'hat Zimmer (unbekannt) kontrolliert');
  assert.equal(fillActivityText('hat {x} gelöscht', {}), 'hat (unbekannt) gelöscht');
});

test('describeDevice names phone, tablet, computer and browser', () => {
  const iphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
  const androidTablet =
    'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  const androidPhone =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
  const windowsEdge =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0';
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
  assert.equal(describeDevice(iphone), 'iPhone · Safari');
  assert.equal(describeDevice(androidTablet), 'Android-Tablet · Chrome');
  assert.equal(describeDevice(androidPhone), 'Android-Handy · Chrome');
  assert.equal(describeDevice(windowsEdge), 'Windows-PC · Edge');
  assert.equal(describeDevice(mac), 'Mac · Safari');
  assert.equal(describeDevice(windowsEdge, 'chrome-extension://abc'), 'Chrome-Erweiterung · Windows-PC');
  assert.equal(describeDevice(undefined), null);
});

test('retention keeps technical 14 days, normal 3 months, important 12 months', () => {
  const now = new Date('2026-12-12T10:00:00Z');
  assert.equal(retentionCutoff('TECHNICAL', now).toISOString(), '2026-11-28T10:00:00.000Z');
  assert.equal(retentionCutoff('NORMAL', now).toISOString(), '2026-09-12T10:00:00.000Z');
  assert.equal(retentionCutoff('IMPORTANT', now).toISOString(), '2025-12-12T10:00:00.000Z');
});

test('actionLabel gives a short label without the object', () => {
  assert.equal(actionLabel('rooms.mark_clean'), '… als sauber gemeldet');
  assert.equal(actionLabel('auth.login'), 'sich angemeldet');
  assert.equal(actionLabel('nope'), 'nope');
});

test('saving data keys never stores the pasted values', () => {
  const event = ACTIVITY_EVENTS['PATCH /data-keys']!;
  const body = { values: { otdGtfsRt: 'abc-gtfs-key-123', openskyClientId: 'client-1', otdOjp: '' }, clear: ['otdTraffic'] };
  assert.equal(pickBody(body, event.keep), undefined);
  const text = activityTextFor(event, body);
  assert.equal(text, 'hat Daten-Keys geändert (neu: GTFS-RT, OpenSky Client-ID; gelöscht: Verkehrsmeldungen ASTRA)');
  assert.ok(!text.includes('abc-gtfs-key-123') && !text.includes('client-1'));
  assert.equal(dataKeysText({}), 'hat die Daten-Keys gespeichert');
  assert.equal(dataKeysText({ values: { notAKey: 'x' }, clear: 'otdOjp' }), 'hat die Daten-Keys gespeichert');
});

test('review replies and votes keep no guest text or vote choice', () => {
  assert.equal(pickBody({ review: 'Das Zimmer war laut.' }, ACTIVITY_EVENTS['POST /review-reply/draft']!.keep), undefined);
  assert.equal(pickBody({ optionIds: ['o1'] }, ACTIVITY_EVENTS['POST /team-chat/announcements/:id/vote']!.keep), undefined);
});
