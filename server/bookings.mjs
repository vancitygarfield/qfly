import { randomUUID } from 'node:crypto';
import { allocateBooking, bikeTariffs, bookingChanges, publicBooking, sameBooking, stationAvailability, validateRequestKey } from '../web/assets/rentals.js';
import { transaction } from './db.mjs';
import { checked, HttpError, json, readJson } from './http.mjs';

export function bookingsApi(db, requireUser) {
  transaction(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), request_key TEXT NOT NULL,
        station_id TEXT NOT NULL, type TEXT NOT NULL, bike_id TEXT NOT NULL,
        starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, hours INTEGER NOT NULL, total INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('booked', 'picked_up', 'returned', 'cancelled')),
        picked_up_at INTEGER, returned_at INTEGER, distance_meters INTEGER, starts_now INTEGER NOT NULL DEFAULT 0,
        UNIQUE (user_id, request_key)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS live_bookings ON bookings(ends_at) WHERE status IN ('booked', 'picked_up');
    `);
    const columns = new Set(db.prepare('PRAGMA table_info(bookings)').all().map(({ name }) => name));
    for (const column of ['picked_up_at', 'returned_at', 'distance_meters']) {
      if (!columns.has(column)) db.exec(`ALTER TABLE bookings ADD COLUMN ${column} INTEGER`);
    }
    if (!columns.has('starts_now')) db.exec('ALTER TABLE bookings ADD COLUMN starts_now INTEGER NOT NULL DEFAULT 0');
  });
  const fields = `id, user_id AS userId, request_key AS requestKey, station_id AS stationId, type, bike_id AS bikeId,
    starts_at AS startsAt, ends_at AS endsAt, hours, total, status,
    picked_up_at AS pickedUpAt, returned_at AS returnedAt, distance_meters AS distanceMeters, starts_now AS startsNow`;
  const byId = db.prepare('SELECT ' + fields + ' FROM bookings WHERE id = ?');
  const byKey = db.prepare('SELECT ' + fields + ' FROM bookings WHERE user_id = ? AND request_key = ?');
  const byUser = db.prepare('SELECT ' + fields + ' FROM bookings WHERE user_id = ? ORDER BY starts_at DESC');
  const staffList = db.prepare('SELECT ' + fields + ' FROM bookings ORDER BY starts_at DESC');
  const active = db.prepare('SELECT ' + fields + " FROM bookings WHERE status = 'picked_up' OR (status = 'booked' AND ends_at > ?)");
  const insert = db.prepare(`
    INSERT INTO bookings (id, user_id, request_key, station_id, type, bike_id, starts_at, ends_at, hours, total, starts_now, status, picked_up_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const update = db.prepare('UPDATE bookings SET status = ?, picked_up_at = ?, returned_at = ?, distance_meters = ? WHERE id = ?');

  return async (request, response, path) => {
    const method = request.method;
    if (method === 'GET' && path === '/api/availability') {
      const params = new URL(request.url, 'http://localhost').searchParams;
      const start = params.has('start') ? Number(params.get('start')) : undefined;
      const hours = params.has('hours') ? Number(params.get('hours')) : 1;
      const now = Date.now();
      const bikeId = params.get('bike') ?? undefined;
      const bookings = active.all(now);
      json(response, 200, checked(() => params.get('now') === '1'
        ? bikeTariffs(bookings, bikeId, now)
        : stationAvailability(bookings, start, hours, now, bikeId)));
      return true;
    }
    if (method === 'GET' && path === '/api/staff/bookings') {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      json(response, 200, { bookings: staffList.all().map(publicBooking) });
      return true;
    }
    if (path === '/api/bookings' && method === 'GET') {
      const user = requireUser(request);
      json(response, 200, { bookings: byUser.all(user.id).map(publicBooking) });
      return true;
    }
    if (path === '/api/bookings' && method === 'POST') {
      requireUser(request);
      const data = await readJson(request);
      const user = requireUser(request);
      checked(() => validateRequestKey(data.requestKey));
      const result = transaction(db, () => {
        const previous = byKey.get(user.id, data.requestKey);
        if (previous) {
          if (!sameBooking(previous, data)) throw new HttpError(409, 'Этот запрос уже использован для другой брони.');
          return { booking: previous, created: false };
        }
        const now = Date.now();
        const slot = checked(() => allocateBooking(active.all(now), data, now), 409);
        const id = randomUUID();
        insert.run(id, user.id, data.requestKey, slot.stationId, slot.type, slot.bikeId,
          slot.startsAt, slot.endsAt, slot.hours, slot.total, Number(slot.startsNow), slot.status, slot.pickedUpAt);
        return { booking: byId.get(id), created: true };
      });
      json(response, result.created ? 201 : 200, { booking: publicBooking(result.booking) });
      return true;
    }
    const match = /^\/api\/bookings\/([a-f0-9-]{36})(?:\/(cancel|pickup|return))?$/.exec(path);
    if (!match || method !== (match[2] ? 'POST' : 'GET')) return false;
    const [, id, action] = match;
    let user = requireUser(request);
    let distanceKm;
    if (action === 'return' && (request.headers['transfer-encoding'] || Number(request.headers['content-length']) > 0)) {
      ({ distanceKm } = await readJson(request));
      user = requireUser(request);
    }
    const staff = user.role === 'admin';
    function bookingForUser() {
      const booking = byId.get(id);
      if (!booking || (!staff && booking.userId !== user.id)) throw new HttpError(404, 'Бронь не найдена.');
      return booking;
    }
    const booking = action ? transaction(db, () => {
      const item = bookingForUser();
      const now = Date.now();
      Object.assign(item, checked(() => bookingChanges(item, action, active.all(now), { staff, now, distanceKm }), 409));
      update.run(item.status, item.pickedUpAt, item.returnedAt, item.distanceMeters, item.id);
      return item;
    }) : bookingForUser();
    json(response, 200, { booking: publicBooking(booking) });
    return true;
  };
}
