import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException } from '@nestjs/common';
import { assertTrustedServer } from './trusted-server';

test('the real servers are accepted', () => {
  assertTrustedServer('https://neo.mirus.ch', 'mirus.ch');
  assertTrustedServer('https://NEO.mirus.ch/login', 'mirus.ch');
  assertTrustedServer('https://emma.rhg.radissonhotels.com/sap/bc/ui2/flp', 'radissonhotels.com');
  assertTrustedServer('https://api.bern.com', 'bern.com');
  assertTrustedServer('https://puma.bern.com', 'bern.com');
});

test('look-alikes, other servers and unencrypted addresses are refused', () => {
  for (const address of [
    'https://evil.example',
    'https://mirus.ch.evil.example',
    'https://evilmirus.ch',
    'https://neo.mirus.ch@evil.example',
    'https://evil.example/neo.mirus.ch',
    'https://evil.example#.mirus.ch',
    'http://neo.mirus.ch',
    'neo.mirus.ch',
    'javascript:alert(1)',
    'http://localhost:3001',
    '',
  ]) {
    assert.throws(() => assertTrustedServer(address, 'mirus.ch'), BadRequestException, address);
  }
});
