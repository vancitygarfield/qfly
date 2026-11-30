import { randomInt, randomUUID } from 'node:crypto';
import { findPlace, routeQuote } from '../web/assets/delivery.js';
import { canAssign, initialFleet } from '../web/assets/flight.js';
import { transaction } from './db.mjs';
import { checked, HttpError } from './http.mjs';

export function orderStore(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS drones (
      id TEXT PRIMARY KEY, callsign TEXT NOT NULL, model TEXT NOT NULL,
      max_weight REAL NOT NULL, max_distance REAL NOT NULL, battery INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('idle', 'assigned', 'flying')),
      lat REAL NOT NULL, lon REAL NOT NULL, speed REAL NOT NULL, drain REAL NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), request_key TEXT,
      pickup_id TEXT NOT NULL, dropoff_id TEXT NOT NULL, weight REAL NOT NULL, distance REAL NOT NULL, price INTEGER NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'to_pickup', 'loading', 'in_transit', 'arrived', 'delivered', 'cancelled')),
      drone_id TEXT REFERENCES drones(id), pin TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      UNIQUE (user_id, request_key)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS orders_by_user ON orders(user_id, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_order_per_drone ON orders(drone_id)
      WHERE drone_id IS NOT NULL AND status NOT IN ('delivered', 'cancelled');
  `);

  const droneFields = 'id, callsign, model, max_weight AS maxWeight, max_distance AS maxDistance, battery, status, lat, lon, speed, drain';
  const orderFields = `id, user_id AS userId, pickup_id AS pickupId, dropoff_id AS dropoffId, weight,
    distance, price, status, drone_id AS droneId, pin, created_at AS createdAt, updated_at AS updatedAt`;
  const findDrone = db.prepare(`SELECT ${droneFields} FROM drones WHERE id = ?`);
  const listDrones = db.prepare(`SELECT ${droneFields} FROM drones ORDER BY callsign`);
  const findOrder = db.prepare(`SELECT ${orderFields} FROM orders WHERE id = ?`);
  const findOrderByKey = db.prepare(`SELECT ${orderFields} FROM orders WHERE user_id = ? AND request_key = ?`);
  const listUserOrders = db.prepare(`SELECT ${orderFields} FROM orders WHERE user_id = ? ORDER BY created_at DESC, rowid DESC`);
  const listOrders = db.prepare(`SELECT ${orderFields} FROM orders ORDER BY created_at DESC, rowid DESC`);
  const listFleetOrders = db.prepare(`SELECT ${orderFields} FROM orders
    WHERE drone_id IS NOT NULL AND status NOT IN ('delivered', 'cancelled')`);
  const insertDrone = db.prepare(`
    INSERT OR IGNORE INTO drones (id, callsign, model, max_weight, max_distance, battery, status, lat, lon, speed, drain)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrder = db.prepare(`
    INSERT INTO orders (id, user_id, request_key, pickup_id, dropoff_id, weight, distance, price, status, pin, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `);
  const updateOrder = db.prepare('UPDATE orders SET status = ?, drone_id = ?, updated_at = ? WHERE id = ?');
  const updateDrone = db.prepare(`UPDATE drones
    SET max_weight = ?, max_distance = ?, battery = ?, status = ?, lat = ?, lon = ?, speed = ?, drain = ? WHERE id = ?`);
  transaction(db, () => {
    for (const { id, callsign, model, maxWeight, maxDistance, battery, status, lat, lon, speed, drain } of initialFleet()) {
      insertDrone.run(id, callsign, model, maxWeight, maxDistance, battery, status, lat, lon, speed, drain);
    }
  });

  function hydrate({ pickupId, dropoffId, ...row }) {
    return { ...row, pickup: findPlace(pickupId), dropoff: findPlace(dropoffId) };
  }

  function order(id, userId) {
    const row = findOrder.get(id);
    if (!row || (userId && row.userId !== userId)) throw new HttpError(404, 'Доставка не найдена.');
    return hydrate(row);
  }

  return {
    order,
    drone: (id) => id ? findDrone.get(id) : null,
    drones: () => listDrones.all(),
    allOrders: () => listOrders.all().map(hydrate),
    fleetOrders: () => listFleetOrders.all().map(hydrate),
    userOrders: (userId) => listUserOrders.all(userId).map(hydrate),
    saveOrder: (value) => updateOrder.run(value.status, value.droneId, value.updatedAt, value.id),
    saveDrone(value) {
      if (value) updateDrone.run(value.maxWeight, value.maxDistance, value.battery, value.status, value.lat, value.lon, value.speed, value.drain, value.id);
    },
    create(userId, data) {
      const { requestKey = null } = data;
      if (requestKey !== null && (typeof requestKey !== 'string' || !/^[a-f0-9]{32}$/.test(requestKey))) {
        throw new HttpError(400, 'Проверьте идентификатор запроса.');
      }
      const quote = checked(() => routeQuote(data));
      return transaction(db, () => {
        const previous = requestKey ? findOrderByKey.get(userId, requestKey) : null;
        if (previous) {
          if (previous.pickupId !== data.pickupId || previous.dropoffId !== data.dropoffId || previous.weight !== data.weight) {
            throw new HttpError(409, 'Данные повторного запроса отличаются от сохранённой доставки.');
          }
          return { order: hydrate(previous), created: false };
        }
        if (!listDrones.all().some((drone) => canAssign(drone, quote))) {
          throw new HttpError(409, 'Нет свободного борта. Попробуйте позже.');
        }
        const id = randomUUID();
        const now = new Date().toISOString();
        insertOrder.run(id, userId, requestKey, quote.pickup.id, quote.dropoff.id, quote.weight,
          quote.distance, quote.price, String(randomInt(1000, 10_000)), now, now);
        return { order: order(id, userId), created: true };
      });
    },
  };
}
