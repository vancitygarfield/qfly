import { distanceKm } from './geo.js';
import { formatTime, formatTripDistance, stationById } from './rentals.js';
import { icon } from './views.js';
import { mountPhoneTrace, phoneTraceView, traceExportView } from './phone-trace.js';
import { clearRideOdometer, odometerStoragePrefix as storagePrefix } from './ride-session.js';

const savedFor = 24 * 60 * 60_000;
const freshFor = 25_000;
const maxAccuracy = 35;

function savedReading(bookingId, owner) {
  try {
    const data = JSON.parse(sessionStorage.getItem(storagePrefix + bookingId));
    const age = Date.now() - data?.at;
    return data?.owner === owner && Number.isSafeInteger(Math.round(data.meters)) && data.meters >= 0 &&
      Number.isFinite(age) && age >= 0 && age <= savedFor ? data : null;
  } catch { return null; }
}

export function odometerPanel(station, staffReturn) {
  return `<section class="card ride-odometer" aria-labelledby="ride-odometer-title" data-ride-odometer>
    <header><span class="feature-icon">${icon('route')}</span><div><h2 id="ride-odometer-title">Пробег с телефона</h2>
      <p>Примерное расстояние по геопозиции устройства</p></div></header>
    <div class="odometer-reading"><span class="sr-only">Измеренный пробег</span><strong data-odometer-total>—</strong><p data-odometer-status role="status">Замер выключен.</p></div>
    <div class="odometer-controls">
      <button type="button" class="button button-outline" data-odometer-toggle>${icon('locate')} <span>Начать замер</span></button>
      <button type="button" class="button button-outline" data-odometer-clear hidden>Удалить замер</button>
    </div>
    <small>Координаты остаются на устройстве. Схема доступна до выхода из поездки или обновления вкладки.</small>
    ${staffReturn ? '<small>При возврате можно сообщить замер сотруднику.</small>' : ''}
    ${phoneTraceView(station)}
  </section>`;
}

export function odometerFinishField() {
  return `<div class="odometer-import" data-odometer-import hidden>
    <button type="button" class="button button-outline">${icon('route')} <span></span></button>
    <p role="status"></p>
    ${traceExportView()}
  </div>`;
}

