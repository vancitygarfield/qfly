import { distanceKm } from './geo.js';

const maxPoints = 30_000;
const namespaces = new Set([null, 'http://www.topografix.com/GPX/1/0', 'http://www.topografix.com/GPX/1/1']);
export const maxGpxFileSize = 5 * 1024 * 1024;

function makeTrackPath(segments) {
  const legs = [];
  let length = 0;
  for (const segment of segments) {
    for (let i = 1; i < segment.length; i++) {
      const from = segment[i - 1], to = segment[i];
      const km = distanceKm(from, to);
      if (!km) continue;
      length += km;
      legs.push({ from, to, km, end: length });
    }
  }
  return {
    length,
    pointAt(fraction) {
      if (fraction <= 0) return segments[0][0];
      if (fraction >= 1) return segments.at(-1).at(-1);
      const km = length * fraction;
      let low = 0, high = legs.length - 1;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (legs[middle].end < km) low = middle + 1;
        else high = middle;
      }
      const leg = legs[low];
      const part = (km - leg.end + leg.km) / leg.km;
      return leg.from.map((value, axis) => value + (leg.to[axis] - value) * part);
    },
  };
}

function coordinate(value) {
  const decimal = value?.trim();
  return decimal && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(decimal) ? Number(decimal) : NaN;
}

export function readGpx(text) {
  if (/<!doctype\b/i.test(text)) throw Error('GPX с объявлением DOCTYPE открыть нельзя.');
  const document = new DOMParser().parseFromString(text, 'application/xml');
  const root = document.documentElement;
  if (root?.localName !== 'gpx' || !namespaces.has(root.namespaceURI) || document.querySelector('parsererror')) {
    throw Error('Файл GPX повреждён или имеет другой формат.');
  }
  const children = (element, name) => [...element.children].filter(child => child.namespaceURI === root.namespaceURI && child.localName === name);
  const tracks = [];
  let total = 0;
  let rejected = 0;
  for (const node of root.children) {
    const route = node.localName === 'rte';
    if (node.namespaceURI !== root.namespaceURI || !route && node.localName !== 'trk') continue;
    const containers = route ? [node] : children(node, 'trkseg');
    const segments = [];
    let longitude;
    for (const container of containers) {
      let segment = [];
      for (const child of children(container, route ? 'rtept' : 'trkpt')) {
        if (++total > maxPoints) throw Error('В файле больше 30 000 точек. Откройте более короткий участок маршрута.');
        const lat = coordinate(child.getAttribute('lat'));
        const lon = coordinate(child.getAttribute('lon'));
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
          if (segment.length > 1) segments.push(segment);
          segment = [];
          rejected++;
          continue;
        }
        longitude = longitude == null ? lon : lon + 360 * Math.round((longitude - lon) / 360);
        segment.push([lat, longitude]);
      }
      if (segment.length > 1) segments.push(segment);
    }
    if (!segments.length) continue;
    const path = makeTrackPath(segments);
    if (path.length <= 0) continue;
    const name = children(node, 'name')[0]?.textContent.trim().slice(0, 100) || 'Маршрут ' + (tracks.length + 1);
    tracks.push({ name, segments, path, points: segments.reduce((count, segment) => count + segment.length, 0) });
  }
  if (!tracks.length) throw Error('В GPX нет маршрута хотя бы из двух разных точек.');
  return { tracks, rejected };
}
