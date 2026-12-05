export const radians = (degrees) => degrees * Math.PI / 180;

export function distanceKm([lat, lon], [nextLat, nextLon]) {
  const sinLat = Math.sin(radians(nextLat - lat) / 2);
  const sinLon = Math.sin(radians(nextLon - lon) / 2);
  const value = sinLat ** 2 + Math.cos(radians(lat)) * Math.cos(radians(nextLat)) * sinLon ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(value)));
}

export function stationLoop(station, points) {
  if (!Array.isArray(points)) return [];
  const waypoints = points.filter(point => Array.isArray(point) && point.length === 2 &&
    point.every(Number.isFinite) && Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180);
  if (waypoints.length < 2) return [];
  const origin = [station.lat, station.lon];
  return [origin, ...waypoints, origin];
}

export function measurePath(points) {
  const legs = points.slice(1).map((point, index) => distanceKm(points[index], point));
  const length = legs.reduce((sum, leg) => sum + leg, 0);
  return {
    length,
    pointAt(fraction) {
      let remaining = length * Math.max(0, Math.min(1, fraction));
      for (const [index, leg] of legs.entries()) {
        if (leg > 0 && remaining <= leg) {
          return points[index].map((value, axis) => value + (points[index + 1][axis] - value) * remaining / leg);
        }
        remaining -= leg;
      }
      return points.at(-1);
    },
  };
}

export function schemeProjector(points, width, height) {
  const lats = points.map(([lat]) => lat), lons = points.map(([,lon]) => lon);
  const south = Math.min(...lats), north = Math.max(...lats);
  const west = Math.min(...lons), east = Math.max(...lons);
  const cosine = Math.cos(radians((north + south) / 2));
  const scale = Math.min((width - 128) / Math.max(1e-8, (east - west) * cosine),
    (height - 104) / Math.max(1e-8, north - south));
  return ([lat, lon]) => [width / 2 + (lon - (west + east) / 2) * cosine * scale,
    height / 2 - (lat - (south + north) / 2) * scale];
}

export function stationProjector(stations) {
  const lats = stations.map(station => station.lat), lons = stations.map(station => station.lon);
  const north = Math.max(...lats), south = Math.min(...lats);
  const east = Math.max(...lons), west = Math.min(...lons);
  return ([lat, lon]) => [
    50 + (lon - (west + east) / 2) / Math.max(.008, east - west) * 100,
    50 - (lat - (south + north) / 2) / Math.max(.008, north - south) * 100,
  ];
}
