import { schemeNavigation } from './scheme-navigation.js';
import { escapeHtml } from './views.js';

const cdn = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
let library;
function load(tag, attributes) {
  return new Promise((resolve, reject) => {
    const element = Object.assign(document.createElement(tag), attributes);
    const timer = setTimeout(failed, 6500);
    function failed() {
      clearTimeout(timer);
      element.remove();
      reject(Error('Карта города недоступна.'));
    }
    element.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
    element.addEventListener('error', failed, { once: true });
    document.head.append(element);
  });
}
function loadLeaflet() {
  library ??= Promise.all([
    load('link', { rel: 'stylesheet', href: cdn + 'leaflet.css', crossOrigin: 'anonymous',
      integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' }),
    load('script', { src: cdn + 'leaflet.js', crossOrigin: 'anonymous',
      integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' }),
  ]).then(() => window.L);
  return library;
}

export function stationSchemePosition({ lat, lon }) {
  const x = 13 + (lon - 71.402) / .035 * 70;
  const y = 11 + (51.166 - lat) / .083 * 72;
  return `left:${x}%;top:${y}%`;
}

export function mapStage({ label, schemeLabel, scheme, schemeBadge = schemeLabel }) {
  return `<div class="map-stage">
    <div class="map-fallback" data-map-fallback role="group" aria-label="${escapeHtml(schemeLabel)}">
      <div class="map-scheme">${scheme}</div>
    </div>
    <div class="map-surface" data-map-surface role="region" aria-label="${escapeHtml(label)}" aria-hidden="true" inert></div>
    <div class="map-controls" aria-label="Масштаб карты">
      <button type="button" data-zoom="1" aria-label="Увеличить карту">+</button>
      <button type="button" data-zoom="-1" aria-label="Уменьшить карту">−</button>
    </div>
    <span class="map-scheme-label">${escapeHtml(schemeBadge)}</span>
  </div>`;
}

export function mountMapViewport(widget, setup, clearLayers) {
  const stage = widget.querySelector('.map-stage');
  const surface = stage.querySelector('[data-map-surface]');
  const fallback = stage.querySelector('[data-map-fallback]');
  const zoomScheme = schemeNavigation(fallback);
  let map;
  let tileTimer;
  let loaded = false;
  let disposed = false;
  let visible = false;

  function zoom(event) {
    const button = event.target.closest('[data-zoom]');
    if (!button) return;
    const direction = Number(button.dataset.zoom);
    if (visible) map.setZoom(map.getZoom() + direction);
    else zoomScheme(direction);
  }
  stage.addEventListener('click', zoom);

  function reveal() {
    visible = true;
    widget.dataset.mapEngine = 'leaflet';
    fallback.hidden = true;
    surface.inert = false;
    surface.removeAttribute('aria-hidden');
  }

  function useScheme() {
    clearTimeout(tileTimer);
    map?.remove();
    map = undefined;
    clearLayers();
    visible = false;
    if (disposed) return;
    delete widget.dataset.mapEngine;
    fallback.hidden = false;
    surface.inert = true;
    surface.setAttribute('aria-hidden', 'true');
  }

  void loadLeaflet().then((L) => {
    if (disposed || !L) return;
    map = L.map(surface, { zoomControl: false, scrollWheelZoom: true,
      zoomAnimation: false, fadeAnimation: false, minZoom: 9, maxZoom: 19 });
    setup(L, map);
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
    tiles.on('loading', () => { clearTimeout(tileTimer); loaded = false; tileTimer = setTimeout(useScheme, 7000); });
    tiles.on('tileload', () => { if (!loaded) { clearTimeout(tileTimer); loaded = true; reveal(); } });
    tiles.on('load', () => { if (!loaded) { clearTimeout(tileTimer); tileTimer = setTimeout(useScheme, 0); } });
    tiles.addTo(map);
  }).catch(useScheme);

  return {
    get map() { return map; },
    get visible() { return visible; },
    destroy() {
      disposed = true;
      stage.removeEventListener('click', zoom);
      useScheme();
    },
  };
}
