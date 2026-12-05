import { distanceKm } from './geo.js';
import { quantityOf } from './booking-group-data.js';

export const slotsPerStation = scope => scope === 'nearby' ? 2 : 3;
const stationLimit = 4;
const resultLimit = 8;
const code = /^[a-z0-9][a-z0-9-]*$/;
const validCode = value => typeof value === 'string' && code.test(value);

export function readRentalOptions({ day, stationId, type, hours, bikeId, scope, quantity } = {}) {
  const parsedDay = /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? new Date(day + 'T00:00:00Z') : null;
  if (!Number.isFinite(parsedDay?.getTime()) || parsedDay.toISOString().slice(0, 10) !== day) {
    throw Error('Выберите дату проката.');
  }
  if (!validCode(stationId) || !validCode(type) || bikeId != null && !validCode(bikeId)) {
    throw Error('Проверьте станцию и велосипед.');
  }
  const duration = Number(hours);
  if (!Number.isInteger(duration) || duration < 1 || duration > 4 || !['station', 'nearby'].includes(scope)) {
    throw Error('Выберите тариф и область поиска.');
  }
  const required = quantityOf(quantity);
  if (quantity != null && Number(quantity) !== required || bikeId && required > 1) throw Error('Проверьте количество велосипедов.');
  return { day, stationId, type, hours: duration, bikeId: bikeId ?? null, scope, quantity: required };
}

export function rentalOptionStations(stations, selectedId, scope) {
  const selected = stations.find(station => station.id === selectedId);
  if (!selected) return [];
  if (scope === 'station') return [selected];
  const origin = [selected.lat, selected.lon];
  const nearby = stations.filter(station => station.id !== selectedId)
    .map(station => ({ station, km: distanceKm(origin, [station.lat, station.lon]) }))
    .sort((a, b) => a.km - b.km || (a.station.id < b.station.id ? -1 : 1))
    .slice(0, stationLimit - 1).map(row => row.station);
  return [selected, ...nearby];
}

export function rankedRentalOptions(rows, stations) {
  const ranks = new Map(stations.map((station, index) => [station.id, index]));
  return rows.toSorted((a, b) => a.startsAt - b.startsAt || ranks.get(a.stationId) - ranks.get(b.stationId)).slice(0, resultLimit);
}
