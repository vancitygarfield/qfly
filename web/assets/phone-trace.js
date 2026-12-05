import { distanceKm, schemeProjector } from './geo.js';
import { formatTime } from './rentals.js';
import { distanceLabel } from './station-alternatives.js';
import { escapeHtml, icon } from './views.js';
import { phoneGpx } from './route-file.js';
import { drawMapContext, isNearAstana } from './map-context.js';
import { mapStage, mountMapViewport } from './street-maps.js';

const width = 352;
const height = 212;
const pointLimit = 640;
const geoOrigin = [51.2, 71.343];
const geoStep = .0001;
const geoProject = ([lat, lon]) => [(lon - geoOrigin[1]) / geoStep, (geoOrigin[0] - lat) / geoStep];
const coordinate = point => point.map(value => value.toFixed(1)).join(' ');
const noPointMessages = {
  locating: 'Ждём первую точку телефона.',
  weak: 'Ждём более точную геопозицию для схемы.',
  stale: 'Координаты телефона пока не получены.',
  denied: 'Браузер не разрешил показать телефон на схеме.',
  unavailable: 'Телефон пока нельзя показать на схеме.',
  paused: 'Координаты этой поездки видны во время замера в текущей вкладке.',
};

export function traceExportView() {
  return `<div class="phone-trace-export" data-trace-export hidden>
    <button class="button button-outline" type="button">${icon('download')} Скачать мой путь в GPX</button>
    <small>В файле будут координаты записанных участков.</small>
    <p role="status"></p>
  </div>`;
}

export function phoneTraceView(station) {
  if (!station) return '';
  return `<details class="phone-trace" data-phone-trace data-signal="waiting">
    <summary>${icon('map')} <span>Мой путь на схеме</span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="phone-trace-body">
      <p data-trace-reading>Запустите замер, чтобы показать телефон на схеме.</p>
      ${mapStage({ label: 'Карта пути телефона', schemeLabel: 'Схема пути телефона', schemeBadge: '↑ Север', localOnly: true,
        scheme: `<svg viewBox="0 0 ${width} ${height}" aria-hidden="true" class="phone-trace-map">
        <defs><pattern id="phone-trace-grid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0v16"/></pattern></defs>
        <rect width="${width}" height="${height}" fill="url(#phone-trace-grid)"/>
        <g data-map-context></g>
        <path data-trace-line class="phone-trace-line" d=""/>
        <circle data-trace-accuracy class="phone-trace-accuracy" cx="0" cy="0" r="0"/>
        <g data-trace-station class="phone-trace-station" transform="translate(${width / 2} ${height / 2})">
          <path d="M0 9S-8 2-8-3a8 8 0 1 1 16 0C8 2 0 9 0 9Z"/><circle cy="-3" r="2.5"/>
        </g>
        <circle data-trace-phone class="phone-trace-phone" cx="0" cy="0" r="6.5"/>
        </svg>`,
      })}
      <div class="phone-trace-tools"><div class="phone-trace-key" aria-label="Обозначения на схеме"><span>${icon('pin')} ${escapeHtml(station.name)}</span><span><i aria-hidden="true"></i> Ваш телефон</span></div>
        <button type="button" class="button button-outline" data-trace-fit>${icon('locate')} Весь путь</button></div>
      <p class="phone-trace-note">Расстояние до станции указано по прямой.</p>
      ${traceExportView()}
    </div>
  </details>`;
}

