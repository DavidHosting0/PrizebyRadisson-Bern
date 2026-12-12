// Copies the MapLibre web worker into apps/web/public/vendor so Next serves it as a plain file.
// Bundling it does not work: the production minifier treats the module worker as a classic script.
// Runs before `next dev` and `next build` of the web app, so the copy always matches the installed version.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const webDir = join(root, 'apps', 'web');
const require = createRequire(join(webDir, 'package.json'));

const pkgPath = require.resolve('maplibre-gl/package.json');
const { version } = JSON.parse(readFileSync(pkgPath, 'utf8'));
const source = join(dirname(pkgPath), 'dist', 'maplibre-gl-worker.mjs');
const targetDir = join(webDir, 'public', 'vendor');
mkdirSync(targetDir, { recursive: true });
copyFileSync(source, join(targetDir, 'maplibre-gl-worker.mjs'));
console.log(`maplibre-gl ${version}: worker copied to apps/web/public/vendor`);
