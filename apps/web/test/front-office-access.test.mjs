/**
 * lib/permission-routes.ts: who may stay on the backup report (/r/front-office/backup), and when the
 * page sends somebody back to the start page.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../lib/permission-routes.ts', import.meta.url))],
  bundle: true,
  format: 'esm',
  write: false,
});
const { BACKUP_REPORT_STAY_MS, frontOfficeRedirectDelay } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const reception = (...permissions) => ({ role: 'RECEPTION', permissions });
const outageOnly = reception('SERVICE_REQUEST_READ', 'RESERVATIONS_READ');
const NOW = 0;
const STAY = null;

test('nobody is sent away before the server has said whether backup mode is on', () => {
  assert.equal(frontOfficeRedirectDelay(outageOnly, undefined, false), STAY);
});

test('during an outage the report stays open, without one it does not open', () => {
  assert.equal(frontOfficeRedirectDelay(outageOnly, { active: true }, false), STAY);
  assert.equal(frontOfficeRedirectDelay(outageOnly, { active: false }, false), NOW);
  assert.equal(frontOfficeRedirectDelay(outageOnly, { active: false, nightAuditGrace: true }, false), NOW);
});

test('an open report outlives one good answer from EMMA, but not the end of the outage', () => {
  assert.equal(frontOfficeRedirectDelay(outageOnly, { active: false }, true), BACKUP_REPORT_STAY_MS);
  // The reservation sync runs every 3 minutes.
  assert.ok(BACKUP_REPORT_STAY_MS > 2 * 3 * 60_000);
});

test('an open report stays when an outage from the evening reaches the night audit', () => {
  assert.equal(frontOfficeRedirectDelay(outageOnly, { active: false, nightAuditGrace: true }, true), STAY);
});

test('the permanent permission does not depend on backup mode, no access to reservations never opens it', () => {
  for (const mode of [undefined, { active: false }, { active: true }]) {
    assert.equal(frontOfficeRedirectDelay(reception('FRONT_OFFICE_READ'), mode, false), STAY);
    assert.equal(frontOfficeRedirectDelay(reception('SERVICE_REQUEST_READ'), mode, false), NOW);
  }
});
