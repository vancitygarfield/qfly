import { access } from 'node:fs/promises';
import { createServer } from 'node:http';
import { staticHandler } from '../scripts/static.mjs';
import { openDatabase } from './db.mjs';
import { apiHandler, HttpError, json } from './http.mjs';
import { accounts } from './accounts.mjs';
import { orderStore } from './order-store.mjs';
import { ordersApi } from './orders.mjs';
import { dispatchApi } from './dispatch.mjs';
import { sharedFleet } from '../web/assets/flight.js';

const root = new URL('../dist/', import.meta.url);
try {
  await access(new URL('index.html', root));
} catch {
  throw Error('Frontend build missing. Run npm run build first.');
}

const db = openDatabase(process.env.QFLY_DB || 'data/qfly.sqlite');
const serve = staticHandler(root, (html) => html.replace('name="qfly-mode" content="demo"', 'name="qfly-mode" content="server"'));
const origin = process.env.QFLY_ORIGIN ? new URL(process.env.QFLY_ORIGIN).origin : '';
const users = accounts(db, { secure: origin.startsWith('https://') || process.env.QFLY_SECURE_COOKIES === '1' });
await users.seedAdmin(process.env.QFLY_ADMIN_EMAIL, process.env.QFLY_ADMIN_PASSWORD);
const store = orderStore(db);
const deliveries = ordersApi(db, store, users.requireUser);
const dispatcher = dispatchApi(db, store, users.requireUser);
const api = apiHandler(async (request, response, pathname) => {
  if (request.method === 'GET' && pathname === '/api/health') {
    db.prepare('SELECT 1').get();
    return json(response, 200, { status: 'ok' });
  }
  if (request.method === 'GET' && pathname === '/api/fleet') {
    const flights = sharedFleet(store.fleetOrders(), store.drones());
    return json(response, 200, { time: Date.now(), flights });
  }
  if (await users.router(request, response, pathname)) return;
  if (await deliveries(request, response, pathname)) return;
  if (await dispatcher(request, response, pathname)) return;
  throw new HttpError(404, 'Маршрут API не найден.');
}, origin);

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '127.0.0.1';
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/api' || path.startsWith('/api/')) return api(request, response, path);
  return serve(request, response);
});

server.on('close', () => db.close());
server.listen(port, host, () => {
  console.log(`QFly server ready on http://${host}:${server.address().port}`);
});
