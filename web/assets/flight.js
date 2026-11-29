import { distanceBetween, findPlace, limits } from './delivery.js';

export function initialFleet() {
  return [
    ['qf-01', 'QF-01', 'Saryarka', 4, 15, 94, 'baiterek'],
    ['qf-02', 'QF-02', 'Yesil', 2, 10, 82, 'expo'],
    ['qf-03', 'QF-03', 'Arna', 3, 12, 76, 'riverside'],
  ].map(([id, callsign, model, maxWeight, maxDistance, battery, pointId]) => {
    const { lat, lon } = findPlace(pointId);
    return { id, callsign, model, maxWeight, maxDistance, battery, lat, lon, status: 'idle', speed: 1, drain: 2 };
  });
}

export const isActive = (order) => !['cancelled', 'delivered'].includes(order.status);
export const stagesAfter = Object.freeze({ pending: 'to_pickup', to_pickup: 'loading', loading: 'in_transit', in_transit: 'arrived' });
export const canAssign = (drone, order) => drone.status === 'idle' && drone.battery >= limits.battery &&
  order.weight <= drone.maxWeight && order.distance <= drone.maxDistance;

function setStage(order, status) {
  order.status = status;
  order.updatedAt = new Date().toISOString();
}

export function assignDrone(order, previous, drone) {
  if (order.status !== 'pending') throw Error('Борт можно назначить только до вылета.');
  if (!drone) throw Error('Дрон не найден.');
  if (previous?.id === drone.id) return;
  if (!canAssign(drone, order)) throw Error('Борт занят или не подходит для маршрута.');
  if (previous) previous.status = 'idle';
  drone.status = 'assigned';
  order.droneId = drone.id;
  setStage(order, 'pending');
}

export function advanceFlight(order, drone, expectedStage) {
  if (order.status !== expectedStage) throw Error('Статус уже изменился. Обновите очередь.');
  const next = stagesAfter[order.status];
  if (!next || !drone) throw Error('Сначала назначьте борт или проверьте текущий этап.');
  if (next === 'loading' || next === 'arrived') {
    const point = next === 'loading' ? order.pickup : order.dropoff;
    drone.battery = Math.max(0, drone.battery - Math.round(distanceBetween(drone, point) * drone.drain));
    drone.lat = point.lat;
    drone.lon = point.lon;
  }
  drone.status = ['to_pickup', 'in_transit'].includes(next) ? 'flying' : 'assigned';
  setStage(order, next);
}

export function cancelDelivery(order, drone) {
  if (order.status !== 'pending') throw Error('Отменить можно только ожидающую доставку.');
  if (drone) drone.status = 'idle';
  setStage(order, 'cancelled');
}

export function confirmDelivery(order, drone, pin) {
  if (order.status !== 'arrived') throw Error('Посылка ещё не готова к выдаче.');
  if (order.pin !== pin) throw Error('Неверный PIN. Проверьте код в карточке.');
  if (drone) drone.status = 'idle';
  setStage(order, 'delivered');
}

export function openOrder(order, drone) {
  const { pin, ...details } = order;
  return { ...details, drone: isActive(order) ? drone : null, pin: order.status === 'arrived' ? pin : null };
}

export function configureDrone(drone, data) {
  if (!drone) throw Error('Дрон не найден.');
  if (drone.status !== 'idle') throw Error('Изменять настройки можно, пока борт свободен.');
  const ranges = { maxWeight: [.1, 20], maxDistance: [.1, 100], speed: [.25, 3], drain: [0, 20] };
  const values = {};
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const raw = data[key];
    const value = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN;
    if (!Number.isFinite(value) || value < min || value > max) throw Error('Проверьте допустимые значения параметров.');
    values[key] = value;
  }
  Object.assign(drone, values);
}

export function etaMinutes(order, drone) {
  if (order.status === 'to_pickup') return Math.ceil(distanceBetween(drone, order.pickup) / drone.speed);
  if (order.status === 'in_transit') return Math.ceil(distanceBetween(drone, order.dropoff) / drone.speed);
  return null;
}

export function flightTarget(order) {
  if (order?.status === 'to_pickup') return order.pickup;
  if (order?.status === 'in_transit') return order.dropoff;
  return null;
}

export function flightFrame(order, drone, now = Date.now()) {
  const target = flightTarget(order);
  if (!target) return { ...drone, progress: null };
  const distance = distanceBetween(drone, target);
  const duration = Math.min(36_000, Math.max(8_000, distance * 6_000 / drone.speed));
  const start = Date.parse(order.updatedAt);
  const progress = Number.isFinite(start) ? Math.min(1, Math.max(0, (now - start) / duration)) : 0;
  return {
    ...drone,
    lat: drone.lat + (target.lat - drone.lat) * progress,
    lon: drone.lon + (target.lon - drone.lon) * progress,
    battery: Math.max(0, drone.battery - Math.round(distance * drone.drain * progress)),
    progress,
  };
}

export function sharedFleet(orders, drones) {
  const active = new Map(orders.filter((order) => order.droneId && flightTarget(order))
    .map((order) => [order.droneId, order]));
  return drones.map(({ id, callsign, lat, lon, battery, speed, drain, status }) => {
    const order = active.get(id);
    const leg = order?.status === 'to_pickup' ? 'pickup' : 'dropoff';
    const target = flightTarget(order);
    return {
      drone: { id, callsign, lat, lon, battery, speed, drain, status },
      order: target ? { status: order.status, updatedAt: order.updatedAt, [leg]: { lat: target.lat, lon: target.lon } } : null,
    };
  });
}
