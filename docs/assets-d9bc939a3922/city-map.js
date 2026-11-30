import { places } from './delivery.js';
import { flightFrame, flightTarget, mapFlightOrder } from './flight.js';
import { escapeHtml, icon } from './views.js';
import { api } from './api.js';
import { demoStorageKey } from './demo.js';
import { schemeNavigation } from './scheme-navigation.js';
import { leafletMap, loadLeaflet, loadYandex, yandexMap } from './street-maps.js';

const siteStyles = [
  { kind: 'site', label: '' },
  { kind: 'pickup', label: 'А' },
  { kind: 'dropoff', label: 'Б' },
  { kind: 'shared', label: 'А/Б' },
];

function mapPosition({ lat, lon }) {
  return { x: 7 + (lon - 71.395) / .13 * 86, y: 9 + (51.201 - lat) / .18 * 82 };
}

export function cityMap(mode, { route, flights = [], clockOffset = 0 } = {}) {
  const data = {
    route: mapFlightOrder(route),
    flights: flights.map(({ order, drone }) => ({ order: mapFlightOrder(order), drone })),
    clockOffset,
  };
  return `<div class="map-widget" data-city-map="${mode}" data-map-data="${escapeHtml(JSON.stringify(data))}">
    <div class="city-map-stage">
      <div data-map-fallback>
        <div class="route-map" role="group" aria-label="Схема Астаны">
          <span class="map-river"></span>
          <svg class="map-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg>
          <div data-scheme-sites></div>
          <div data-scheme-drones></div>
        </div>
      </div>
      <div class="city-map-surface" data-map-surface role="region" aria-label="Карта Астаны" aria-hidden="true" inert></div>
      <div class="map-zoom" role="group" aria-label="Масштаб карты">
        <button type="button" data-map-zoom-in aria-label="Увеличить карту">+</button>
        <button type="button" data-map-zoom-out aria-label="Уменьшить карту">−</button>
      </div>
    </div>
    <div class="city-map-footer">
      <div class="map-legend">
        ${mode === 'flight' ? '' : '<span class="legend-site">Площадки QFly</span>'}
        <span class="legend-pickup">А · Отправление</span><span class="legend-dropoff">Б · Выдача</span>
        ${mode === 'checkout' ? '' : '<span class="legend-drone">Борт</span>'}
      </div>
      ${mode === 'flight' ? '<span data-map-progress hidden></span>' : ''}
      ${mode === 'checkout' ? '<a data-yandex-link hidden href="https://yandex.kz/maps/?ll=71.442%2C51.121&amp;z=12" target="_blank" rel="noopener">Открыть в Картах</a>' : ''}
    </div>
  </div>`;
}

function mapGeometry(sites, routes) {
  const roles = new Map();
  const lines = [];
  for (const { pickup, dropoff } of routes) {
    if (pickup) roles.set(pickup.id, (roles.get(pickup.id) ?? 0) | 1);
    if (dropoff) roles.set(dropoff.id, (roles.get(dropoff.id) ?? 0) | 2);
    if (pickup && dropoff && pickup.id !== dropoff.id) lines.push([pickup, dropoff]);
  }
  return {
    lines,
    pins: sites.map((point) => {
      const style = siteStyles[roles.get(point.id) ?? 0];
      return { point, ...style, title: style.label ? `${style.label} · ${point.name}` : point.name };
    }),
  };
}

