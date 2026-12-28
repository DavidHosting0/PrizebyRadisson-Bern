/**
 * The page the print computer shows on its own screen, if one is plugged in. Only for
 * this computer: it listens on 127.0.0.1 and holds no guest data.
 */
import { readFile } from 'node:fs/promises';
import http from 'node:http';

const PAGE = new URL('./screen.html', import.meta.url);

async function readBody(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 2_000) throw new Error('Zu lang.');
  }
  return JSON.parse(text);
}

/** `actions`: name → function; what it throws is shown to the person at the screen. */
export async function startScreen({ port, status, actions }) {
  const server = http.createServer(async (req, res) => {
    const json = (code, body) =>
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
    try {
      // Another website must not reach this page through a name that points to 127.0.0.1.
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return json(403, { message: 'Nur an diesem PC.' });
      if (req.method === 'GET' && req.url === '/') {
        const page = await readFile(PAGE);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'",
        });
        return res.end(page);
      }
      if (req.method === 'GET' && req.url === '/status') return json(200, status());
      const name = req.method === 'POST' && /^\/do\/([a-zA-Z]+)$/.exec(req.url)?.[1];
      if (!name || !Object.hasOwn(actions, name)) return json(404, { message: 'Das gibt es hier nicht.' });
      // JSON only: a form on another website cannot send that without asking first.
      if (req.headers['content-type'] !== 'application/json') return json(415, { message: 'Nur JSON.' });
      await actions[name](await readBody(req));
      return json(200, {});
    } catch (error) {
      return json(400, { message: error.message || 'Das hat nicht geklappt.' });
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return server;
}
