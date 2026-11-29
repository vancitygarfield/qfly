import { places } from './delivery.js';
import { flightFrame, flightTarget } from './flight.js';
import { escapeHtml, icon } from './views.js';

const center = [51.121, 71.442];
const colors = { pickup: '#22c55e', dropoff: '#f97316', site: '#38bdf8' };
const leaflet = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
let leafletLoad;
let yandexLoad;

const coordinates = ({ lat, lon }) => [lat, lon];

export function mapPosition(point) {
  return { x: 7 + (point.lon - 71.395) / .13 * 86, y: 9 + (51.201 - point.lat) / .18 * 82 };
}

function loadResource(tag, attributes) {
  return new Promise((resolve, reject) => {
    const element = document.createElement(tag);
    const timer = setTimeout(() => {
      element.remove();
      reject(new Error('Истекло время загрузки карты.'));
    }, 7_000);
    const finish = (callback) => {
      clearTimeout(timer);
      callback();
    };
    element.addEventListener('load', () => finish(resolve), { once: true });
    element.addEventListener('error', () => finish(() => {
      element.remove();
      reject(new Error('Не удалось загрузить карту.'));
    }), { once: true });
    Object.assign(element, attributes);
    document.head.append(element);
  });
}

function loadLeaflet() {
  leafletLoad ??= Promise.all([
    loadResource('link', {
      rel: 'stylesheet', href: leaflet + 'leaflet.css', crossOrigin: 'anonymous',
      integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
    }),
    loadResource('script', {
      src: leaflet + 'leaflet.js', crossOrigin: 'anonymous',
      integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
    }),
  ]).then(() => window.L);
  return leafletLoad;
}

function loadYandex(key) {
  yandexLoad ??= loadResource('script', {
    src: `https://api-maps.yandex.ru/2.1/?${new URLSearchParams({ apikey: key, lang: 'ru_RU' })}`,
  }).then(() => new Promise((resolve, reject) => {
    if (!window.ymaps?.ready) {
      reject(new Error('API Яндекс Карт недоступен.'));
      return;
    }
    const timer = setTimeout(() => reject(new Error('Истекло время инициализации Яндекс Карт.')), 7_000);
    window.ymaps.ready(() => {
      clearTimeout(timer);
      if (window.ymaps.Map) resolve(window.ymaps);
      else reject(new Error('Не удалось инициализировать Яндекс Карты.'));
    });
  }));
  return yandexLoad;
}

function flightData(order) {
  if (!order) return null;
  const { pickup, dropoff, status, updatedAt } = order;
  return { pickup, dropoff, status, updatedAt };
}

export function cityMap(mode, fallback, { route, flights = [] } = {}) {
  const data = {
    route: flightData(route),
    flights: flights.map(({ order, drone }) => ({
      order: flightData(order),
      drone: Object.fromEntries(['id', 'callsign', 'lat', 'lon', 'battery', 'speed', 'drain', 'status']
        .map((key) => [key, drone[key]])),
    })),
  };
  return `<div class="map-widget" data-city-map="${mode}" data-map-data="${escapeHtml(JSON.stringify(data))}">
    <div class="city-map-stage">
      <div data-map-fallback>${fallback}</div>
      <div class="city-map-surface" data-map-surface aria-hidden="true" inert></div>
    </div>
    <div class="city-map-footer">
      <div class="map-legend">${mode === 'flight'
        ? '<span class="legend-drone">Симуляция борта</span><span class="legend-pickup">Отправление</span><span class="legend-dropoff">Выдача</span>'
        : '<span class="legend-site">Площадки QFly</span><span class="legend-pickup">Отправление</span><span class="legend-dropoff">Выдача</span>'}</div>
      <a data-yandex-link hidden href="https://yandex.kz/maps/?ll=71.442%2C51.121&amp;z=12" target="_blank" rel="noopener">Открыть в Картах</a>
    </div>
  </div>`;
}

function role(point, route) {
  if (point.id === route?.pickup?.id) return 'pickup';
  if (point.id === route?.dropoff?.id) return 'dropoff';
  return 'site';
}

function leafletMap(L, surface, sites, onPoint, ready, onFailure) {
  const map = L.map(surface, { scrollWheelZoom: false, minZoom: 9 }).setView(center, 11);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  const timer = setTimeout(onFailure, 7_000);
  tiles.once('tileload', () => { clearTimeout(timer); ready('leaflet'); });
  tiles.addTo(map);
  const path = L.polyline([], { color: '#38bdf8', weight: 3, dashArray: '8 6' }).addTo(map);
  const pins = sites.map((point) => {
    const pin = L.circleMarker(coordinates(point), {
      radius: 7, weight: 2, fillOpacity: .95, color: '#0f172a', fillColor: colors.site,
    }).addTo(map).bindTooltip(escapeHtml(point.name), { direction: 'top' });
    if (onPoint) pin.on('click', () => onPoint(point.id));
    return { point, pin };
  });
  const drones = new Map();
  const legs = new Map();
  return {
    route(route) {
      for (const { point, pin } of pins) pin.setStyle({ fillColor: colors[role(point, route)] });
      path.setLatLngs(route?.pickup && route?.dropoff ? [coordinates(route.pickup), coordinates(route.dropoff)] : []);
    },
    fit(points) {
      if (points.length) map.fitBounds(points.map(coordinates), { padding: [35, 35], maxZoom: 14 });
    },
    drone(frame, target) {
      if (!drones.has(frame.id)) {
        const marker = L.marker(coordinates(frame), {
          icon: L.divIcon({ className: 'city-drone-icon', html: icon('navigation'), iconSize: [26, 26], iconAnchor: [13, 13] }),
          title: frame.callsign,
        }).addTo(map).bindTooltip('', { direction: 'top', offset: [0, -9] });
        drones.set(frame.id, marker);
      }
      const marker = drones.get(frame.id);
      marker.setLatLng(coordinates(frame));
      marker.setTooltipContent(`${escapeHtml(frame.callsign)} · ${frame.battery}%`);
      if (target) {
        if (!legs.has(frame.id)) legs.set(frame.id, L.polyline([], { color: '#f97316', weight: 2, dashArray: '4 7' }).addTo(map));
        legs.get(frame.id).setLatLngs([coordinates(frame), coordinates(target)]);
      }
    },
    destroy() { clearTimeout(timer); map.remove(); },
  };
}

