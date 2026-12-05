import { routeCatalog, stationById } from './rentals.js';
import { measurePath, stationLoop } from './geo.js';
import { routeMinutes } from './cycling-plan.js';

const distanceFormat = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 1 });

export function routesFromCatalog() {
  return routeCatalog.flatMap(ride => {
    const station = stationById(ride.station_id);
    if (!station?.active) return [];
    const points = stationLoop(station, ride.points);
    if (!points.length) return [];
    const path = measurePath(points);
    if (!path.length) return [];
    return [{ ...ride, station, stationId: station.id, points, path, distance: distanceFormat.format(path.length),
      minutes: routeMinutes(path.length) }];
  });
}
