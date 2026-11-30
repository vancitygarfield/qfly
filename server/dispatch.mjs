import { advanceFlight, assignDrone, cancelDelivery, configureDrone, stagesAfter } from '../web/assets/flight.js';
import { transaction } from './db.mjs';
import { checked, HttpError, json, readJson } from './http.mjs';

export function dispatchApi(db, store, requireUser) {
  function requireDispatcher(request) {
    if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Доступно только диспетчеру.');
  }

  return async (request, response, path) => {
    if (path === '/api/admin' && request.method === 'GET') {
      requireDispatcher(request);
      const orders = store.allOrders().map(({ pin, ...order }) => order);
      json(response, 200, { orders, drones: store.drones(), time: Date.now() });
      return true;
    }

    const droneMatch = /^\/api\/admin\/drones\/([a-z0-9-]{1,64})$/.exec(path);
    if (droneMatch && request.method === 'PATCH') {
      requireDispatcher(request);
      const data = await readJson(request);
      requireDispatcher(request);
      transaction(db, () => {
        const drone = store.drone(droneMatch[1]);
        if (!drone) throw new HttpError(404, 'Дрон не найден.');
        checked(() => configureDrone(drone, data));
        store.saveDrone(drone);
      });
      json(response, 200, {});
      return true;
    }

    const orderMatch = /^\/api\/admin\/orders\/([a-z0-9-]{1,64})\/(assign|advance|cancel)$/.exec(path);
    if (!orderMatch || request.method !== 'POST') return false;
    const [, id, action] = orderMatch;
    requireDispatcher(request);
    const data = action === 'cancel' ? {} : await readJson(request);
    requireDispatcher(request);
    transaction(db, () => {
      const order = store.order(id);
      const drone = store.drone(order.droneId);
      if (action === 'assign') {
        if (typeof data.droneId !== 'string' || !/^[a-z0-9-]{1,64}$/.test(data.droneId)) {
          throw new HttpError(400, 'Выберите борт.');
        }
        const next = store.drone(data.droneId);
        if (!next) throw new HttpError(404, 'Дрон не найден.');
        checked(() => assignDrone(order, drone, next), 409);
        if (drone?.id !== next.id) store.saveDrone(drone);
        store.saveDrone(next);
      } else {
        if (action === 'advance') {
          if (typeof data.expectedStage !== 'string' || !Object.hasOwn(stagesAfter, data.expectedStage)) {
            throw new HttpError(400, 'Укажите текущий этап доставки.');
          }
          checked(() => advanceFlight(order, drone, data.expectedStage), 409);
        } else {
          checked(() => cancelDelivery(order, drone), 409);
        }
        store.saveDrone(drone);
      }
      store.saveOrder(order);
    });
    json(response, 200, {});
    return true;
  };
}