function schemeMap(surface, onPoint) {
  const paths = surface.querySelector('.map-lines');
  const sites = surface.querySelector('[data-scheme-sites]');
  const drones = surface.querySelector('[data-scheme-drones]');
  const markers = new Map();
  if (onPoint) surface.addEventListener('click', (event) => {
    const button = event.target.closest('[data-point]');
    if (button) onPoint(button.dataset.point);
  });
  return {
    routes({ pins, lines }) {
      const focusedPoint = document.activeElement?.closest('[data-scheme-sites]') === sites
        ? document.activeElement.dataset.point : null;
      sites.innerHTML = pins.map(({ point, kind, label, title }) => {
        const { x, y } = mapPosition(point);
        const attributes = `class="map-point ${kind}" style="left:${x}%;top:${y}%" title="${escapeHtml(title)}"`;
        return onPoint
          ? `<button type="button" ${attributes} data-point="${point.id}" aria-label="${escapeHtml(title)}">${label}</button>`
          : `<span ${attributes}>${label}</span>`;
      }).join('');
      if (focusedPoint) sites.querySelector(`[data-point="${CSS.escape(focusedPoint)}"]`)?.focus({ preventScroll: true });
      paths.innerHTML = lines.map(([from, to]) => {
        const a = mapPosition(from);
        const b = mapPosition(to);
        return `<line class="map-route" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" vector-effect="non-scaling-stroke"/>`;
      }).join('');
    },
    drone(frame) {
      if (!markers.has(frame.id)) {
        const marker = document.createElement('span');
        marker.className = 'map-point aircraft';
        marker.dataset.flightMarker = frame.id;
        marker.innerHTML = `${icon('navigation')}<span class="drone-caption"></span>`;
        drones.append(marker);
        markers.set(frame.id, marker);
      }
      const marker = markers.get(frame.id);
      const { x, y } = mapPosition(frame);
      marker.style.left = `${x}%`;
      marker.style.top = `${y}%`;
      marker.classList.toggle('on-flight', frame.progress !== null);
      const label = `${frame.callsign} · ${frame.battery}%`;
      if (marker.title !== label) {
        marker.title = label;
        marker.querySelector('.drone-caption').textContent = label;
      }
    },
  };
}

