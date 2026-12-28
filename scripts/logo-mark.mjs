/** The "P" of the logo on its own, for icons that are too small for the lettering. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const LOGO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'web', 'public', 'PrizeByRadisson.png');

/** The mark stands left of the lettering, so it is the shape connected to the leftmost pixel. */
export async function logoMark([r, g, b]) {
  const { data, info } = await sharp(LOGO).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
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
    out.set([r, g, b, alpha(i)], i * 4);
    const x = i % width;
    for (const n of [x > 0 && i - 1, x < width - 1 && i + 1, i - width, i + width]) {
      if (n === false || n < 0 || n >= seen.length || seen[n] || !alpha(n)) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return sharp(out, { raw: { width, height, channels: 4 } }).trim().png().toBuffer();
}
