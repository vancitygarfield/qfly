import { schemeNavigation } from './scheme-navigation.js';
import { escapeHtml, icon } from './views.js';
import { dataSaverEnabled } from './data-saver.js';

const cdn = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
let stylesheet;
let script;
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
  stylesheet ??= load('link', { rel: 'stylesheet', href: cdn + 'leaflet.css', crossOrigin: 'anonymous',
    integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=' }).catch(error => { stylesheet = undefined; throw error; });
  script ??= load('script', { src: cdn + 'leaflet.js', crossOrigin: 'anonymous',
    integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=' }).catch(error => { script = undefined; throw error; });
  return Promise.all([stylesheet, script]).then(() => window.L);
}

export function mapStage({ label, schemeLabel, scheme, schemeBadge = schemeLabel, labelSelectedPin = false, interactiveScheme = true, localOnly = false }) {
  return `<div class="map-stage">
    <div class="map-fallback" data-map-fallback role="group" aria-label="${escapeHtml(schemeLabel)}"${interactiveScheme
      ? ' tabindex="0" aria-description="Стрелки перемещают схему, плюс и минус меняют масштаб, Home возвращает исходный вид."' : ''}>
      <div class="map-scheme">${scheme}</div>
    </div>
    <div class="map-surface" data-map-surface role="region" tabindex="0" aria-label="${escapeHtml(label)}" aria-hidden="true" inert></div>
    <div class="map-controls" role="group" aria-label="Масштаб карты">
      <button type="button" data-zoom="1" aria-label="Увеличить карту"><span aria-hidden="true">+</span></button>
      <button type="button" data-zoom="-1" aria-label="Уменьшить карту"><span aria-hidden="true">−</span></button>
    </div>
    <div class="map-mode"><span class="map-scheme-label">${escapeHtml(schemeBadge)}</span>
      ${interactiveScheme && !localOnly ? `<button type="button" class="map-retry" data-retry-map title="Повторить загрузку карты" hidden>${icon('refresh')} <span class="sr-only">Повторить загрузку карты</span></button>` : ''}</div>
    ${labelSelectedPin ? '<span class="map-pin-caption" aria-hidden="true" hidden></span>' : ''}
  </div>`;
}

export function mountMapViewport(widget, setup, clearLayers = () => {}, { onDrag, onEngineChange, onSchemeMove, localOnly = false } = {}) {
  const stage = widget.querySelector('.map-stage');
  const surface = stage.querySelector('[data-map-surface]');
  const fallback = stage.querySelector('[data-map-fallback]');
  const caption = stage.querySelector('.map-pin-caption');
  const retry = stage.querySelector('[data-retry-map]');
  const retryText = retry?.querySelector('span');
  const controls = [...stage.querySelectorAll('.map-controls,.map-scheme-label,.map-retry')];
  const navigation = schemeNavigation(fallback, () => { updateCaption(); onSchemeMove?.(); }, onDrag);
  const resize = caption ? new ResizeObserver(updateCaption) : null;
  let captionFrame;
  let map;
  let tileTimer;
  let loaded = false;
  let disposed = false;
  let visible = false;
  let connecting = false;

  function updateCaption() {
    if (!caption || disposed || captionFrame) return;
    captionFrame = requestAnimationFrame(() => {
      captionFrame = undefined;
      const pin = (visible ? surface : fallback).querySelector('[data-map-caption], .station-pin[aria-pressed="true"]');
      const name = pin?.getAttribute('data-map-caption') || pin?.getAttribute('aria-label');
      if (!name) { caption.hidden = true; return; }
      const box = stage.getBoundingClientRect();
      const marker = pin.getBoundingClientRect();
      const cx = marker.left + marker.width / 2 - box.left;
      const cy = marker.top + marker.height / 2 - box.top;
      caption.hidden = cx < 0 || cx > box.width || cy < 0 || cy > box.height;
      if (caption.hidden) return;
      if (caption.textContent !== name) caption.textContent = name;
      const left = Math.max(6, Math.min(box.width - caption.offsetWidth - 6, cx - caption.offsetWidth / 2));
      const above = marker.top - box.top - caption.offsetHeight - 6;
      const below = above < 6 || controls.some(element => {
        const rect = element.getBoundingClientRect();
        return rect.width && above < rect.bottom - box.top + 4 && above + caption.offsetHeight > rect.top - box.top - 4 &&
          left < rect.right - box.left + 4 && left + caption.offsetWidth > rect.left - box.left - 4;
      });
      caption.classList.toggle('below', below);
      caption.style.left = left + 'px';
      caption.style.top = (below ? marker.bottom - box.top + 6 : above) + 'px';
      caption.style.setProperty('--tip-x', (cx - left) + 'px');
    });
  }
  resize?.observe(stage);

  function zoom(event) {
    const button = event.target.closest('[data-zoom]');
    if (!button) return;
    const direction = Number(button.dataset.zoom);
    if (visible) map.setZoom(map.getZoom() + direction);
    else navigation.zoom(direction);
  }
  stage.addEventListener('click', zoom);

  function reveal() {
    const changed = !visible;
    const hadFocus = fallback.contains(document.activeElement) || document.activeElement === retry ||
      document.activeElement === stage.querySelector('.map-context-credit');
    visible = true;
    widget.dataset.mapEngine = 'leaflet';
    fallback.hidden = true;
    surface.inert = false;
    surface.removeAttribute('aria-hidden');
    connecting = false;
    if (retry) retry.hidden = true;
    if (hadFocus) surface.focus({ preventScroll: true });
    updateCaption();
    if (changed) onEngineChange?.();
  }

  function labelRetry(label) {
    retryText.textContent = label;
    retry.title = label;
  }

  function useScheme() {
    const changed = visible;
    const hadFocus = surface.contains(document.activeElement);
    clearTimeout(tileTimer);
    map?.remove();
    map = undefined;
    clearLayers();
    visible = false;
    connecting = false;
    if (disposed) return;
    delete widget.dataset.mapEngine;
    fallback.hidden = false;
    surface.inert = true;
    surface.setAttribute('aria-hidden', 'true');
    if (retry) {
      retry.hidden = false;
      retry.removeAttribute('aria-disabled');
      labelRetry('Повторить загрузку карты');
    }
    if (hadFocus && fallback.tabIndex === 0) fallback.focus({ preventScroll: true });
    updateCaption();
    if (changed) onEngineChange?.();
  }

  async function connect() {
    if (connecting || map || disposed) return;
    connecting = true;
    if (retry && !retry.hidden) {
      retry.setAttribute('aria-disabled', 'true');
      labelRetry('Загружаем карту…');
    }
    try {
      const L = await loadLeaflet();
      if (disposed) return;
      if (!L) throw Error('Карта города недоступна.');
      map = L.map(surface, { zoomControl: false, scrollWheelZoom: true,
        zoomAnimation: false, fadeAnimation: false, minZoom: 9, maxZoom: 19 });
      setup(L, map);
      if (caption) map.on('move zoom resize', updateCaption);
      if (onDrag) map.on('dragstart', onDrag);
      const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      });
      tiles.on('loading', () => { clearTimeout(tileTimer); loaded = false; tileTimer = setTimeout(useScheme, 7000); });
      tiles.on('tileload', () => { if (!loaded) { clearTimeout(tileTimer); loaded = true; reveal(); } });
      tiles.on('load', () => { if (!loaded) { clearTimeout(tileTimer); tileTimer = setTimeout(useScheme, 0); } });
      tiles.addTo(map);
    } catch {
      if (!disposed) useScheme();
    }
  }
  retry?.addEventListener('click', connect);
  if (!localOnly) {
    if (retry && dataSaverEnabled()) {
      retry.hidden = false;
      labelRetry('Загрузить подробную карту');
    } else void connect();
  }

  return {
    get map() { return map; },
    get visible() { return visible; },
    navigation, updateCaption,
    destroy() {
      disposed = true;
      resize?.disconnect();
      cancelAnimationFrame(captionFrame);
      stage.removeEventListener('click', zoom);
      retry?.removeEventListener('click', connect);
      useScheme();
    },
  };
}
