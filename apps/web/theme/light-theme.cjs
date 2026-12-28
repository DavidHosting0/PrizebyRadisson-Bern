/**
 * PostCSS plugin: derives the light theme from the dark one.
 *
 * The app is written in dark colours (Tailwind classes such as `bg-sidebar`, `text-white`,
 * `bg-[#121a26]`). Instead of a second class on every element, this plugin puts a light twin
 * right behind each class rule that sets a colour:
 *
 *   .bg-sidebar { background-color: #1A2332 }
 *   :where(html[data-theme="light"]) .bg-sidebar { background-color: #fff }
 *
 * `:where()` adds no specificity and the twin follows its original, so the cascade stays the
 * same. New pages get light colours without extra work. Without `data-theme="light"` on <html>
 * nothing changes.
 *
 * Text on strong colours (room tiles, red badges) must stay white. Strong backgrounds switch the
 * inherited variable --on-solid on, neutral surfaces switch it off again, and text, borders and
 * overlays use their original colour while it is on.
 */

const INK = [27, 37, 51];
const LIGHT = {
  canvas: [244, 246, 249],
  surface: [255, 255, 255],
  raised: [240, 243, 247],
  strong: [225, 230, 237],
  line: [221, 227, 235],
  lineStrong: [196, 204, 215],
  text: INK,
  text2: [42, 54, 70],
  text3: [54, 66, 83],
  muted: [89, 103, 122],
  faint: [104, 117, 135],
  link: [43, 98, 152],
  black: [0, 0, 0],
  blackHover: [38, 38, 38],
};
/** Blues that mark the main action in the dark theme; black in the light one. */
const ACTION = new Set(['59,111,160', '63,125,184']);
const ACTION_HOVER = new Set(['68,123,176', '74,138,198']);
/** The light "selected" pill of the dark theme; black with white text in the light one. */
const PILL = new Set(['232,237,243']);
/** Warm whites and the line of the light components, matched to the light theme's cool greys. */
const LIGHT_TOKENS = { '250,250,249': [255, 255, 255], '244,244,242': [243, 245, 248], '226,232,240': [221, 227, 235] };
/** `ink`: already dark, used by the light components (dialogs, buttons, scrims). */
const INK_TOKEN = '30,41,59';

/** Scrollbars and date fields have hand-written light rules in app/light-theme.css. */
const SKIP_SELECTOR = /(^|[\s>+~,(])(html|body|:root)\b|data-theme|\.sidebar-scroll|\.date-input/;
const COLOR = /#[0-9a-f]{3,8}\b|rgba?\((?:[^()]|\([^()]*\))*\)/gi;

const key = (rgb) => rgb.join(',');

function parse(text) {
  if (text[0] === '#') {
    let h = text.slice(1);
    if (h.length < 6) h = [...h].map((c) => c + c).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return { rgb: [n(0), n(2), n(4)], a: h.length === 8 ? n(6) / 255 : 1, alphaText: null };
  }
  const body = text.slice(text.indexOf('(') + 1, -1);
  const m = body.match(/^\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*(.+))?$/);
  if (!m) return null;
  const alpha = m[4]?.trim() ?? null;
  const a = alpha === null || alpha.startsWith('var(') ? 1 : alpha.endsWith('%') ? parseFloat(alpha) / 100 : parseFloat(alpha);
  return { rgb: [+m[1], +m[2], +m[3]], a, alphaText: alpha };
}

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast against white. */
const onWhite = (rgb) => 1.05 / (luminance(rgb) + 0.05);

/** Grey or navy/slate, as opposed to a colour that means something. */
function isNeutral(rgb) {
  const [h, s, l] = toHsl(rgb);
  if (s < 0.1) return true;
  if (h < 195 || h > 235) return false;
  if (l < 0.3) return s < 0.5 || l < 0.12;
  return s < (l > 0.9 ? 0.5 : 0.34);
}

/** Same hue, dark enough to read on white and on pale tints of itself. */
function darken(rgb, ratio = 5.8) {
  if (onWhite(rgb) >= ratio) return rgb;
  const [hue, s] = toHsl(rgb);
  // Dark yellow turns olive; amber-brown reads as the same warning colour.
  const h = hue >= 36 && hue <= 60 ? 34 : hue;
  let l = 0.6;
  let out = rgb;
  while (l > 0.1) {
    out = fromHsl(h, Math.min(s, 0.78), l);
    if (onWhite(out) >= ratio) break;
    l -= 0.01;
  }
  return out;
}

const pale = (rgb) => {
  const [h, s] = toHsl(rgb);
  return fromHsl(h, Math.min(0.7, s + 0.2), 0.95);
};

const keep = { keep: true };
const to = (rgb, a, extra) => ({ rgb, a, ...extra });

/**
 * Light value for one colour. Result: `{ rgb, a?, solid?, neutral?, pill?, toggle? }`
 * (`a` undefined = alpha as written, `toggle` = original colour while on a strong background).
 */
