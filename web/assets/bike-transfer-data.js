import { bikeById, stationById } from './rentals.js';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export function readBikeTransfer({ bikeId, from, to, requestId, expected }) {
  if (![bikeId, from, to].every(value => typeof value === 'string' && value.trim()) ||
      typeof requestId !== 'string' || !uuid.test(requestId) ||
      expected != null && expected !== '' && (typeof expected !== 'string' || !uuid.test(expected))) {
    throw Error('Выберите велосипед и новую станцию.');
  }
  if (from === to) throw Error('Выберите другую станцию.');
  return { bikeId, from, to, requestId, expected: expected || null };
}

export function bikeTransfer(input, latest, hasBooking, repairing, actor, now = Date.now()) {
  const bike = bikeById(input.bikeId);
  if (!bike || !stationById(input.to)?.active) throw Error('Велосипед или станция недоступны.');
  if (latest?.id === input.requestId && latest.staffId === actor.id &&
      latest.from === input.from && latest.to === input.to && bike.station.id === input.to) return latest;
  if ((latest?.id ?? null) !== input.expected || bike.station.id !== input.from) {
    throw Error('Станция велосипеда изменилась. Обновите парк.');
  }
  if (repairing) throw Error('Сначала верните велосипед из ремонта.');
  if (hasBooking) throw Error('У велосипеда есть поездка или бронь. Перенос пока недоступен.');
  return { id: input.requestId, bikeId: bike.id, from: input.from, to: input.to,
    movedAt: now, staffId: actor.id, staffName: actor.name || '' };
}

export function movedCatalog(catalog, latest) {
  if (!latest.size) return catalog;
  return { ...catalog, bikes: catalog.bikes.map(bike => {
    const event = latest.get(bike.id);
    return event ? { ...bike, station_id: event.to } : bike;
  }) };
}
