/**
 * Generates the pictures of the push notifications: one tile per kind (NOTIFICATION_KINDS in
 * packages/shared), and the mark of the logo for the status bar on Android, which only uses its shape.
 * Same icons and colours as components/notifications/NotificationIcon.tsx.
 * Run: node scripts/generate-notification-icons.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web');
const outDir = path.join(web, 'public', 'icons', 'notifications');

const TILES = {
  request: ['DuoService', '#2F6FED'],
  urgent: ['DuoService', '#DC2626'],
  cancelled: ['DuoService', '#64748B'],
  done: ['DuoCheck', '#15924A'],
  damage: ['DuoWrench', '#CF6A06'],
  lost: ['DuoLost', '#7C3AED'],
  chat: ['DuoChat', '#1E293B'],
  announcement: ['DuoMegaphone', '#E62E8A'],
  'emma-down': ['DuoPlugs', '#DC2626'],
  'emma-up': ['DuoPlugs', '#15924A'],
};
const SIZE = 192;
const BADGE_SIZE = 96;

const source = fs.readFileSync(path.join(web, 'components', 'nav', 'duotone-icons.tsx'), 'utf8');

/** The two layers of an icon, taken from the website. */
function layers(name) {
  const body = source.split(`export function ${name}(`)[1]?.split('</Duo>')[0] ?? '';
  const soft = body.match(/soft="([^"]+)"/)?.[1];
  const line = body.match(/<path d="([^"]+)"/)?.[1];
  if (!soft || !line) throw new Error(`No icon ${name}`);
  return { soft, line };
}

function tile(name, color) {
  const { soft, line } = layers(name);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 192 192">
    <rect width="192" height="192" rx="46" fill="${color}"/>
    <g transform="translate(40 40) scale(0.4375)" fill="#fff">
      <path d="${soft}" opacity="0.3"/><path d="${line}" stroke="#fff" stroke-width="6"/>
    </g>
  </svg>`);
}

/** The mark stands on its own left of the lettering, so it is the shape connected to the leftmost pixel. */
async function mark() {
  const { data, info } = await sharp(path.join(web, 'public', 'PrizeByRadisson.png'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const alpha = (i) => data[i * 4 + 3];
  let start = -1;
  for (let x = 0; x < width && start < 0; x++) {
    for (let y = 0; y < height && start < 0; y++) if (alpha(y * width + x) > 128) start = y * width + x;
  }
  const out = Buffer.alloc(width * height * 4);
  const seen = new Uint8Array(width * height);
  const queue = [start];
  seen[start] = 1;
  while (queue.length) {
    const i = queue.pop();
    out.set([255, 255, 255, alpha(i)], i * 4);
    const x = i % width;
    for (const n of [x > 0 && i - 1, x < width - 1 && i + 1, i - width, i + width]) {
      if (n === false || n < 0 || n >= seen.length || seen[n] || !alpha(n)) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  const shape = await sharp(out, { raw: { width, height, channels: 4 } }).trim().png().toBuffer();
  const pad = 6;
  return sharp(shape)
    .resize(BADGE_SIZE - 2 * pad, BADGE_SIZE - 2 * pad, { fit: 'contain', background: '#0000' })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#0000' });
}

fs.mkdirSync(outDir, { recursive: true });
for (const [kind, [icon, color]] of Object.entries(TILES)) {
  await sharp(tile(icon, color)).png({ palette: true }).toFile(path.join(outDir, `${kind}.png`));
}
await (await mark()).png().toFile(path.join(outDir, 'badge.png'));
console.log(`Wrote ${Object.keys(TILES).length + 1} files to ${path.relative(process.cwd(), outDir)}`);