function mapColor(role, c) {
  const { rgb, a } = c;
  const id = key(rgb);
  const [, , l] = toHsl(rgb);
  const neutral = isNeutral(rgb);
  const white = id === '255,255,255';
  const black = id === '0,0,0';
  if (a === 0) return role === 'bg' && !white && !black ? to(mapColor('bg', { ...c, a: 1 }).rgb ?? rgb) : keep;

  if (LIGHT_TOKENS[id] && role !== 'text') return to(LIGHT_TOKENS[id], undefined, { neutral: role === 'bg' });

  if (role === 'shadow') {
    if (ACTION.has(id)) return to(INK, +(a * 0.5).toFixed(3));
    if (white) return to(INK, 0);
    return black || (neutral && a > 0.12) ? to(INK, +(a * 0.32).toFixed(3)) : keep;
  }

  if (role === 'bg') {
    if (white) return a >= 0.6 ? { ...keep, neutral: true } : to(INK, +(a < 0.03 ? a : Math.max(0.03, a * 0.6)).toFixed(3), { toggle: true });
    if (black) {
      if (a >= 0.95) return { ...keep, solid: true };
      if (a >= 0.4) return to([0, 0, 0], +(a * 0.86).toFixed(3), { solid: true });
      return to(INK, +(a * 0.2).toFixed(3), { toggle: true });
    }
    if (id === INK_TOKEN) return a >= 0.9 ? to(a < 1 ? LIGHT.blackHover : LIGHT.black, 1, { solid: true }) : { ...keep, solid: a >= 0.2 };
    if (ACTION.has(id)) return a >= 0.6 ? to(a < 1 ? LIGHT.blackHover : LIGHT.black, 1, { solid: true }) : to(INK, +(a * 0.35).toFixed(3));
    if (ACTION_HOVER.has(id)) return a >= 0.6 ? to(LIGHT.blackHover, 1, { solid: true }) : to(INK, +(a * 0.6).toFixed(3));
    if (PILL.has(id)) return to(LIGHT.black, 1, { solid: true, pill: true });
    if (neutral) {
      if (l >= 0.85) return { ...keep, neutral: true };
      if (l >= 0.32) return a >= 0.6 ? to(rgb, undefined, { solid: true }) : to(INK, +(a * 0.5).toFixed(3), { toggle: true });
      const mapped = l < 0.125 ? LIGHT.canvas : l < 0.163 ? LIGHT.surface : l < 0.23 ? LIGHT.raised : LIGHT.strong;
      // A thin layer of navy on navy still reads as a card; white on grey needs to be nearly solid.
      const alpha = mapped === LIGHT.surface ? Math.max(a, 0.92) : mapped === LIGHT.raised ? Math.min(1, a * 2) : a;
      return to(mapped, a < 1 ? +alpha.toFixed(3) : undefined, { neutral: true });
    }
    if (a >= 0.6) {
      if (l < 0.19) return to(pale(rgb), undefined, { neutral: true });
      return l >= 0.85 ? { ...keep, neutral: true } : { ...keep, solid: true };
    }
    return l < 0.36 ? to(fromHsl(toHsl(rgb)[0], 0.7, 0.45), +Math.min(0.16, a * 0.4).toFixed(3), { toggle: true }) : to(rgb, +(a * 0.65).toFixed(3), { toggle: true });
  }

  if (role === 'line') {
    if (ACTION.has(id) || ACTION_HOVER.has(id)) return to(LIGHT.black, a < 1 ? +(a * 0.45).toFixed(3) : undefined, { toggle: true });
    if (white) return a >= 0.9 ? to(INK, undefined, { toggle: true }) : to(INK, +Math.min(0.5, a * 1.15).toFixed(3), { toggle: true });
    if (black) return to(INK, +(a * 0.35).toFixed(3), { toggle: true });
    if (PILL.has(id)) return to(LIGHT.black, undefined, { toggle: true });
    if (neutral) {
      if (l >= 0.8 || id === INK_TOKEN) return keep;
      // Badges and avatars are cut out of the navy behind them.
      if (l < 0.165) return to(LIGHT.surface, undefined, { toggle: true });
      return to(l < 0.3 ? LIGHT.line : LIGHT.lineStrong, a < 1 ? Math.min(1, +(a + 0.35).toFixed(3)) : undefined, { toggle: true });
    }
    if (l < 0.3) return to(fromHsl(toHsl(rgb)[0], 0.55, 0.78), undefined, { toggle: true });
    if (l > 0.7) return to(darken(rgb, 3), +Math.min(0.6, a).toFixed(3), { toggle: true });
    return to(rgb, a < 1 ? Math.min(1, +(a * 1.25).toFixed(3)) : undefined, { toggle: true });
  }

  // text, icons, carets
  if (white || (neutral && l >= 0.55)) {
    let mapped;
    if (white) mapped = a >= 0.9 ? LIGHT.text : a >= 0.7 ? LIGHT.text3 : a >= 0.5 ? LIGHT.muted : LIGHT.faint;
    else if (a < 0.9) mapped = l > 0.8 ? LIGHT.muted : LIGHT.faint;
    else mapped = l > 0.94 ? LIGHT.text : l > 0.88 ? LIGHT.text2 : l > 0.8 ? LIGHT.text3 : LIGHT.muted;
    return to(mapped, white && a < 0.2 ? 0.3 : a < 1 ? 1 : undefined, { toggle: true });
  }
  if (neutral || black) return { ...keep, dark: l < 0.3 };
  if (ACTION.has(id) || (toHsl(rgb)[0] >= 200 && toHsl(rgb)[0] <= 216 && l > 0.4)) return to(LIGHT.link, a < 1 ? 1 : undefined, { toggle: true });
  // The palest shades carry the main text of coloured boxes, often with opacity on top.
  const dark = darken(rgb, l > 0.85 ? 7.2 : 5.8);
  return dark === rgb ? { ...keep, dark: l < 0.3 } : to(dark, a < 1 ? 1 : undefined, { toggle: true });
}