export function mountPhoneTrace(panel, station, returnForm) {
  const details = panel.querySelector('[data-phone-trace]');
  if (!details || !station) return;
  const target = [station.lat, station.lon];
  const reading = details.querySelector('[data-trace-reading]');
  const marker = details.querySelector('[data-trace-phone]');
  const accuracy = details.querySelector('[data-trace-accuracy]');
  const stationMarker = details.querySelector('[data-trace-station]');
  const line = details.querySelector('[data-trace-line]');
  const terrain = details.querySelector('[data-map-context]');
  const exports = [details.querySelector('[data-trace-export]'), returnForm?.querySelector('[data-trace-export]')].filter(Boolean);
  const segments = [];
  let total = 0;
  let last;
  let trimmed = false;
  let state = 'idle';
  let projection;
  let adjusted = false;
  let terrainLoaded = false;
  const hasTrack = () => segments.some(segment => segment.length > 1);
  const viewport = mountMapViewport(details, undefined, undefined, { localOnly: true, onSchemeMove() { adjusted = true; } });

  function fit(points) {
    projection = schemeProjector(points, width, height);
    const origin = projection(geoOrigin);
    const east = projection([geoOrigin[0], geoOrigin[1] + geoStep]);
    const south = projection([geoOrigin[0] - geoStep, geoOrigin[1]]);
    terrain.setAttribute('transform', `matrix(${east[0] - origin[0]} 0 0 ${south[1] - origin[1]} ${origin[0]} ${origin[1]})`);
  }

  function fitRoute() {
    viewport.navigation.reset();
    adjusted = false;
    projection = undefined;
    draw();
  }

  for (const action of exports) action.querySelector('button').addEventListener('click', () => {
    if (!hasTrack() || returnForm?.dataset.busy) return;
    const feedback = action.querySelector('[role="status"]');
    let url;
    try {
      url = URL.createObjectURL(new Blob([phoneGpx(segments)], { type: 'application/gpx+xml' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'velostation-my-route.gpx';
      action.append(link);
      link.click();
      link.remove();
      feedback.textContent = 'Файл маршрута подготовлен.';
    } catch { feedback.textContent = 'Не удалось подготовить маршрут. Попробуйте ещё раз.'; }
    finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 30_000); }
  });

  function draw() {
    if (!details.open) return;
    if (!terrainLoaded && isNearAstana(target)) {
      terrainLoaded = true;
      // Background roads are bundled once for the city. Phone coordinates stay in this tab.
      void drawMapContext(terrain, geoProject, 1570, 1450, 150);
    }
    const stationArea = [[target[0] - .0022, target[1]], [target[0] + .0022, target[1]]];
    if (!last) {
      details.dataset.signal = 'waiting';
      reading.textContent = noPointMessages[state] ?? 'Запустите замер, чтобы показать телефон на схеме.';
      line.setAttribute('d', '');
      if (!projection) fit(stationArea);
      stationMarker.setAttribute('transform', `translate(${coordinate(projection(target))})`);
      return;
    }
    const [lat, lon] = last.coords;
    const radiusLat = last.accuracy / 111_195;
    const nearby = [[lat - radiusLat, lon], [lat + radiusLat, lon]];
    const [x, y] = projection?.(last.coords) ?? [-1, -1];
    if (!projection || !adjusted && (x < 28 || x > width - 28 || y < 26 || y > height - 26)) {
      fit([...stationArea, ...nearby, ...segments.flat()]);
    }
    const phone = projection(last.coords);
    const radius = Math.abs(phone[1] - projection([lat + radiusLat, lon])[1]);
    const km = distanceKm(target, last.coords);
    const time = formatTime(last.at);
    const live = state === 'recording';
    details.dataset.signal = live ? 'current' : 'last';
    const estimate = last.accuracy > Math.max(25, km * 1000) ? '' : ' · до станции ' + (km < .025 ? 'менее 25 м' : 'около ' + distanceLabel(km));
    reading.textContent = `${live ? 'Точка в' : 'Последняя точка в'} ${time} · точность ±${Math.round(last.accuracy)} м${estimate}${trimmed ? ' · показана последняя часть пути' : ''}`;
    stationMarker.setAttribute('transform', `translate(${coordinate(projection(target))})`);
    for (const element of [marker, accuracy]) {
      element.setAttribute('cx', phone[0].toFixed(1));
      element.setAttribute('cy', phone[1].toFixed(1));
    }
    accuracy.setAttribute('r', radius.toFixed(1));
    line.setAttribute('d', segments.map(segment => 'M' + segment.map(point => coordinate(projection(point))).join('L')).join(' '));
  }

  details.querySelector('[data-trace-fit]').addEventListener('click', fitRoute);
  details.addEventListener('toggle', draw);
  return {
    update(point, startsSegment, moved) {
      last = point;
      if (startsSegment || !segments.length) segments.push([]);
      if (moved || !segments.at(-1).length) {
        segments.at(-1).push(point.coords);
        if (++total > pointLimit) {
          segments[0].shift();
          if (!segments[0].length) segments.shift();
          total--;
          trimmed = true;
        }
      }
    },
    paint(next) {
      state = next;
      const visible = hasTrack();
      for (const action of exports) action.hidden = !visible;
      draw();
    },
    clear() {
      last = undefined;
      segments.length = 0;
      total = 0;
      trimmed = false;
      fitRoute();
      for (const action of exports) action.querySelector('[role="status"]').textContent = '';
    },
    dispose() { viewport.destroy(); },
  };
}