function yandexMap(ymaps, surface, onPoint) {
  const map = new ymaps.Map(surface, { center, zoom: 11, controls: ['zoomControl'] });
  map.behaviors.disable('scrollZoom');
  const pins = places.map((point) => {
    const pin = new ymaps.Placemark(coordinates(point), { hintContent: point.name }, {
      preset: 'islands#circleIcon', iconColor: colors.site,
    });
    if (onPoint) pin.events.add('click', () => onPoint(point.id));
    map.geoObjects.add(pin);
    return { point, pin };
  });
  let line;
  return {
    route(route) {
      for (const { point, pin } of pins) pin.options.set('iconColor', colors[role(point, route)]);
      const points = route?.pickup && route?.dropoff ? [coordinates(route.pickup), coordinates(route.dropoff)] : [];
      if (line) map.geoObjects.remove(line);
      line = points.length ? new ymaps.Polyline(points, {}, { strokeColor: colors.site, strokeWidth: 4 }) : null;
      if (line) map.geoObjects.add(line);
    },
    destroy() { map.destroy(); },
  };
}

function mountMap(widget) {
  const mode = widget.dataset.cityMap;
  const { route: initialRoute, flights } = JSON.parse(widget.dataset.mapData);
  let route = initialRoute;
  let engine;
  let disposed = false;
  let interval;
  const surface = widget.querySelector('[data-map-surface]');
  const fallback = widget.querySelector('[data-map-fallback]');
  const markers = new Map(Array.from(fallback.querySelectorAll('[data-flight-marker]'), (pin) => [pin.dataset.flightMarker, pin]));
  const key = document.querySelector('meta[name="qfly-yandex-key"]')?.content.trim();
  const onPoint = mode === 'checkout'
    ? (id) => widget.dispatchEvent(new CustomEvent('qfly:point', { detail: id }))
    : null;
  const updateRoute = (event) => {
    route = event.detail;
    engine?.route(route);
  };
  widget.addEventListener('qfly:route', updateRoute);
  const reveal = (name) => {
    if (disposed) return;
    widget.dataset.mapEngine = name;
    surface.removeAttribute('aria-hidden');
    surface.inert = false;
    fallback.hidden = true;
    widget.querySelector('[data-yandex-link]').hidden = name !== 'yandex';
  };
  function draw() {
    let moving = false;
    for (const { order, drone } of flights) {
      const frame = flightFrame(order, drone);
      engine?.drone?.(frame, flightTarget(order));
      if (frame.progress !== null && frame.progress < 1) moving = true;
      const marker = markers.get(drone.id);
      if (marker) {
        const { x, y } = mapPosition(frame);
        marker.style.left = `${x}%`;
        marker.style.top = `${y}%`;
        marker.title = `${frame.callsign} · ${frame.battery}%`;
      }
    }
    return moving;
  }
  if (draw()) interval = setInterval(() => { if (!draw()) clearInterval(interval); }, 250);

  async function load() {
    if (mode !== 'flight' && key) {
      try {
        const ymaps = await loadYandex(key);
        if (disposed) return;
        engine = yandexMap(ymaps, surface, onPoint);
        engine.route(route);
        reveal('yandex');
        return;
      } catch {
        engine?.destroy();
        engine = undefined;
        surface.replaceChildren();
      }
    }
    const L = await loadLeaflet();
    if (disposed || !L) return;
    const sites = mode === 'flight' ? [route?.pickup, route?.dropoff].filter(Boolean) : places;
    engine = leafletMap(L, surface, sites, onPoint, reveal, () => {
      engine?.destroy();
      engine = undefined;
    });
    engine.route(route);
    engine.fit([...sites, ...flights.flatMap(({ drone, order }) => [drone, flightTarget(order)].filter(Boolean))]);
    if (mode === 'flight') draw();
  }
  void load().catch(() => {
    engine?.destroy();
    engine = undefined;
  });
  return () => {
    disposed = true;
    clearInterval(interval);
    widget.removeEventListener('qfly:route', updateRoute);
    engine?.destroy();
  };
}

export function mountCityMaps(root) {
  const cleanups = Array.from(root.querySelectorAll('[data-city-map]'), mountMap);
  return () => cleanups.forEach((cleanup) => cleanup());
}
