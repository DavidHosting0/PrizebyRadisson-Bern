/**
 * Icons of the app on the home screen: the "P" of the logo, large enough to be recognised on a
 * phone and in the tiny icon next to a notification on a watch.
 * Phones look at the file name to see that an icon is new, so a new look needs new names.
 * Run: node scripts/generate-pwa-icons.mjs
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { logoMark } from './logo-mark.mjs';

const icons = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web', 'public', 'icons');
const mark = await logoMark([17, 17, 17]);

/** `share` of the icon is as high as the mark. */
async function write(file, size, share) {
  const inner = Math.round(size * share);
  const input = await sharp(mark).resize(inner, inner, { fit: 'contain', background: '#0000' }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: '#fff' } })
    .composite([{ input }])
    .png({ palette: true })
    .toFile(path.join(icons, file));
  console.log('Wrote', file);
}

for (const size of [152, 167, 180, 192, 512]) await write(`app-${size}.png`, size, 0.66);
// Android cuts this one into a circle or another shape.
await write('app-512-maskable.png', 512, 0.5);
