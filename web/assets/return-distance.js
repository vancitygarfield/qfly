import { distanceKm } from './geo.js';
import { formatTime } from './rentals.js';
import { distanceLabel } from './station-alternatives.js';
import { icon } from './views.js';

const validForMs = 60_000;

export function returnDistanceControl() {
  return `<div class="ride-return-distance" data-return-distance>
    <button class="button button-outline" type="button">${icon('locate')} <span>Расстояние до станции</span></button>
    <p role="status"></p>
  </div>`;
}

export function mountReturnDistance(root, station) {
  const controls = [...root.querySelectorAll('[data-return-distance]')].map(control => ({
    button: control.querySelector('button'),
    label: control.querySelector('button span'),
    status: control.querySelector('[role=status]'),
  }));
  if (!controls.length) return () => {};
  let disposed = false;
  let pending = false;
  let staleTimer;

  function show(message, checked = false) {
    for (const { button, label, status } of controls) {
      button.setAttribute('aria-disabled', String(pending));
      label.textContent = checked ? 'Обновить расстояние' : 'Расстояние до станции';
      status.textContent = message;
    }
  }
  function stale() {
    show('Замер старше минуты. Обновите расстояние.', true);
  }
  async function check() {
    if (pending || disposed) return;
    clearTimeout(staleTimer);
    if (!navigator.geolocation) {
      show('Геопозиция недоступна. Откройте маршрут до станции.');
      return;
    }
    pending = true;
    show('Определяем геопозицию устройства…');
    try {
      const position = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 0, timeout: 10_000, enableHighAccuracy: true }));
      if (disposed) return;
      const { latitude, longitude, accuracy } = position.coords;
      if (![latitude, longitude].every(Number.isFinite) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        throw Error('Invalid coordinates');
      }
      const takenAt = Number.isFinite(position.timestamp) ? Math.min(position.timestamp, Date.now()) : Date.now();
      const remaining = validForMs - (Date.now() - takenAt);
      pending = false;
      if (remaining <= 0) {
        stale();
        return;
      }
      const km = distanceKm([latitude, longitude], [station.lat, station.lon]);
      const measuredAccuracy = Number.isFinite(accuracy) && accuracy > 0 ? accuracy / 1000 : null;
      const preciseEnough = measuredAccuracy != null && measuredAccuracy <= Math.max(km, .025);
      const estimate = !preciseEnough ? 'Нужно уточнить геопозицию'
        : km < .025 ? 'Менее 25 м по прямой' : 'Около ' + distanceLabel(km) + ' по прямой';
      const precision = measuredAccuracy != null ? 'точность около ' + distanceLabel(measuredAccuracy) : 'точность неизвестна';
      show(`${estimate} · ${precision} · замер в ${formatTime(takenAt)}`, true);
      staleTimer = setTimeout(stale, remaining);
    } catch (error) {
      if (disposed) return;
      pending = false;
      show(error?.code === 1 ? 'Доступ к геопозиции закрыт. Откройте маршрут до станции.'
        : 'Не удалось определить геопозицию. Попробуйте ещё раз или откройте маршрут.');
    }
  }
  for (const { button } of controls) button.addEventListener('click', check);
  return () => {
    disposed = true;
    clearTimeout(staleTimer);
    for (const { button } of controls) button.removeEventListener('click', check);
  };
}
