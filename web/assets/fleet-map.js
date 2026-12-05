import { stationProjector } from './geo.js';
import { drawMapContext, mapContextSvg } from './map-context.js';
import { stationById, stations } from './rentals.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { motionAllowed } from './motion.js';
import { escapeHtml, icon } from './views.js';

const hasCoordinate = station => Number.isFinite(station.lat) && Number.isFinite(station.lon);

export function fleetMapView(open) {
  const places = stations.filter(hasCoordinate);
  if (!places.length) return '';
  const project = stationProjector(places);
  const pins = places.map(station => {
    const [x, y] = project([station.lat, station.lon]);
    return `<button type="button" class="station-pin scheme-pin fleet-map-pin" data-fleet-map-station="${escapeHtml(station.id)}"
      aria-label="${escapeHtml(station.name)}" aria-pressed="false" style="left:${x}%;top:${y}%"><b>0</b></button>`;
  });
  return `<details class="ops-panel fleet-map" data-fleet-map${open ? ' open' : ''}>
    <summary><span class="feature-icon">${icon('map')}</span><span><strong>Карта парка</strong><small>Количество велосипедов по станциям</small></span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="fleet-map-content">
      ${mapStage({ label: 'Карта велосипедов по станциям', schemeLabel: 'Схема станций парка', schemeBadge: 'Схема', labelSelectedPin: true,
        scheme: `<div class="scheme-stations">${mapContextSvg(100, 100)}${pins.join('')}</div>`, })}
      <div class="fleet-map-selection"><div><h2 data-fleet-map-name>Все станции</h2><p role="status" data-fleet-map-count></p></div>
        <ul class="fleet-breakdown" aria-label="Состояние велосипедов" data-fleet-map-breakdown></ul>
        <details class="fleet-map-choices"><summary>Выбрать станцию</summary><ul>${places.map(station => `<li>
          <button type="button" data-fleet-map-choice="${escapeHtml(station.id)}" aria-pressed="false"><span>${escapeHtml(station.name)}</span><b>0</b></button></li>`).join('')}</ul></details>
        <button class="button button-outline" type="button" data-fleet-map-results>${icon('arrow')} К списку велосипедов</button></div>
    </div></details>`;
}

export function mountFleetMap(root, { states, select, list, onStation, onToggle }) {
  const panel = root.querySelector('[data-fleet-map]');
  if (!panel) return;
  const places = stations.filter(hasCoordinate);
  const pins = [...panel.querySelectorAll('[data-fleet-map-station]')];
  const choices = [...panel.querySelectorAll('[data-fleet-map-choice]')];
  const activePins = new Map();
  const heading = panel.querySelector('[data-fleet-map-name]');
  const meter = panel.querySelector('[data-fleet-map-count]');
  const breakdown = panel.querySelector('[data-fleet-map-breakdown]');
  const results = panel.querySelector('[data-fleet-map-results]');
  let viewport;
  let groups = new Map();

  function paintPin(pin, id, count) {
    const active = select.value === id;
    const label = stationById(id).name + ' · ' + count;
    pin.querySelector('b').textContent = count;
    pin.classList.toggle('is-unavailable', count === 0);
    pin.setAttribute('aria-label', label);
    pin.setAttribute('aria-pressed', String(active));
  }

  function paint() {
    if (!panel.open) return;
    for (const pin of pins) {
      const id = pin.dataset.fleetMapStation;
      const count = groups.get(id)?.total ?? 0;
      paintPin(pin, id, count);
      const leaflet = activePins.get(id);
      const marker = leaflet?.getElement();
      if (marker) {
        leaflet.setZIndexOffset(count ? select.value === id ? 2000 : 1000 : 0);
        paintPin(marker, id, count);
      }
    }
    for (const choice of choices) {
      const id = choice.dataset.fleetMapChoice;
      choice.querySelector('b').textContent = groups.get(id)?.total ?? 0;
      choice.setAttribute('aria-pressed', String(select.value === id));
    }
    const selection = select.value;
    const selected = selection ? groups.get(selection) : null;
    const totals = {};
    let total = 0;
    for (const group of selection ? [selected].filter(Boolean) : groups.values()) {
      total += group.total;
      for (const [state, value] of Object.entries(group.states)) totals[state] = (totals[state] ?? 0) + value;
    }
    heading.textContent = stationById(selection)?.name ?? 'Все станции';
    meter.textContent = 'Велосипедов по фильтрам · ' + total;
    breakdown.innerHTML = Object.keys(states).filter(key => totals[key]).map(key =>
      `<li data-fleet-status="${key}">${icon(states[key][2])} ${states[key][0]} <b>${totals[key]}</b></li>`).join('');
    breakdown.hidden = !total;
    viewport?.updateCaption();
  }

  function showMap() {
    if (!panel.open) return;
    if (viewport) {
      viewport.map?.invalidateSize({ pan: false });
      paint();
      return;
    }
    void drawMapContext(panel.querySelector('[data-map-context]'), stationProjector(places), 100, 100, 58);
    viewport = mountMapViewport(panel, (L, map) => {
      map.fitBounds(places.map(station => [station.lat, station.lon]), { maxZoom: 15, padding: [44,44], animate: false });
      for (const station of places) {
        const marker = L.marker([station.lat, station.lon], {
          icon: L.divIcon({ className: 'station-pin fleet-map-pin', html: '<b>0</b>', iconSize: [36,36] }),
        }).addTo(map);
        marker.on('click', () => onStation(station.id));
        marker.getElement().addEventListener('keydown', event => {
          if (event.key !== ' ') return;
          event.preventDefault();
          onStation(station.id);
        });
        activePins.set(station.id, marker);
      }
      paint();
    }, () => activePins.clear());
    paint();
  }

  panel.addEventListener('toggle', () => { onToggle(panel.open); showMap(); });
  panel.addEventListener('click', event => {
    const pin = event.target.closest('[data-fleet-map-station], [data-fleet-map-choice]');
    if (pin) onStation(pin.dataset.fleetMapStation ?? pin.dataset.fleetMapChoice);
  });
  results.addEventListener('click', () => {
    const summary = list.querySelector('.fleet-station > summary');
    const target = summary ?? list.querySelector('.ops-empty');
    if (!target) return;
    if (!summary) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start', behavior: motionAllowed() ? 'smooth' : 'instant' });
  });
  showMap();
  return { update(next) { groups = next; paint(); }, dispose() { viewport?.destroy(); } };
}
