import { distanceKm } from './geo.js';
import { money, stationById, stations, types } from './rentals.js';
import { escapeHtml, icon } from './views.js';

const distanceFormat = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 1 });
export const stockRefreshDelay = 60_000;
export const stockCacheLifetime = 5 * stockRefreshDelay;
export const distanceLabel = km => km < 1 ? Math.round(km * 1000) + ' м' : distanceFormat.format(km) + ' км';

export function stockAt(counts, stationId, type) {
  const count = counts?.[stationId]?.[type];
  return Number.isSafeInteger(count) && count >= 0 ? count : undefined;
}

export function stationStockLabel(count, quantity = 1, cached = false) {
  if (count == null) return 'Наличие уточняется';
  if (!count) return cached ? 'Свободных не было' : 'Нет свободных';
  const label = (cached ? 'Было свободно ' : 'Свободно ') + count;
  return count < quantity ? label + ' из ' + quantity : label;
}

export function stationAlternatives(counts, { stationId, type, bikeId, quantity = 1, stationAllowed = () => true }, nearbyLimit = 1) {
  const selected = stationById(stationId);
  if (!selected) return [];
  const sameStation = Object.keys(types).flatMap(otherType => {
    const count = stockAt(counts, stationId, otherType);
    if (count == null || count < quantity || (otherType === type && !bikeId) || !stationAllowed(selected)) return [];
    return [{ stationId, type: otherType, count, kind: otherType === type ? 'bike' : 'type' }];
  });
  const center = [selected.lat, selected.lon];
  const nearby = stations.flatMap(station => {
    const count = stockAt(counts, station.id, type);
    if (station.id === stationId || count == null || count < quantity || !stationAllowed(station)) return [];
    return [{ stationId: station.id, type, count, kind: 'station', km: distanceKm(center, [station.lat, station.lon]) }];
  }).sort((a, b) => a.km - b.km).slice(0, nearbyLimit);
  return [...sameStation, ...nearby];
}

export function alternativeDetails({ stationId, type, count, kind, km }, hours, quantity = 1) {
  const item = types[type];
  const station = kind === 'station';
  const title = station ? stationById(stationId).name
    : kind === 'bike' ? 'Другой велосипед того же типа' : item.name + ' на этой станции';
  const detail = station ? distanceLabel(km) + ' по прямой от этой станции'
    : money(item.price * hours * quantity) + (quantity > 1 ? ' за группу · ' : ' за ') + hours + ' ч';
  return `${icon(station ? 'pin' : item.icon)}<span><strong>${escapeHtml(title)}</strong>
    <small>Свободно ${count} · ${detail}</small></span>${icon('arrow')}`;
}
