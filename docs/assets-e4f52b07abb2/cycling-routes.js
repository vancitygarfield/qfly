import { catalogDemo, routeCatalog, stationById } from './rentals.js';
import { escapeHtml, icon, intro } from './views.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { animateUpdate } from './motion.js';
import { distanceKm, radians } from './geo.js';

const distanceFormat = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 1 });

function routesFromCatalog() {
  return routeCatalog.flatMap((ride) => {
    const station = stationById(ride.station_id);
    const waypoints = ride.points.filter((point) => Array.isArray(point) && point.length === 2 &&
      point.every(Number.isFinite) && Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180);
    if (!station?.active || waypoints.length < 2) return [];
    const start = [station.lat, station.lon];
    const points = [start, ...waypoints, start];
    const length = points.slice(1).reduce((sum, point, index) => sum + distanceKm(points[index], point), 0);
    if (!length) return [];
    return [{ ...ride, station, stationId: station.id, points, distance: distanceFormat.format(length),
      minutes: Math.ceil(length / 14 * 12) * 5 }];
  });
}
const routeById = (routes, id) => routes.find((route) => route.id === id) ?? routes[0];

function metrics(route) {
  return `<span>${icon('route')} ≈ ${route.distance} км</span><span>${icon('clock')} ≈ ${route.minutes} мин</span>`;
}

function scheme(route) {
  const width = 560;
  const height = 354;
  const latitude = route.points.map(([lat]) => lat);
  const longitude = route.points.map(([, lon]) => lon);
  const south = Math.min(...latitude);
  const north = Math.max(...latitude);
  const west = Math.min(...longitude);
  const east = Math.max(...longitude);
  const cosine = Math.cos(radians((north + south) / 2));
  const scale = Math.min((width - 128) / ((east - west) * cosine), (height - 104) / (north - south));
  const projected = route.points.map(([lat, lon]) => [
    width / 2 + (lon - (west + east) / 2) * cosine * scale,
    height / 2 - (lat - (south + north) / 2) * scale,
  ]);
  const [x, y] = projected[0];
  const line = projected.map((point) => point.map((value) => value.toFixed(1)).join(',')).join(' ');
  return `<svg class="route-scheme" viewBox="0 0 ${width} ${height}" aria-hidden="true">
    <polyline class="route-trace" points="${line}" pathLength="1" vector-effect="non-scaling-stroke"/>
    <circle class="route-origin" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12"/>
    <circle class="route-origin-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>
  </svg>`;
}

export function routesView(params) {
  const routes = routesFromCatalog();
  const route = routeById(routes, params.get('route'));
  if (!route) return `<section class="container page">${intro('Веломаршруты по Астане', 'Маршруты пока недоступны.')}</section>`;
  return `<section class="container page station-page routes-page" data-routes-view data-route-id="${route.id}">
    <header class="station-heading">
      <h1>Веломаршруты по Астане</h1>
      <p class="lead">Выберите кольцо для поездки. Заберите велосипед на станции старта и верните его туда же.</p>
      <div class="station-heading-symbol" aria-hidden="true">${icon('route')}</div>
    </header>
    <div class="station-layout">
      <div class="card map-panel">
        ${mapStage({ label:'Карта веломаршрута', schemeLabel:'Схема маршрута', scheme: scheme(route) })}
        <div class="map-selection route-selection">
          <div class="map-selection-place">
            <span class="feature-icon">${icon('pin')}</span>
            <div>
              <h2 data-active-route>${escapeHtml(route.name)}</h2>
              <p class="muted" data-route-station>Старт и финиш · ${escapeHtml(route.station.name)}</p>
            </div>
          </div>
          <a class="button button-primary" data-route-book href="/booking/new?station=${route.stationId}">Забронировать на старте</a>
        </div>
      </div>
      <aside class="card station-sidebar" aria-labelledby="route-list-title">
        <h2 id="route-list-title">Маршруты</h2>
        <div class="station-list route-list">
          ${routes.map((ride) => `
            <button type="button" class="station-card route-card" data-route="${ride.id}" aria-pressed="${ride.id === route.id}">
              <span class="station-card-icon">${icon('route')}</span>
              <span class="station-card-place">
                <strong>${escapeHtml(ride.name)}</strong>
                <span>${escapeHtml(ride.description)}</span>
                <span class="route-metrics">${metrics(ride)}</span>
              </span>
            </button>`).join('')}
        </div>
        <p class="route-note">${catalogDemo ? "Демонстрационные схемы с примерным расстоянием и временем." : "Расстояние и время указаны приблизительно."}</p>
      </aside>
    </div>
  </section>`;
}

export function mountRoutesMap(root, href) {
  const widget = root.querySelector('[data-routes-view]');
  if (!widget) return () => {};
  const current = widget.querySelector('[data-active-route]');
  const selectedStation = widget.querySelector('[data-route-station]');
  const booking = widget.querySelector('[data-route-book]');
  const mapScheme = widget.querySelector('.map-scheme');
  const selection = widget.querySelector('.map-selection-place');
  const buttons = widget.querySelectorAll('[data-route]');
  const routes = routesFromCatalog();
  let route = routeById(routes, widget.dataset.routeId);
  let drawMap;

  const viewport = mountMapViewport(widget, (L, map) => {
    const routeLayer = L.layerGroup().addTo(map);
    drawMap = () => {
      routeLayer.clearLayers();
      map.fitBounds(route.points, { padding: [40,40], maxZoom: 16, animate: false });
      const line = L.polyline(route.points, {
        color: '#287053', weight: 5, className: 'route-trace', interactive: false,
      }).addTo(routeLayer);
      line.getElement()?.setAttribute('pathLength', '1');
      L.marker(route.points[0], {
        title:'Старт и финиш · ' + route.station.name,
        icon: L.divIcon({ className:'station-pin route-start-pin', html: icon('bike'), iconSize:[36,36] }),
        keyboard: false, interactive: false,
      }).addTo(routeLayer);
    };
    drawMap();
  }, () => { drawMap = undefined; });

  widget.addEventListener('click', (event) => {
    const button = event.target.closest('[data-route]');
    if (!button || button.dataset.route === route.id) return;
    route = routeById(routes, button.dataset.route);
    for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice.dataset.route === route.id));
    current.textContent = route.name;
    selectedStation.textContent = 'Старт и финиш · ' + route.station.name;
    booking.setAttribute('href', href('/booking/new?station=' + route.stationId));
    mapScheme.innerHTML = scheme(route);
    drawMap?.();
    animateUpdate(selection);
    window.history.replaceState(null, '', href('/routes?route=' + route.id));
  });
  return () => viewport.destroy();
}
