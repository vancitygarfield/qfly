import { places } from './delivery.js';
import { flightFrame, flightTarget } from './flight.js';
import { escapeHtml, icon } from './views.js';
import { api } from './api.js';

const center = [51.121, 71.442];
const colors = { pickup: '#38bdf8', dropoff: '#f43f5e', site: '#94a3b8' };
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
      <div class="map-zoom" data-map-zoom aria-label="Масштаб карты">
        <button type="button" data-map-zoom-in aria-label="Увеличить карту">+</button>
        <button type="button" data-map-zoom-out aria-label="Уменьшить карту">−</button>
      </div>
    </div>
    <div class="city-map-footer">
      <div class="map-legend">${mode === 'fleet' ? '<span class="legend-site">Площадки QFly</span><span class="legend-drone">Симуляция борта</span>'
        : `${mode === 'flight' ? '<span class="legend-drone">Симуляция борта</span>' : '<span class="legend-site">Площадки QFly</span>'}<span class="legend-pickup">А · Отправление</span><span class="legend-dropoff">Б · Выдача</span>`}</div>
      <a data-yandex-link hidden href="https://yandex.kz/maps/?ll=71.442%2C51.121&amp;z=12" target="_blank" rel="noopener">Открыть в Картах</a>
    </div>
  </div>`;
}

function role(point, route) {
  if (point.id === route?.pickup?.id) return 'pickup';
  if (point.id === route?.dropoff?.id) return 'dropoff';
  return 'site';
}

function pinTitle(point, route) {
  const value = role(point, route);
  if (value === 'pickup') return `А · ${point.name}`;
  if (value === 'dropoff') return `Б · ${point.name}`;
  return point.name;
}

function leafletMap(L, surface, sites, onPoint, ready, onFailure) {
  const map = L.map(surface, { scrollWheelZoom: true, minZoom: 9 }).setView(center, 11);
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
      for (const { point, pin } of pins) {
        pin.setStyle({ fillColor: colors[role(point, route)] });
        pin.setTooltipContent(escapeHtml(pinTitle(point, route)));
      }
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
  map.behaviors.enable('scrollZoom');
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

function mountFallbackNavigation(widget, fallback) {
  let scale = 1;
  let x = 0;
  let y = 0;
  let drag;
  const controls = widget.querySelector('[data-map-zoom]');
  const zoomIn = controls.querySelector('[data-map-zoom-in]');
  const zoomOut = controls.querySelector('[data-map-zoom-out]');

  function redraw() {
    const maxX = fallback.clientWidth * (scale - 1) / 2;
    const maxY = fallback.clientHeight * (scale - 1) / 2;
    x = Math.min(maxX, Math.max(-maxX, x));
    y = Math.min(maxY, Math.max(-maxY, y));
    fallback.style.setProperty('--map-offset', `${x}px, ${y}px`);
    fallback.style.setProperty('--map-scale', scale);
    fallback.style.touchAction = scale > 1 ? 'none' : 'pan-y';
    fallback.classList.toggle('is-zoomed', scale > 1);
    zoomIn.disabled = scale >= 3;
    zoomOut.disabled = scale <= 1;
  }

  function zoom(factor, dx = 0, dy = 0) {
    const next = Math.max(1, Math.min(3, scale * factor));
    x = dx - (dx - x) * next / scale;
    y = dy - (dy - y) * next / scale;
    scale = next;
    redraw();
  }
  fallback.addEventListener('wheel', (event) => {
    const bounds = fallback.getBoundingClientRect();
    event.preventDefault();
    zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, event.clientX - bounds.left - bounds.width / 2, event.clientY - bounds.top - bounds.height / 2);
  }, { passive: false });
  zoomIn.addEventListener('click', () => zoom(1.25));
  zoomOut.addEventListener('click', () => zoom(1 / 1.25));
  fallback.addEventListener('pointerdown', (event) => {
    if (scale <= 1 || event.button !== 0 || event.target.closest('button')) return;
    drag = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y };
    fallback.setPointerCapture(event.pointerId);
  });
  fallback.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    x = event.clientX - drag.x;
    y = event.clientY - drag.y;
    redraw();
  });
  fallback.addEventListener('lostpointercapture', () => { drag = undefined; });
  redraw();
}

function mountMap(widget) {
  const mode = widget.dataset.cityMap;
  const { route: initialRoute, flights: initialFlights } = JSON.parse(widget.dataset.mapData);
  let route = initialRoute;
  let flights = initialFlights;
  let clockOffset = 0;
  let engine;
  let disposed = false;
  let animation;
  let poll;
  let fetching = false;
  const surface = widget.querySelector('[data-map-surface]');
  const fallback = widget.querySelector('[data-map-fallback]');
  const markers = new Map(Array.from(fallback.querySelectorAll('[data-flight-marker]'), (pin) => [pin.dataset.flightMarker, pin]));
  mountFallbackNavigation(widget, fallback);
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
    widget.querySelector('[data-map-zoom]').hidden = true;
    widget.querySelector('[data-yandex-link]').hidden = name !== 'yandex';
  };
  function draw() {
    let moving = false;
    for (const { order, drone } of flights) {
      const frame = flightFrame(order, drone, Date.now() + clockOffset);
      engine?.drone?.(frame, flightTarget(order));
      if (frame.progress !== null && frame.progress < 1) moving = true;
      let marker = markers.get(drone.id);
      if (!marker && mode === 'fleet') {
        marker = document.createElement('span');
        marker.className = 'map-point aircraft';
        marker.dataset.flightMarker = drone.id;
        marker.innerHTML = icon('navigation');
        fallback.querySelector('.route-map').append(marker);
        markers.set(drone.id, marker);
      }
      if (marker) {
        const { x, y } = mapPosition(frame);
        marker.style.left = `${x}%`;
        marker.style.top = `${y}%`;
        marker.title = `${frame.callsign} · ${frame.battery}%`;
      }
    }
    return moving;
  }

  function animate() {
    if (!draw() || animation) return;
    animation = setInterval(() => {
      if (draw()) return;
      clearInterval(animation);
      animation = undefined;
    }, 250);
  }
  animate();

  async function refreshFleet() {
    if (fetching || document.hidden) return;
    fetching = true;
    const sent = Date.now();
    try {
      const snapshot = await api.publicFleet();
      if (disposed) return;
      flights = snapshot.flights;
      clockOffset = snapshot.time - (sent + Date.now()) / 2;
      animate();
    } catch {
      // Keep the last fleet snapshot until the next refresh.
    } finally {
      fetching = false;
    }
  }
  if (mode === 'fleet') {
    void refreshFleet();
    poll = setInterval(refreshFleet, 1_400);
  }

  async function load() {
    if (mode === 'checkout' && key) {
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
    if (mode === 'flight' || mode === 'fleet') draw();
  }
  void load().catch(() => {
    engine?.destroy();
    engine = undefined;
  });
  return () => {
    disposed = true;
    clearInterval(animation);
    clearInterval(poll);
    widget.removeEventListener('qfly:route', updateRoute);
    engine?.destroy();
  };
}

export function mountCityMaps(root) {
  const cleanups = Array.from(root.querySelectorAll('[data-city-map]'), mountMap);
  return () => cleanups.forEach((cleanup) => cleanup());
}