function mountMap(widget, root) {
  const mode = widget.dataset.cityMap;
  const overview = mode === 'fleet' || mode === 'dispatch';
  const { route: initialRoute, flights: initialFlights, clockOffset: initialOffset } = JSON.parse(widget.dataset.mapData);
  let route = initialRoute;
  let flights = initialFlights;
  let clockOffset = initialOffset;
  let geometry;
  let routesKey;
  let engine;
  let disposed = false;
  let animation;
  let poll;
  let fetching = false;
  const surface = widget.querySelector('[data-map-surface]');
  const fallback = widget.querySelector('[data-map-fallback]');
  const progress = widget.querySelector('[data-map-progress]');
  const yandexLink = widget.querySelector('[data-yandex-link]');
  const batteryReadouts = new Map(Array.from(root.querySelectorAll('[data-flight-battery]'),
    (element) => [element.dataset.flightBattery, element]));
  const position = root.querySelector('[data-flight-position]');
  const onPoint = mode === 'checkout'
    ? (id) => widget.dispatchEvent(new CustomEvent('qfly:point', { detail: id }))
    : null;
  const scheme = schemeMap(fallback, onPoint);
  const zoomScheme = schemeNavigation(fallback);
  widget.querySelector('[data-map-zoom-in]').addEventListener('click', () => zoom(1));
  widget.querySelector('[data-map-zoom-out]').addEventListener('click', () => zoom(-1));

  function zoom(direction) {
    if (widget.dataset.mapEngine) engine.zoom(direction);
    else zoomScheme(direction);
  }

  function showEngine(name) {
    if (disposed) return;
    if (name) widget.dataset.mapEngine = name;
    else delete widget.dataset.mapEngine;
    surface.inert = !name;
    if (name) surface.removeAttribute('aria-hidden');
    else surface.setAttribute('aria-hidden', 'true');
    fallback.hidden = Boolean(name);
    if (yandexLink) yandexLink.hidden = name !== 'yandex';
  }

  function drawRoutes() {
    const routes = overview ? flights.map(({ order }) => order).filter(Boolean) : [route].filter(Boolean);
    const key = JSON.stringify(routes.map(({ pickup, dropoff }) => [pickup?.id, dropoff?.id]));
    if (key === routesKey) return false;
    routesKey = key;
    const sites = mode === 'flight' ? places.filter(({ id }) => id === route?.pickup?.id || id === route?.dropoff?.id) : places;
    geometry = mapGeometry(sites, routes);
    scheme.routes(geometry);
    engine?.routes(geometry);
    return true;
  }

  function fitPoints() {
    const selected = [route?.pickup, route?.dropoff].filter(Boolean);
    if (mode === 'checkout') return selected.length === 2 ? selected : [];
    if (overview) {
      const fleetPoints = flights.flatMap(({ order, drone }) => [drone, order?.pickup, order?.dropoff].filter(Boolean));
      return fleetPoints.length ? fleetPoints : places;
    }
    return [...selected, ...flights.flatMap(({ order, drone }) => [drone, flightTarget(order)].filter(Boolean))];
  }

  function updateRoute(event) {
    route = event.detail;
    if (drawRoutes() && route.pickup && route.dropoff) engine?.fit(fitPoints());
  }
  widget.addEventListener('qfly:route', updateRoute);

  function animate() {
    cancelAnimationFrame(animation);
    const time = Date.now() + clockOffset;
    let moving = false;
    for (const { order, drone } of flights) {
      const frame = flightFrame(order, drone, time);
      scheme.drone(frame);
      engine?.drone?.(frame, flightTarget(order));
      const readout = batteryReadouts.get(frame.id);
      if (readout && readout.textContent !== `${frame.battery}%`) readout.textContent = `${frame.battery}%`;
      if (position) {
        const value = `${frame.lat.toFixed(4)}° с. ш. · ${frame.lon.toFixed(4)}° в. д.`;
        if (position.textContent !== value) position.textContent = value;
      }
      if (progress) {
        progress.hidden = frame.progress === null;
        const value = frame.progress === null ? '' : `Этап полёта · ${Math.floor(frame.progress * 100)}%`;
        if (progress.textContent !== value) progress.textContent = value;
      }
      if (frame.progress !== null && frame.progress < 1) moving = true;
    }
    if (moving && !document.hidden) animation = requestAnimationFrame(animate);
  }
  drawRoutes();
  animate();

  async function refreshFleet() {
    if (fetching || disposed) return;
    fetching = true;
    try {
      const snapshot = await api.publicFleet();
      if (disposed) return;
      const firstSnapshot = !flights.length;
      flights = snapshot.flights;
      clockOffset = snapshot.clockOffset ?? 0;
      if (drawRoutes() || firstSnapshot) engine?.fit(fitPoints());
      animate();
    } catch {
      // Keep the last flight data while the server is unavailable.
    } finally {
      fetching = false;
    }
  }

  function onVisible() {
    if (document.hidden) return;
    animate();
    if (overview) void refreshFleet();
  }

  function onStorage(event) {
    if (event.key === demoStorageKey) void refreshFleet();
  }

  document.addEventListener('visibilitychange', onVisible);
  if (overview) {
    void refreshFleet();
    if (api.isDemo) window.addEventListener('storage', onStorage);
    else poll = setInterval(() => { if (!document.hidden) void refreshFleet(); }, 1_400);
  }

  function useScheme() {
    engine?.destroy();
    engine = undefined;
    showEngine();
  }

  async function load() {
    const key = document.querySelector('meta[name="qfly-yandex-key"]')?.content.trim();
    if (mode === 'checkout' && key) {
      try {
        const ymaps = await loadYandex(key);
        if (disposed) return;
        engine = yandexMap(ymaps, surface, onPoint);
        engine.routes(geometry);
        engine.fit(fitPoints());
        showEngine('yandex');
        return;
      } catch {
        useScheme();
      }
    }
    const L = await loadLeaflet();
    if (disposed || !L) return;
    engine = leafletMap(L, surface, {
      onPoint, geometry, points: fitPoints(), ready: () => showEngine('leaflet'), onFailure: useScheme,
    });
    animate();
  }
  void load().catch(useScheme);
  return () => {
    disposed = true;
    cancelAnimationFrame(animation);
    clearInterval(poll);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('storage', onStorage);
    engine?.destroy();
    engine = undefined;
  };
}

export function mountCityMaps(root) {
  const cleanups = Array.from(root.querySelectorAll('[data-city-map]'), (widget) => mountMap(widget, root));
  return () => cleanups.forEach((cleanup) => cleanup());
}
