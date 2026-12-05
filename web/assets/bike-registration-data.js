import { bikeById, stationById, types } from './rentals.js';

const numberPattern = /^[a-z0-9][a-z0-9-]{0,63}$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function bikeNumber(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}
export const isBikeNumber = value => typeof value === 'string' && numberPattern.test(value);

export function readBikeCode(value) {
  const text = value.trim();
  const direct = bikeNumber(text).replace(/^velostation:bike:/, '');
  if (bikeById(direct) || isBikeNumber(direct)) return direct;
  try {
    const url = new URL(text);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const prefix = '#/booking/new?';
    const number = bikeNumber(url.hash.startsWith(prefix) ? new URLSearchParams(url.hash.slice(prefix.length)).get('bike')
      : url.pathname === '/booking/new' ? url.searchParams.get('bike') : null);
    if (bikeById(number) || isBikeNumber(number)) return number;
  } catch { /* Ignore codes that are neither bike numbers nor booking links. */ }
  return null;
}

export function readBikeRegistration(data) {
  const { stationId, typeId, requestId } = data ?? {};
  const bikeId = bikeNumber(data?.bikeId);
  if (!isBikeNumber(bikeId)) throw Error('Введите номер до 64 знаков. Используйте латинские буквы, цифры и дефис.');
  if (typeof requestId !== 'string' || !uuid.test(requestId)) throw Error('Не удалось распознать запрос. Попробуйте снова.');
  if (typeof stationId !== 'string' || !stationId || typeof typeId !== 'string' || !typeId) {
    throw Error('Выберите станцию и тип велосипеда.');
  }
  return { bikeId, stationId, typeId, requestId };
}

export function bikeRegistration(input, previous, catalog, actor) {
  if (previous) {
    if (previous.staffId === actor.id && previous.bikeId === input.bikeId &&
        previous.stationId === input.stationId && previous.typeId === input.typeId) return previous;
    throw Error('Запрос уже использован для другого велосипеда.');
  }
  if (!stationById(input.stationId)?.active || !Object.hasOwn(types, input.typeId)) {
    throw Error('Станция или тип велосипеда недоступны.');
  }
  if (catalog.bikes.some(bike => bike.id === input.bikeId)) throw Error('Велосипед с таким номером уже есть в парке.');
  return { ...input, registeredAt: Date.now(), staffId: actor.id, staffName: actor.name || '' };
}

export function registeredCatalog(catalog, additions) {
  if (!additions?.length) return catalog;
  const ids = new Set(catalog.bikes.map(bike => bike.id));
  const bikes = additions.filter(row => !ids.has(row.bikeId))
    .map(row => ({ id: row.bikeId, station_id: row.stationId, type_id: row.typeId }));
  return { ...catalog, bikes: [...catalog.bikes, ...bikes] };
}

export function registrationResult({ bikeId, stationId, typeId, registeredAt }) {
  return { bikeId, stationId, typeId, registeredAt };
}
