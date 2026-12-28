/**
 * Photos that somebody sends one after the other stand in the chat as one album.
 *
 *   npm test -w @housekeeping/web
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const bundle = await build({
  entryPoints: [`${root}/lib/photo-albums.ts`],
  bundle: true,
  format: 'esm',
  write: false,
  alias: { '@': root },
});
const { joinAlbum, messageIds } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const photo = (id, at, more = {}) => ({
  id,
  body: '',
  photoUrls: [`${id}.jpg`],
  createdAt: `2026-12-28T10:${at}Z`,
  author: { id: 'sam' },
  replyTo: null,
  reactions: [],
  ...more,
});

test('photos sent one by one become one album, counted from the last of them', () => {
  const two = joinAlbum(photo('a', '00:00'), photo('b', '01:50'));
  const three = joinAlbum(two, photo('c', '03:40'));
  assert.deepEqual(three.photoUrls, ['a.jpg', 'b.jpg', 'c.jpg']);
  assert.deepEqual([three.id, messageIds(three)], ['a', ['a', 'b', 'c']]);
  assert.equal(joinAlbum(three, photo('d', '05:41')), null, 'more than two minutes later it is a new album');
  assert.deepEqual(messageIds(photo('a', '00:00')), ['a']);
});

test('an album picked at once takes in what follows', () => {
  const album = joinAlbum(photo('a', '00:00', { photoUrls: ['1', '2', '3'] }), photo('b', '00:20', { photoUrl: '4', photoUrls: undefined }));
  assert.deepEqual(album.photoUrls, ['1', '2', '3', '4']);
});

test('whatever says something of its own stays on its own', () => {
  const first = photo('a', '00:00', { reactions: [{ emoji: '👍' }] });
  assert.ok(joinAlbum(first, photo('b', '00:10')), 'a reaction to the album does not end it');
  for (const more of [
    { body: 'Zimmer 204' },
    { replyTo: { id: 'x' } },
    { author: { id: 'jane' } },
    { reactions: [{ emoji: '👍' }] },
    { photoUrls: [] },
  ]) {
    assert.equal(joinAlbum(first, photo('b', '00:10', more)), null, JSON.stringify(more));
  }
  assert.equal(joinAlbum(photo('a', '00:00', { body: 'Zimmer 204' }), photo('b', '00:10')), null);
});
