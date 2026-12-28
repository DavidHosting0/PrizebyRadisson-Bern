// Icons for the guides.
//
// 1. The web app's own icons, read straight from its TSX files, so the screen
//    mockups show exactly the icons people know from PrizeBern.
//    Use them in a ```screen block as <i data-i="IconRooms"></i>.
// 2. A few extra line icons (Lucide shapes, ISC licence) for things the app
//    files do not cover and for the guide's own callouts: <i data-i="check"></i>.

import { readFile } from 'node:fs/promises';
import path from 'node:path';

const APP_ICON_FILES = [
  'apps/web/components/icons.tsx',
  'apps/web/components/nav/nav-icons.tsx',
  'apps/web/components/nav/area-icons.tsx',
  // Two-tone icons of the category sidebar, the top bar and the phone views (DuoX, IconMenu, CaretRight)
  'apps/web/components/nav/duotone-icons.tsx',
  // Small signs on a room: guest still in, checked out, stayover
  'apps/web/components/reception/GuestStayTypeIcons.tsx',
];

const line = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const EXTRA_ICONS = {
  // «Postfach» in the drawn sidebars; the app itself no longer has this icon
  AreaIconInbox:
    '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zm0 2v7h3.6a1 1 0 01.9.6 2.7 2.7 0 005 0 1 1 0 01.9-.6H19V6H5z"/></svg>',
  // callouts and overview
  wichtig: line('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
  tipp: line('<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>'),
  hinweis: line('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
  beispiel: line('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8"/><path d="M8 13h5"/>'),
  ergebnis: line('<circle cx="12" cy="12" r="10"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/>'),
  kurz: line('<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>'),
  bevor: line('<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>'),
  rollen: line('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  lock: line('<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  // general UI
  check: line('<path d="M20 6 9 17l-5-5"/>'),
  x: line('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  plus: line('<path d="M5 12h14"/><path d="M12 5v14"/>'),
  minus: line('<path d="M5 12h14"/>'),
  search: line('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  filter: line('<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z"/>'),
  'chevron-down': line('<path d="m6 9 6 6 6-6"/>'),
  'chevron-right': line('<path d="m9 18 6-6-6-6"/>'),
  'chevron-left': line('<path d="m15 18-6-6 6-6"/>'),
  'arrow-left': line('<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>'),
  'arrow-right': line('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'),
  more: line('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>'),
  'more-v': line('<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>'),
  menu: line('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>'),
  edit: line('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  trash: line('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  camera: line('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>'),
  clock: line('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'),
  calendar: line('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>'),
  user: line('<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
  users: line('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  bed: line('<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>'),
  key: line('<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>'),
  mail: line('<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'),
  send: line('<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>'),
  phone: line('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>'),
  alert: line('<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>'),
  refresh: line('<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>'),
  upload: line('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>'),
  download: line('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>'),
  printer: line('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/>'),
  eye: line('<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
  star: line('<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>'),
  sparkle: line('<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z"/>'),
  box: line('<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>'),
  barcode: line('<path d="M3 5v14"/><path d="M8 5v14"/><path d="M12 5v14"/><path d="M17 5v14"/><path d="M21 5v14"/>'),
  wrench: line('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'),
  coffee: line('<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2"/><path d="M10 2v2"/><path d="M14 2v2"/>'),
  logout: line('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>'),
  globe: line('<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>'),
  grip: line('<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>'),
  paperclip: line('<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>'),
  reply: line('<path d="M10 9V5L3 12l7 7v-4.1c5 0 8.5 1.6 11 5.1-1-6-4.5-12-11-13z"/>'),
  expand: line('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/><path d="M11 8.5v5"/><path d="M8.5 11h5"/>'),
};

function jsxToSvg(jsx) {
  const camel = ['strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'strokeMiterlimit', 'strokeDasharray', 'strokeOpacity', 'fillRule', 'fillOpacity', 'clipRule', 'clipPath', 'stopColor', 'stopOpacity'];
  let s = jsx
    .replace(/\s*className=(\{[^}]*\}|"[^"]*")/g, '')
    .replace(/\saria-hidden(?!=)/g, ' aria-hidden="true"')
    .replace(/=\{(-?[\d.]+)\}/g, '="$1"')
    .replace(/=\{'([^']*)'\}/g, '="$1"');
  for (const c of camel) s = s.replace(new RegExp('\\s' + c + '=', 'g'), ' ' + c.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + '=');
  // Only the root <svg> loses its fixed size; CSS sizes the icon.
  s = s.replace(/^<svg([^>]*)>/, (_, attrs) => '<svg' + attrs.replace(/\s(width|height)="[^"]*"/g, '') + '>');
  return s.replace(/\s+/g, ' ').replace(/> </g, '><').trim();
}

/** Returns a Map name -> svg markup with every icon we know. */
export async function loadIcons(repoRoot) {
  const icons = new Map(Object.entries(EXTRA_ICONS));
  for (const rel of APP_ICON_FILES) {
    let src;
    try {
      src = await readFile(path.join(repoRoot, rel), 'utf8');
    } catch {
      continue; // the guides still build without the app sources
    }
    // A number that several icons share stands in a constant at the top (strokeWidth={STROKE}).
    for (const [, name, value] of src.matchAll(/^const (\w+) = ([\d.]+);$/gm)) {
      src = src.replace(new RegExp(`\\{${name}(?: \\+ ([\\d.]+))?\\}`, 'g'), (_, plus) => `{${Number(value) + Number(plus ?? 0)}}`);
    }
    const re = /export function (\w+)\([^)]*\)\s*\{\s*return\s*\(\s*(<svg[\s\S]*?<\/svg>)\s*\);?\s*\}/g;
    let m;
    while ((m = re.exec(src))) {
      if (/\{(?!['\d-])/.test(m[2].replace(/className=\{[^}]*\}/g, ''))) continue; // dynamic JSX, skip
      icons.set(m[1], jsxToSvg(m[2]));
    }
    // <Duo soft="…">…</Duo>: a soft filled layer under the outline (see Duo in duotone-icons.tsx)
    // A shape used in both layers may stand in a constant before the return.
    const duo = /export function (\w+)\([^)]*\)\s*\{\s*(?:const (\w+) = '([^']*)';\s*)?return\s*\(\s*<Duo\b([^>]*)>([\s\S]*?)<\/Duo>\s*\);?\s*\}/g;
    while ((m = duo.exec(src))) {
      const [, name, shape, d, attrs, body] = m;
      const fill = (s) => (shape ? s.replace(/\{`([^`]*)`\}/g, (_, t) => `"${t.replace('${' + shape + '}', d)}"`).replace(`{${shape}}`, `"${d}"`) : s);
      const soft = fill(attrs).match(/soft="([^"]+)"/);
      const layer = soft ? `<path class="duo" d="${soft[1]}" opacity="0.24" stroke="none"/>` : '';
      icons.set(name, jsxToSvg(`<svg viewBox="0 0 256 256" fill="currentColor" stroke="currentColor" stroke-width="6" aria-hidden="true">${layer}${fill(body)}</svg>`));
    }
  }
  return icons;
}
