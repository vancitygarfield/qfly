import { activeQrRide, formatDateTime, formatTripDistance, hasTripDistance, money, stationById, types } from './rentals.js';
import { repeatBookingLink } from './booking.js';
import { mapStage, mountMapViewport, stationSchemePosition } from './street-maps.js';
import { escapeHtml, icon } from './views.js';

function clockLabel(seconds) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}

function elapsedLabel(start, at) {
  return clockLabel(Math.floor(Math.max(0, at - start) / 1000));
}

function tariffClock(end, at) {
  const remaining = end - at;
  if (remaining <= 0) return { phase: 'overdue', seconds: Math.floor(-remaining / 1000), remaining: 0 };
  return { phase: remaining <= 5 * 60_000 ? 'ending' : 'running', seconds: Math.ceil(remaining / 1000), remaining };
}

const tariffTitle = (phase) => phase === 'overdue' ? 'Сверх тарифа' : 'До конца тарифа';
function tariffStatus(phase, deadline) {
  if (phase === 'overdue') return 'Время тарифа вышло.';
  if (phase === 'ending') return 'Тариф скоро закончится.';
  return 'Тариф действует до ' + deadline;
}

function tariffView(start, end, at) {
  const { phase, seconds, remaining } = tariffClock(end, at);
  const duration = Math.max(1, end - start);
  return `<div class="ride-tariff-clock" data-ride-phase="${phase}">
    <div class="ride-tariff-heading">
      <span data-ride-tariff-title>${tariffTitle(phase)}</span>
      <strong data-ride-tariff-time>${clockLabel(seconds)}</strong>
    </div>
    <progress class="ride-tariff-progress" max="${duration}" value="${Math.min(duration, remaining)}" aria-hidden="true"></progress>
    <p class="ride-deadline" role="status" data-ride-deadline>${tariffStatus(phase, formatDateTime(end))}</p>
  </div>`;
}

function returnStationView(station) {
  const { lat, lon, name, area } = station;
  const osm = new URL('https://www.openstreetmap.org/');
  osm.search = new URLSearchParams({ mlat: lat, mlon: lon }).toString();
  osm.hash = `map=17/${lat}/${lon}`;
  return `<details class="card ride-return" data-ride-return="${station.id}">
    <summary>
      <span class="feature-icon">${icon('pin')}</span>
      <span class="ride-return-place"><strong>Станция возврата на карте</strong><span>${escapeHtml(name)} · ${escapeHtml(area)}</span></span>
    </summary>
    <div class="ride-return-body">
      ${mapStage({
        label: 'Карта станции возврата «' + name + '»',
        schemeLabel: 'Схема станции возврата «' + name + '»',
        schemeBadge: 'Схема',
        scheme: '<span class="scheme-river"></span>' +
          `<span class="station-pin scheme-pin is-selected" style="${stationSchemePosition(station)}" aria-hidden="true">${icon('pin')}</span>`,
      })}
      <a class="button button-outline" href="${escapeHtml(osm.href)}" target="_blank" rel="noopener noreferrer">Открыть в OpenStreetMap</a>
    </div>
  </details>`;
}

export function rideView(booking) {
  const riding = activeQrRide(booking);
  const start = booking.pickedUpAt ?? booking.startsAt;
  const at = riding ? Date.now() : booking.returnedAt ?? start;
  const station = stationById(booking.stationId);
  return `<section class="container page ride-page">
    <a class="back-link" href="/account">К личному кабинету</a>
    <header class="page-intro">
      <h1>${riding ? 'Поездка идёт' : 'Поездка завершена'}</h1>
    </header>
    <div class="card ride-timer">
      <p class="ride-timer-label">${icon('clock')} Время поездки</p>
      <p class="ride-counter"${riding ? ` data-ride-start="${start}" data-ride-end="${booking.endsAt}"` : ''}>${elapsedLabel(start, at)}</p>
      ${riding ? tariffView(start, booking.endsAt, at) : ''}
    </div>
    ${riding ? returnStationView(station) : ''}
    <section class="card ride-details" aria-label="Детали поездки">
      <dl>
        <div><dt>Велосипед</dt><dd>${escapeHtml(types[booking.type].name)} · ${escapeHtml(booking.bikeId.toUpperCase())}</dd></div>
        ${riding ? '' : `<div><dt>Станция возврата</dt><dd>${escapeHtml(station.name)}</dd></div>`}
        <div><dt>Тариф</dt><dd>${booking.hours} ч · ${money(booking.total)}</dd></div>
        ${!riding && hasTripDistance(booking.distanceMeters)
          ? `<div><dt>Пробег</dt><dd>${formatTripDistance(booking.distanceMeters)}</dd></div>` : ''}
      </dl>
      ${riding ? `<form data-action="finishRide" class="ride-finish">
        <input type="hidden" name="id" value="${escapeHtml(booking.id)}">
        <button type="submit" class="button button-primary">Завершить поездку</button>
        <details class="ride-distance">
          <summary>Указать пробег</summary>
          <label>Пробег, км<input name="distanceKm" inputmode="decimal" autocomplete="off" placeholder="Например, 4,5"></label>
        </details>
        <p class="form-message" role="status"></p>
      </form>` : repeatBookingLink(booking)}
    </section>
  </section>`;
}

function mountReturnMap(root) {
  const details = root.querySelector('[data-ride-return]');
  const station = stationById(details.dataset.rideReturn);
  let viewport;

  function syncMap() {
    if (!details.open) return;
    if (viewport) {
      viewport.map?.invalidateSize({ pan: false });
      return;
    }
    viewport = mountMapViewport(details, (L, map) => {
      const point = [station.lat, station.lon];
      map.setView(point, 16);
      L.marker(point, {
        icon: L.divIcon({ className: 'station-pin is-selected', html: icon('pin'), iconSize: [36, 36] }),
        keyboard: false, interactive: false,
      }).addTo(map);
    }, () => {});
  }
  details.addEventListener('toggle', syncMap);
  syncMap();
  return () => {
    details.removeEventListener('toggle', syncMap);
    viewport?.destroy();
  };
}

export function mountRideTimer(root) {
  const counter = root.querySelector('[data-ride-start]');
  if (!counter) return () => {};
  const start = Number(counter.dataset.rideStart);
  const end = Number(counter.dataset.rideEnd);
  const tariff = root.querySelector('[data-ride-phase]');
  const tariffCounter = tariff.querySelector('[data-ride-tariff-time]');
  const title = tariff.querySelector('[data-ride-tariff-title]');
  const status = tariff.querySelector('[data-ride-deadline]');
  const progress = tariff.querySelector('progress');
  const deadline = formatDateTime(end);
  const disposeReturnMap = mountReturnMap(root);
  function tick() {
    const now = Date.now();
    const label = elapsedLabel(start, now);
    if (counter.textContent !== label) counter.textContent = label;
    const { phase, seconds, remaining } = tariffClock(end, now);
    const tariffLabel = clockLabel(seconds);
    if (tariffCounter.textContent !== tariffLabel) tariffCounter.textContent = tariffLabel;
    progress.value = Math.min(progress.max, remaining);
    if (tariff.dataset.ridePhase !== phase) {
      tariff.dataset.ridePhase = phase;
      title.textContent = tariffTitle(phase);
      status.textContent = tariffStatus(phase, deadline);
    }
  }
  tick();
  const timer = setInterval(tick, 250);
  return () => {
    clearInterval(timer);
    disposeReturnMap();
  };
}