function roleOf(prop) {
  if (/shadow/.test(prop)) return 'shadow';
  if (prop === '--tw-ring-offset-color' || /^background|^--tw-gradient/.test(prop)) return 'bg';
  if (/^border|^outline|^--tw-ring-color$|^text-decoration|^accent/.test(prop)) return 'line';
  if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color)$/.test(prop)) return 'text';
  return null;
}

const write = (m, c) => {
  const alpha = m.a !== undefined ? m.a : c.alphaText;
  return alpha === null || alpha === undefined || alpha === 1 ? `rgb(${m.rgb.join(' ')})` : `rgb(${m.rgb.join(' ')} / ${alpha})`;
};

function mapValue(role, value, flags) {
  let changed = false;
  const out = value.replace(COLOR, (text) => {
    const c = parse(text);
    if (!c) return text;
    const m = mapColor(role, c);
    for (const f of ['solid', 'neutral', 'pill', 'toggle', 'dark']) if (m[f]) flags[f] = true;
    if (m.keep) return text;
    changed = true;
    return write(m, c);
  });
  return changed ? out : null;
}

/** Empty value that survives minifying (same trick as Tailwind's own --tw-empty). */
const ON = 'var(--tw-empty,/*!*/ /*!*/)';
const plugin = () => ({
  postcssPlugin: 'prize-light-theme',
  OnceExit(root, { Rule, Declaration }) {
    const from = String(root.source?.input?.file ?? '');
    if (from && !from.endsWith('globals.css')) return;
    root.walkRules((rule) => {
      if (rule.lightTwin || !rule.selector.includes('.') || SKIP_SELECTOR.test(rule.selector)) return;
      if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      const decls = [];
      const add = (prop, value, important) => decls.push(new Declaration({ prop, value, important }));
      rule.each((decl) => {
        if (decl.type !== 'decl') return;
        const role = roleOf(decl.prop);
        if (!role) return;
        // The soft blue glow behind board pages stays a feature of the dark theme.
        if (/^background/.test(decl.prop) && /radial-gradient/.test(decl.value)) {
          add(decl.prop, 'none', decl.important);
          return;
        }
        const flags = {};
        const next = mapValue(role, decl.value, flags);
        const paints = role === 'bg' && decl.prop !== '--tw-ring-offset-color' && !/^--tw-gradient-(to|stops)$/.test(decl.prop);
        if (paints && (flags.solid || flags.neutral || flags.pill)) {
          add('--on-solid', flags.solid ? ON : 'initial', decl.important);
          add('--on-pill', flags.pill ? ON : 'initial', decl.important);
        }
        if (role === 'text' && flags.dark && next === null) {
          add('--c-text', `var(--on-pill) #fff`, decl.important);
          add(decl.prop, `var(--c-text, ${decl.value})`, decl.important);
        } else if (next !== null) {
          const single = decl.value.match(COLOR)?.length === 1 && !decl.prop.startsWith('--') && !/gradient/.test(decl.value);
          if (flags.toggle && single) {
            const name = `--c-${role}`;
            add(name, `var(--on-solid) ${decl.value}`, decl.important);
            add(decl.prop, `var(${name}, ${next})`, decl.important);
          } else add(decl.prop, next, decl.important);
        }
      });
      if (!decls.length) return;
      const twin = new Rule({ selectors: rule.selectors.map((s) => `:where(html[data-theme="light"]) ${s}`), source: rule.source });
      twin.lightTwin = true;
      twin.append(decls);
      rule.after(twin);
    });
  },
});
plugin.postcss = true;

module.exports = plugin;
module.exports.mapColor = mapColor;
module.exports.parse = parse;
module.exports.write = write;
module.exports.roleOf = roleOf;
module.exports.onWhite = onWhite;
