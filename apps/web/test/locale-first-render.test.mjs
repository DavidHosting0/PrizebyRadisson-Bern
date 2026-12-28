/**
 * lib/locale-context.tsx: the first render in the browser is the same as the server's,
 * whatever language the reader has. Otherwise React throws the page's HTML away (hydration
 * error #425) and builds it again.
 *
 * renderToString runs no effects, so with a faked browser it gives exactly that first render.
 *
 *   npm test -w @housekeeping/web
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

const bundle = await build({
  stdin: {
    contents: `
      import { renderToString } from 'react-dom/server';
      import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
      import { useTranslations } from 'next-intl';
      import { LocaleProvider, useLocale } from '@/lib/locale-context';
      export { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@housekeeping/shared';
      function Page() {
        return <p lang={useLocale().locale}>{useTranslations('common')('loading')}</p>;
      }
      // Nested as in app/providers.tsx.
      export const render = () =>
        renderToString(
          <QueryClientProvider client={new QueryClient()}>
            <LocaleProvider><Page /></LocaleProvider>
          </QueryClientProvider>,
        );
    `,
    loader: 'tsx',
    resolveDir: here('..'),
  },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.NEXT_PUBLIC_API_URL': '""' },
  write: false,
  plugins: [
    {
      name: 'signed-out',
      setup(b) {
        b.onResolve({ filter: /^@\/lib\/(auth-context|api)$/ }, (a) => ({ path: a.path, namespace: 'fake' }));
        b.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({
          contents: 'export const useAuth = () => ({ user: null, refreshMe() {} }); export const api = () => {};',
        }));
      },
    },
  ],
});
const { render, DEFAULT_LOCALE, SUPPORTED_LOCALES } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
function openBrowser({ cookie = '', language }) {
  globalThis.window = globalThis;
  globalThis.document = { cookie, documentElement: { lang: DEFAULT_LOCALE } };
  Object.defineProperty(globalThis, 'navigator', { value: { language }, configurable: true });
}
afterEach(() => {
  delete globalThis.window;
  delete globalThis.document;
  if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
  else delete globalThis.navigator;
});

const server = render();

test('the server writes the default language', () => {
  assert.match(server, new RegExp(`^<p lang="${DEFAULT_LOCALE}">.+</p>$`));
});

for (const locale of SUPPORTED_LOCALES) {
  test(`first render in the browser matches the server: ${locale}`, () => {
    openBrowser({ cookie: `other=1; hk_locale=${locale}`, language: 'de-CH' });
    assert.equal(render(), server, 'language from the cookie');
    openBrowser({ language: locale });
    assert.equal(render(), server, 'language from the browser');
  });
}
