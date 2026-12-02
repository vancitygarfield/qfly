import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { staticHandler } from '../scripts/static.mjs';
import { openDatabase } from './db.mjs';
import { apiHandler, HttpError, json } from './http.mjs';
import { accounts } from './accounts.mjs';
import { bookingsApi } from './bookings.mjs';
import { configureCatalog } from '../web/assets/rentals.js';
import { demoCatalog } from '../web/assets/demo-catalog.js';

configureCatalog(demoCatalog);

const root = new URL('../dist/', import.meta.url);
let frontend;
try {
  frontend = await readFile(new URL('index.html', root), 'utf8');
} catch {
  throw Error('Frontend build missing. Run npm run build first.');
}
const remote = frontend.includes('id="velostation-supabase"');
const db = remote ? null : openDatabase(process.env.VELOSTATION_DB || 'data/velostation.sqlite');
const serve = staticHandler(root, remote ? undefined : (html) =>
  html.replace('name="velostation-mode" content="demo"', 'name="velostation-mode" content="server"'));
const origin = process.env.VELOSTATION_ORIGIN ? new URL(process.env.VELOSTATION_ORIGIN).origin : '';
const users = db ? accounts(db, { secure: origin.startsWith('https:') || process.env.VELOSTATION_SECURE_COOKIES === '1' }) : null;
await users?.seedAdmin(process.env.VELOSTATION_ADMIN_EMAIL, process.env.VELOSTATION_ADMIN_PASSWORD);
const bookings = db ? bookingsApi(db, users.requireUser) : null;
const api = db ? apiHandler(async (request, response, pathname) => {
  if (request.method === 'GET' && pathname === '/api/health') {
    db.prepare('SELECT 1').get();
    return json(response, 200, { status: 'ok' });
  }
  if (await users.router(request, response, pathname)) return;
  if (await bookings(request, response, pathname)) return;
  throw new HttpError(404, 'Маршрут API не найден.');
}, origin) : null;

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/api' || path.startsWith('/api/')) {
    if (api) return api(request, response, path);
    return json(response, 404, { error: 'Сайт подключён к Supabase.' });
  }
  return serve(request, response);
});
server.on('close', () => db?.close());
server.listen(port, host, () => console.log(`Velostation server ready on http://${host}:${server.address().port}`));
