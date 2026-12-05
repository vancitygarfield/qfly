import { brand } from './rentals.js';
import { escapeHtml } from './views.js';

const xmlText = value => escapeHtml(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');

function trackDocument(name, details, segments) {
  const lines = segments.map(segment => {
    const points = segment.map(([lat, lon]) => {
      const longitude = lon.toFixed(8);
      return `<trkpt lat="${lat.toFixed(8)}" lon="${longitude === '180.00000000' ? '-180.00000000' : longitude}"/>`;
    });
    return `    <trkseg>\n      ${points.join('\n      ')}\n    </trkseg>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${xmlText(brand)}" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>${xmlText(name)}</name><desc>${xmlText(details)}</desc>
${lines.join('\n')}
  </trk>
</gpx>`;
}

export function gpxTrack(route, demo) {
  const details = (demo ? 'Демонстрационная схема. ' : '') + 'Старт и финиш · ' + route.station.name;
  return trackDocument(route.name, details, [route.points]);
}

export function phoneGpx(segments) {
  return trackDocument('Мой маршрут', 'Участки пути из замера на телефоне.', segments.filter(segment => segment.length > 1));
}
