/**
 * Icons of PrizeBern Panel in the browser's toolbar and in the Chrome Web Store: the "P" of the
 * logo as on the phone app. The lettering cannot be read at 16 pixels.
 * Run: node scripts/generate-extension-icons.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { logoMark } from './logo-mark.mjs';

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'prize-panel-extension', 'public');
const mark = await logoMark([17, 17, 17]);

/** `share` of the tile is as high as the mark; more in the small ones, so that it stays clear. */
for (const [size, share] of [[16, 0.82], [32, 0.78], [48, 0.74], [128, 0.68]]) {
  const inner = Math.round(size * share);
  const input = await sharp(mark).resize(inner, inner, { fit: 'contain', background: '#0000' }).png().toBuffer();
  const tile = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.22}" fill="#fff"/></svg>`,
  );
  await sharp(tile).composite([{ input }]).png().toFile(path.join(outDir, `icon-${size}.png`));
  console.log(`Wrote icon-${size}.png`);
}
