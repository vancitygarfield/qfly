import { cancelDelivery, confirmDelivery, openOrder } from '../web/assets/flight.js';
import { transaction } from './db.mjs';
import { checked, json, readJson } from './http.mjs';

export function ordersApi(db, store, requireUser) {
  return async (request, response, path) => {
    const method = request.method;
    if (path === '/api/orders' && ['GET', 'POST'].includes(method)) {
      if (method === 'GET') {
        const user = requireUser(request);
        json(response, 200, { orders: store.userOrders(user.id).map((order) => openOrder(order)) });
        return true;
      }
      requireUser(request);
      const data = await readJson(request);
      const user = requireUser(request);
      const result = store.create(user.id, data);
      json(response, result.created ? 201 : 200, { order: openOrder(result.order, store.drone(result.order.droneId)) });
      return true;
    }

    const match = /^\/api\/orders\/([a-z0-9-]{1,64})(?:\/(cancel|confirm))?$/.exec(path);
    if (!match) return false;
    const [, id, action] = match;
    if (!action && method === 'GET') {
      const order = store.order(id, requireUser(request).id);
      json(response, 200, { order: openOrder(order, store.drone(order.droneId)), time: Date.now() });
      return true;
    }
    if (!action || method !== 'POST') return false;
    requireUser(request);
    const pin = action === 'confirm' ? (await readJson(request)).pin : null;
    const user = requireUser(request);
    transaction(db, () => {
      const order = store.order(id, user.id);
      const drone = store.drone(order.droneId);
      checked(() => action === 'cancel' ? cancelDelivery(order, drone) : confirmDelivery(order, drone, pin), 409);
      store.saveOrder(order);
      store.saveDrone(drone);
    });
    json(response, 200, {});
    return true;
  };
}