export function mountRideOdometer(root, booking, owner) {
  const panel = root.querySelector('[data-ride-odometer]');
  if (!panel || !booking?.id || !owner) return;
  const total = panel.querySelector('[data-odometer-total]');
  const status = panel.querySelector('[data-odometer-status]');
  const toggle = panel.querySelector('[data-odometer-toggle]');
  const toggleText = toggle.querySelector('span');
  const clear = panel.querySelector('[data-odometer-clear]');
  const importer = root.querySelector('[data-odometer-import]');
  const apply = importer?.querySelector('button');
  const applyText = apply?.querySelector('span');
  const applied = importer?.querySelector('[role=status]');
  const form = importer?.closest('form');
  const trace = mountPhoneTrace(panel, stationById(booking.stationId), form);
  const field = form?.elements.distanceKm;
  const geo = navigator.geolocation;
  const supported = Boolean(window.isSecureContext && geo);
  const previous = savedReading(booking.id, owner);
  let meters = previous?.meters ?? 0;
  let lastFix = previous?.at ?? 0;
  let baseline = null;
  let wantsReading = false;
  let watch = null;
  let generation = 0;
  let timeout;
  const rounded = () => Math.round(meters / 10) * 10;

  function paint(state, message) {
    const value = rounded();
    const length = lastFix ? formatTripDistance(value) : '—';
    panel.dataset.odometerState = state;
    if (status.textContent !== message) status.textContent = message;
    if (total.textContent !== length) total.textContent = length;
    toggle.hidden = !supported;
    toggleText.textContent = wantsReading ? 'Приостановить замер' : lastFix ? 'Продолжить замер' : 'Начать замер';
    clear.hidden = wantsReading || !lastFix;
    if (importer) {
      importer.hidden = value <= 0;
      const buttonLabel = value > 0 ? 'Использовать ' + length : '';
      if (applyText.textContent !== buttonLabel) applyText.textContent = buttonLabel;
    }
    trace?.paint(state);
  }

  function persist() {
    try { sessionStorage.setItem(storagePrefix + booking.id, JSON.stringify({ owner, at: lastFix, meters })); }
    catch { /* The tab can still use the live reading. */ }
  }

  function stopped() {
    ++generation;
    clearTimeout(timeout);
    if (watch !== null) geo.clearWatch(watch);
    watch = null;
    baseline = null;
  }

  function markStale() {
    baseline = null;
    paint('stale', lastFix ? 'Давно не было точки. Сохранён предыдущий замер.' : 'Точная геопозиция пока не получена.');
  }

  function accept(position) {
    const { latitude, longitude, accuracy } = position.coords;
    const now = Date.now();
    if (position.timestamp > now + 2000) return;
    const at = Math.min(position.timestamp, now);
    if (!Number.isFinite(at) || at <= now - freshFor || at <= lastFix) return;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
        !Number.isFinite(accuracy) || accuracy < 0 || accuracy > maxAccuracy) {
      paint('weak', 'Сигнал неточный. Ждём более точную точку.');
      return;
    }
    const point = { coords: [latitude, longitude], accuracy, at };
    const startsSegment = !baseline || at - lastFix >= freshFor;
    let moved = false;
    if (startsSegment) baseline = point;
    else {
      const traveled = 1000 * distanceKm(baseline.coords, point.coords);
      const uncertainty = baseline.accuracy + accuracy;
      const elapsed = (at - baseline.at) / 1000;
      if (traveled > 18 * elapsed + uncertainty) {
        paint('weak', 'Точка отклонена. Проверяем следующую.');
        return;
      }
      if (traveled >= Math.max(8, uncertainty / 2)) {
        meters += traveled;
        baseline = point;
        moved = true;
      }
    }
    trace?.update(point, startsSegment, moved);
    lastFix = at;
    persist();
    paint('recording', 'Точка получена в ' + formatTime(lastFix) + '.');
    clearTimeout(timeout);
    timeout = setTimeout(markStale, freshFor - (now - at));
  }

  function rejected(error) {
    if (error?.code === 1) {
      wantsReading = false;
      stopped();
      paint('denied', 'Доступ к геопозиции закрыт в браузере.');
    } else {
      paint('weak', 'Геопозиция пока недоступна. Ждём сигнал.');
    }
  }

  function begin() {
    if (!wantsReading || watch !== null || document.hidden) return;
    const active = ++generation;
    paint('locating', 'Ждём первую точку…');
    timeout = setTimeout(markStale, freshFor);
    try {
      watch = geo.watchPosition(position => { if (active === generation) accept(position); },
        error => { if (active === generation) rejected(error); },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 });
    } catch {
      wantsReading = false;
      stopped();
      paint('unavailable', 'Геопозиция недоступна. Пробег можно ввести при возврате.');
    }
  }

  function change() {
    wantsReading = !wantsReading;
    if (wantsReading) begin();
    else {
      stopped();
      paint('paused', 'Замер на паузе.');
    }
  }

  function visibility() {
    if (document.hidden) {
      stopped();
      if (wantsReading) paint('paused', 'Замер на паузе, пока страница скрыта.');
    } else begin();
  }

  toggle.addEventListener('click', change);
  clear.addEventListener('click', () => {
    clearRideOdometer(booking.id);
    lastFix = 0;
    meters = 0;
    trace?.clear();
    paint('idle', 'Замер удалён.');
    toggle.focus();
  });
  apply?.addEventListener('click', () => {
    if (form.dataset.busy || rounded() <= 0) return;
    field.value = String(rounded() / 1000).replace('.', ',');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    applied.textContent = 'Пробег подставлен. Его можно изменить.';
    field.focus({ preventScroll: true });
  });
  field?.addEventListener('input', () => { applied.textContent = ''; });
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', stopped);
  window.addEventListener('pageshow', begin);
  if (!supported) paint('unavailable', 'Геопозиция недоступна. Пробег можно ввести при возврате.');
  else if (previous) paint('paused', 'Замер сохранён в этой вкладке.');
  return () => {
    wantsReading = false;
    stopped();
    trace?.dispose();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', stopped);
    window.removeEventListener('pageshow', begin);
  };
}
