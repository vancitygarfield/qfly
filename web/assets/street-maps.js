import { icon } from './views.js';

const center = [51.126, 71.434];
const leaflet = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
const colors = { site: '#94a3b8', pickup: '#38bdf8', dropoff: '#f43f5e', shared: '#a78bfa' };
const coordinates = ({ lat, lon }) => [lat, lon];
let leafletLoad;
let yandexLoad;

function loadResource(tag, attributes) {
  return new Promise((resolve, reject) => {
    const element = document.createElement(tag);
    const timer = setTimeout(() => fail('Истекло время загрузки карты.'), 7_000);
    function fail(message) {
      clearTimeout(timer);
      element.remove();
      reject(new Error(message));
    }
    element.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
    element.addEventListener('error', () => fail('Не удалось загрузить карту.'), { once: true });
    Object.assign(element, attributes);
    document.head.append(element);
  });
}

export function loadLeaflet() {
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

export function loadYandex(key) {
  yandexLoad ??= loadResource('script', {
    src: `https://api-maps.yandex.ru/2.1/?${new URLSearchParams({ apikey: key, lang: 'ru_RU' })}`,
  }).then(() => new Promise((resolve, reject) => {
    const fail = () => {
      clearTimeout(timer);
      reject(new Error('API Яндекс Карт недоступен.'));
    };
    const timer = setTimeout(fail, 7_000);
    if (!window.ymaps?.ready) return fail();
    window.ymaps.ready(() => {
      clearTimeout(timer);
      if (window.ymaps.Map) resolve(window.ymaps);
      else fail();
    }, fail);
  }));
  return yandexLoad;
}

export function leafletMap(L, surface, { onPoint, geometry, points, ready, onFailure }) {
  const map = L.map(surface, { scrollWheelZoom: true, zoomControl: false, zoomAnimation: false, minZoom: 9, maxZoom: 19 });
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });
  const pins = new Map();
  const drones = new Map();
  let path;
  let tileTimer;
  let tileLoaded = false;

  function fit(sites) {
    if (sites.length) map.fitBounds(sites.map(coordinates), { padding: [36, 40], maxZoom: 14, animate: false });
    else map.setView(center, 12, { animate: false });
  }

  function routes({ pins: sites, lines }) {
    path ??= L.polyline([], { className: 'qfly-map-route', color: colors.pickup, weight: 3, dashArray: '8 6', interactive: false }).addTo(map);
    path.setLatLngs(lines.map((line) => line.map(coordinates)));
    for (const { point, kind, label, title } of sites) {
      if (!pins.has(point.id)) {
        const marker = L.marker(coordinates(point), { keyboard: Boolean(onPoint) });
        if (onPoint) marker.on('click', () => onPoint(point.id));
        pins.set(point.id, { marker, kind: null });
      }
      const pin = pins.get(point.id);
      if (pin.kind === kind) continue;
      pin.kind = kind;
      const size = label ? 24 : 14;
      pin.marker.setIcon(L.divIcon({
        className: `city-site-icon ${kind}`, html: label, iconSize: [size, size],
        iconAnchor: label ? [-12, 12] : [7, 7],
      }));
      pin.marker.options.title = title;
      if (!map.hasLayer(pin.marker)) pin.marker.addTo(map);
      const element = pin.marker.getElement();
      element.title = title;
      element.setAttribute('aria-label', title);
    }
  }

  tiles.on('loading', () => {
    clearTimeout(tileTimer);
    tileLoaded = false;
    tileTimer = setTimeout(onFailure, 7_000);
  });
  tiles.on('tileload', () => {
    if (!tileLoaded) {
      tileLoaded = true;
      clearTimeout(tileTimer);
      ready();
    }
  });
  tiles.on('load', () => {
    if (tileLoaded) return;
    clearTimeout(tileTimer);
    tileTimer = setTimeout(onFailure, 0);
  });

  try {
    fit(points);
    routes(geometry);
    tiles.addTo(map);
  } catch (error) {
    clearTimeout(tileTimer);
    map.remove();
    throw error;
  }

  return {
    routes,
    fit,
    zoom(direction) { map.setZoom(map.getZoom() + direction); },
    drone(frame, target) {
      if (!drones.has(frame.id)) {
        const marker = L.marker(coordinates(frame), {
          icon: L.divIcon({
            className: 'city-drone-icon', html: `${icon('navigation')}<span class="drone-caption"></span>`,
            iconSize: [26, 26],
          }),
          keyboard: false,
        }).addTo(map);
        marker.getElement().dataset.flightMarker = frame.id;
        drones.set(frame.id, { marker, leg: null });
      }
      const drone = drones.get(frame.id);
      drone.marker.setLatLng(coordinates(frame));
      const zIndexOffset = frame.progress === null ? 100 : 500;
      if (drone.marker.options.zIndexOffset !== zIndexOffset) drone.marker.setZIndexOffset(zIndexOffset);
      const element = drone.marker.getElement();
      const label = `${frame.callsign} · ${frame.battery}%`;
      if (element.title !== label) {
        element.title = label;
        element.querySelector('.drone-caption').textContent = label;
      }
      if (target && frame.progress < 1) {
        drone.leg ??= L.polyline([], { color: '#f97316', weight: 2, dashArray: '4 7', interactive: false }).addTo(map);
        drone.leg.setLatLngs([coordinates(frame), coordinates(target)]);
      } else if (drone.leg) {
        drone.leg.remove();
        drone.leg = null;
      }
    },
    destroy() {
      clearTimeout(tileTimer);
      map.remove();
    },
  };
}

export function yandexMap(ymaps, surface, onPoint) {
  const map = new ymaps.Map(surface, { center, zoom: 12, controls: [] }, { minZoom: 9, maxZoom: 19 });
  map.behaviors.enable('scrollZoom');
  const pins = new Map();
  let line;
  let disposed = false;
  return {
    routes({ pins: sites, lines }) {
      for (const { point, kind, label, title } of sites) {
        if (!pins.has(point.id)) {
          const pin = new ymaps.Placemark(coordinates(point));
          pin.events.add('click', () => onPoint(point.id));
          map.geoObjects.add(pin);
          pins.set(point.id, pin);
        }
        const pin = pins.get(point.id);
        pin.options.set({ preset: label ? 'islands#circleIcon' : 'islands#circleDotIcon', iconColor: colors[kind] });
        pin.properties.set({ hintContent: title, iconContent: label });
      }
      if (line) map.geoObjects.remove(line);
      line = lines.length ? new ymaps.Polyline(lines[0].map(coordinates), {}, {
        strokeColor: colors.pickup, strokeWidth: 3, strokeStyle: 'dash',
      }) : null;
      if (line) map.geoObjects.add(line);
    },
    fit(points) {
      if (!points.length) return;
      map.setBounds(ymaps.util.bounds.fromPoints(points.map(coordinates)), { checkZoomRange: true, zoomMargin: 38 })
        .then(() => { if (!disposed && map.getZoom() > 14) map.setZoom(14); }, () => {});
    },
    zoom(direction) { map.setZoom(map.getZoom() + direction); },
    destroy() { disposed = true; map.destroy(); },
  };
}
