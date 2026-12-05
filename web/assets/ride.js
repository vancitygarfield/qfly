import { activeQrRide, brand, canExtendRide, formatDateTime, formatTripDistance, money, stationById, tariffClock, types } from './rentals.js';
import { remoteOffline } from './api.js';
import { tripSummary } from './achievements.js';
import { repeatBookingLink } from './booking.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { drawMapContext } from './map-context.js';
import { schemeProjector } from './geo.js';
import { bikeIllustration, escapeHtml, icon } from './views.js';
import { trackingCard } from './ride-tracking.js';
import { bookingStatusPanel } from './booking-status.js';
import { stationDirections, stationMapPoint } from './station-links.js';
import { reportBikePath } from './bike-report-data.js';
import { mountRideExtension, rideExtensionDialog } from './ride-extension.js';
import { mountReturnDistance, returnDistanceControl } from './return-distance.js';
import { offlineRidePanel } from './offline-ride.js';
import { odometerFinishField, odometerPanel } from './ride-odometer.js';
import { stationMeeting } from './station-meeting.js';
import { groupPath } from './booking-group-data.js';
import { bookingPassDialog, connectBookingPass } from './booking-pass.js';
import { mountRideDisplay, rideDisplayView } from './ride-display.js';
import { mountRideReminders, rideReminderButton, rideReminderView } from './ride-reminders.js';
import { tripShareDialog } from './trip-sharing.js';

function clockLabel(seconds) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0')).join(':');
}

function elapsedLabel(start, at) {
  return clockLabel(Math.floor(Math.max(0, at - start) / 1000));
}

const tariffTitle = (phase, staffReturn) => staffReturn
  ? (phase === 'overdue' ? 'Просрочен возврат' : 'До возврата')
  : (phase === 'overdue' ? 'Сверх тарифа' : 'До конца тарифа');

function tariffStatus(phase, deadline, staffReturn) {
  if (phase === 'overdue') {
    return staffReturn ? 'Время возврата прошло. Покажите QR сотруднику.' : 'Время тарифа вышло. Верните велосипед на станцию.';
  }
  const prefix = phase === 'ending' ? 'Скоро возврат. До ' : 'Вернуть до ';
  return prefix + deadline + '.';
}

function gaugeAngle(remaining, duration) {
  return (Math.round(Math.min(duration, remaining) / duration * 3600) / 10) + 'deg';
}

function tariffView(start, end, at, staffReturn) {
  const { phase, seconds, remaining } = tariffClock(end, at);
  const duration = Math.max(1, end - start);
  return `<div class="ride-tariff-clock" data-ride-phase="${phase}">
    <div class="ride-tariff-gauge" style="--tariff-angle:${gaugeAngle(remaining, duration)}" aria-hidden="true">
      <span>${icon('clock')}</span>
    </div>
    <div>
      <div class="ride-tariff-heading">
        <span data-ride-tariff-title>${tariffTitle(phase, staffReturn)}</span>
        <strong data-ride-tariff-time>${clockLabel(seconds)}</strong>
      </div>
      <p class="ride-deadline" role="status" data-ride-deadline>${tariffStatus(phase, formatDateTime(end), staffReturn)}</p>
    </div>
  </div>`;
}

function rideDockView(staffReturn) {
  return `<aside class="ride-dock" aria-label="Управление поездкой" data-ride-dock hidden>
    <div class="ride-dock-time"><span></span><strong></strong></div>
    <button type="button" class="button button-primary" aria-haspopup="dialog"${staffReturn ? ' aria-controls="return-pass-display"' : ''}>
      ${icon(staffReturn ? 'scan' : 'check')} ${staffReturn ? 'QR для возврата' : 'Завершить'}
    </button>
  </aside>`;
}

function returnStationView(station) {
  const { name, area } = station;
  return `<details id="ride-return-station" class="card ride-return" data-ride-return="${station.id}">
    <summary>
      <span class="feature-icon">${icon('pin')}</span>
      <span class="ride-return-place"><span>Станция возврата</span><strong>${escapeHtml(name)}</strong><span>${escapeHtml(area)}</span></span>
      <span class="ride-return-map-label"><span>На карте</span>${icon('map')}</span>
    </summary>
    <div class="ride-return-body">
      ${stationMeeting(station)}
      ${mapStage({
        label: 'Карта станции возврата «' + name + '»',
        schemeLabel: 'Схема станции возврата «' + name + '»',
        schemeBadge: 'Схема',
        scheme: `<svg class="route-scheme" viewBox="0 0 560 354" aria-hidden="true"><g data-map-context></g></svg>
          <span class="station-pin scheme-pin scheme-return-pin is-selected" aria-hidden="true">${icon('pin')}</span>`,
      })}
      <div class="ride-return-links">
        <a class="button button-outline" data-nav-station="${escapeHtml(station.id)}" data-nav-mode="bicycling" aria-haspopup="dialog" href="${escapeHtml(stationDirections(station, 'bicycling'))}" target="_blank" rel="noopener noreferrer">${icon('route')} Маршрут до станции</a>
        <a class="button button-outline" href="${escapeHtml(stationMapPoint(station))}" target="_blank" rel="noopener noreferrer">Открыть в OpenStreetMap</a>
      </div>
      ${returnDistanceControl()}
    </div>
  </details>`;
}

function finishRideDialog(booking, station) {
  return `<dialog class="rental-dialog ride-return-dialog" aria-labelledby="return-dialog-title" data-ride-return-dialog>
    <header><span class="feature-icon">${icon('pin')}</span><div>
      <h2 id="return-dialog-title" tabindex="-1" autofocus>Возврат велосипеда</h2>
      <p>${escapeHtml(booking.bikeId.toUpperCase())}</p></div></header>
    <div class="ride-return-instructions">
      <p>Припаркуйте велосипед на станции выдачи и подтвердите возврат.</p>
      <strong>${escapeHtml(station?.name ?? booking.stationId)}</strong>
      ${station?.area ? `<span>${escapeHtml(station.area)}</span>` : ''}
      ${stationMeeting(station)}
      ${station ? `<div class="ride-return-guide"><a data-nav-station="${escapeHtml(station.id)}" data-nav-mode="bicycling" aria-haspopup="dialog" href="${escapeHtml(stationDirections(station, 'bicycling'))}" target="_blank" rel="noopener noreferrer">${icon('route')} Маршрут до станции</a>
        ${returnDistanceControl()}</div>` : ''}
    </div>
    <form data-action="finishRide" class="ride-finish">
      <input type="hidden" name="id" value="${escapeHtml(booking.id)}">
      <label>Пробег, км <small>(необязательно)</small>
        <input name="distanceKm" inputmode="decimal" autocomplete="off" placeholder="Например, 4,5" aria-describedby="ride-return-feedback">
      </label>
      ${odometerFinishField()}
      <p id="ride-return-network" class="ride-return-network" data-ride-return-network role="status" hidden></p>
      <p id="ride-return-feedback" class="form-message" role="status" tabindex="-1"></p>
      <div class="ride-return-actions">
        <button type="button" class="button button-outline" data-keep-riding>Продолжить поездку</button>
        <button type="submit" class="button button-dark" data-return-confirm>${icon('check')} <span data-return-submit>Подтвердить возврат</span></button>
      </div>
      <button type="submit" class="button button-outline" name="intent" value="check" data-check-return hidden>${icon('refresh')} Проверить статус возврата</button>
    </form>
  </dialog>`;
}

function rideBike(booking) {
  const photo = bikeIllustration(booking.type, 'eager');
  return `<div class="ride-bike">
    ${photo ? `<div class="ride-bike-photo">${photo}</div>` : ''}
    <div><span>Велосипед</span><h2>${escapeHtml(types[booking.type]?.name ?? booking.type)}</h2>
      <span class="ride-bike-code">${escapeHtml(booking.bikeId.toUpperCase())}</span></div>
  </div>`;
}

function elapsedWords(ms) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const parts = [];
  if (hours) parts.push(hours + ' ч');
  if (minutes) parts.push(minutes + ' мин');
  if (seconds % 60 || !parts.length) parts.push((seconds % 60) + ' с');
  return parts.join(' ');
}

export function completedRideView(booking, accountOrigin, source) {
  const station = stationById(booking.stationId);
  const { timed, elapsed, measured, meters, priced } = tripSummary([booking]);
  const duration = timed ? elapsedWords(elapsed) : '';
  const displayDuration = duration.replace(/(\d+) /g, '$1\u00a0');
  const distance = measured ? formatTripDistance(meters) : '';
  const stationName = escapeHtml(station?.name ?? booking.stationId);
  const eventTime = time => Number.isFinite(time)
    ? `<time datetime="${new Date(time).toISOString()}">${formatDateTime(time)}</time>` : 'Нет записи';
  const verifiedDeadline = Number.isFinite(booking.endsAt) && Number.isFinite(booking.returnedAt);
  const returnedLate = verifiedDeadline && booking.returnedAt > booking.endsAt;
  const backLabel = source === 'chart' ? 'К графику поездок' : source === 'archive' ? 'К истории броней'
    : !accountOrigin && booking.groupId ? 'К групповой брони' : 'К личному кабинету';
  const shareable = Boolean(duration || distance);
  return `<section class="container page trip-result">
    <a class="back-link ride-back" href="${escapeHtml(accountOrigin || (booking.groupId ? groupPath(booking.groupId) : '/account'))}"${accountOrigin ? ' data-account-back' : ''}>${icon('arrow')} ${backLabel}</a>
    <article class="card trip-slip">
      <header class="trip-slip-head"><span>${icon('check')}</span><div><span class="trip-print-brand">${brand}</span><h1 tabindex="-1">Поездка завершена</h1>
        <p>Бронь № ${escapeHtml(booking.id.slice(0, 8).toUpperCase())}</p></div></header>
      <dl class="trip-result-metrics">
        <div><dt>${icon('clock')} Время в прокате</dt><dd>${displayDuration || 'Нет данных'}</dd></div>
        <div><dt>${icon('route')} Пробег</dt><dd>${distance || 'Не указан'}</dd></div>
        <div><dt>По тарифу${booking.hours > 0 ? ' · ' + booking.hours + ' ч' : ''}</dt><dd>${priced ? money(booking.total) : 'Нет данных'}</dd></div>
      </dl>
      <div class="trip-result-details">
        <section class="trip-station"><h2>Станция возврата</h2>
          ${station?.active ? `<a href="/stations?${new URLSearchParams({station:station.id})}">${icon('pin')} ${stationName} ${icon('arrow')}</a>` : `<strong>${stationName}</strong>`}
          <dl class="trip-result-times">
            <div><dt>Выдача</dt><dd>${eventTime(booking.pickedUpAt)}</dd></div>
            <div><dt>Возврат</dt><dd>${eventTime(booking.returnedAt)}</dd></div>
            ${verifiedDeadline ? `<div class="trip-result-limit"><dt>Срок возврата</dt><dd>${eventTime(booking.endsAt)}</dd></div>` : ''}
          </dl>
          ${verifiedDeadline ? `<p class="trip-return-status${returnedLate ? ' returned-late' : ''}">${icon(returnedLate ? 'clock' : 'check')} ${returnedLate ? 'Возвращён после срока' : 'Возвращён вовремя'}</p>` : ''}
        </section>
        <section class="trip-result-bike">${rideBike(booking)}<div class="trip-result-actions">
          ${repeatBookingLink(booking)}
          ${shareable ? `<button type="button" class="button button-outline" data-trip-share-open aria-haspopup="dialog" aria-controls="trip-share-dialog">${icon('share')} Поделиться поездкой</button>` : ''}
          <button type="button" class="button button-outline" data-print-trip>${icon('print')} Распечатать итог</button>
          <a class="bike-report-link" href="${escapeHtml(reportBikePath(booking.bikeId, booking.id))}">${icon('tool')} Сообщить о неисправности</a>
        </div></section>
      </div>
    </article>
    ${shareable ? tripShareDialog({ type: booking.type, duration, distance }) : ''}
  </section>`;
}

export function rideView(booking, notice, { url, demo }) {
  const hasPickup = Number.isFinite(booking.pickedUpAt);
  const start = hasPickup ? booking.pickedUpAt : booking.startsAt;
  const at = Date.now();
  const station = stationById(booking.stationId);
  const extendible = canExtendRide(booking, at);
  const staffReturn = !activeQrRide(booking);
  const elapsedTitle = hasPickup ? 'Время поездки' : 'Время с начала брони';
  const back = booking.groupId ? groupPath(booking.groupId) : '/account';
  return `<section class="container page ride-page"${staffReturn ? ` data-ride-return-pass data-ticket-url="${escapeHtml(url)}"${demo ? ' data-demo-pass' : ''}` : ''}>
    <a class="back-link ride-back" href="${escapeHtml(back)}">${icon('arrow')} ${booking.groupId ? 'К групповой брони' : 'К личному кабинету'}</a>
    ${notice ? `<p class="ops-notice" tabindex="-1" data-extension-notice role="status">${icon('check')} ${escapeHtml(notice)}</p>` : ''}
    ${bookingStatusPanel()}
    <div class="ride-layout">
      <div class="ride-overview">
        <div class="card ride-timer">
          <header class="ride-title"><span class="ride-state-icon">${icon('bike')}</span><h1 tabindex="-1">Поездка идёт</h1></header>
          <div class="ride-reading">
            <div class="ride-reading-head"><p class="ride-timer-label">${elapsedTitle}</p>
              <button type="button" data-ride-display-open aria-haspopup="dialog" aria-controls="ride-display">${icon('screen')} Крупный таймер</button></div>
            <p class="ride-counter" data-ride-start="${start}" data-ride-end="${booking.endsAt}">${elapsedLabel(start, at)}</p>
          </div>
          ${tariffView(start, booking.endsAt, at, staffReturn)}
          <div class="ride-timer-actions">
            ${staffReturn ? `<button type="button" class="button button-primary" data-show-return-pass aria-haspopup="dialog" aria-controls="return-pass-display">${icon('scan')} Показать QR для возврата</button>`
              : `<button type="button" class="button button-primary" data-finish-ride aria-haspopup="dialog">${icon('check')} Завершить поездку</button>`}
            <div class="ride-quick-actions">
              ${station ? `<button type="button" class="ride-track-jump" data-return-jump aria-controls="ride-return-station" aria-expanded="false">${icon('pin')} К станции</button>` : ''}
              ${extendible ? `<button type="button" class="ride-track-jump" data-extension-open="${booking.hours}" data-extension-total="${booking.total}" aria-label="Продлить поездку" aria-haspopup="dialog">${icon('clock')} Продлить</button>` : ''}
              <button type="button" class="ride-track-jump" data-tracking-jump aria-controls="tracking-title">${icon('locate')} Где велосипед</button>
              ${rideReminderButton('ride-track-jump')}
            </div>
          </div>
          ${staffReturn ? '<p class="ride-staff-return">Сотрудник на станции отметит возврат по QR.</p>' : ''}
        </div>
        ${station ? returnStationView(station) : ''}
      </div>
      <div class="ride-side">
        ${odometerPanel(station, staffReturn)}
        <section class="card ride-details" aria-label="Детали поездки">
          ${rideBike(booking)}
          <dl>
            <div><dt>Тариф</dt><dd>${booking.hours} ч · ${money(booking.total)}</dd></div>
          </dl>
          <a class="bike-report-link" href="${escapeHtml(reportBikePath(booking.bikeId, booking.id))}">${icon('tool')} Сообщить о неисправности</a>
        </section>
      </div>
    </div>
    ${offlineRidePanel()}
    ${trackingCard(booking)}
    ${rideDockView(staffReturn)}
    ${rideDisplayView(station?.name ?? booking.stationId, hasPickup ? 'В пути' : 'Прошло с начала брони')}
    ${rideReminderView()}
    ${staffReturn ? bookingPassDialog(booking, station, true) : finishRideDialog(booking, station)}
    ${extendible ? rideExtensionDialog(booking) : ''}
  </section>`;
}

function mountReturnMap(root) {
  const details = root.querySelector('[data-ride-return]');
  if (!details) return () => {};
  const station = stationById(details.dataset.rideReturn);
  const shortcut = root.querySelector('[data-return-jump]');
  const summary = details.querySelector('summary');
  let viewport;

  function syncMap() {
    shortcut.setAttribute('aria-expanded', String(details.open));
    if (!details.open) return;
    if (viewport) {
      viewport.map?.invalidateSize({ pan: false });
      return;
    }
    const { lat, lon } = station;
    const area = [[lat - .004, lon - .006], [lat + .004, lon + .006]];
    void drawMapContext(details.querySelector('[data-map-context]'), schemeProjector(area, 560, 354), 560, 354);
    viewport = mountMapViewport(details, (L, map) => {
      const point = [station.lat, station.lon];
      map.setView(point, 16);
      L.marker(point, {
        icon: L.divIcon({ className: 'station-pin is-selected', html: icon('pin'), iconSize: [36, 36] }),
        keyboard: false, interactive: false,
      }).addTo(map);
    }, () => {});
  }
  shortcut.addEventListener('click', () => {
    details.open = true;
    summary.focus({ preventScroll: true });
    details.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  details.addEventListener('toggle', syncMap);
  syncMap();
  return () => {
    details.removeEventListener('toggle', syncMap);
    viewport?.destroy();
  };
}

function mountFinishRide(root) {
  const dialog = root.querySelector('[data-ride-return-dialog]');
  if (!dialog) return;
  const form = dialog.querySelector('form');
  const network = form.querySelector('[data-ride-return-network]');
  const connectionButtons = form.querySelectorAll('[data-return-confirm], [data-check-return]');
  function updateConnection() {
    const unavailable = remoteOffline();
    network.hidden = !unavailable;
    network.textContent = unavailable ? 'Нет связи. Введённый пробег останется в открытой форме. Подтвердите возврат, когда появится интернет.' : '';
    for (const button of connectionButtons) {
      if (unavailable) {
        button.setAttribute('aria-disabled', 'true');
        button.setAttribute('aria-describedby', network.id);
      } else {
        button.removeAttribute('aria-disabled');
        button.removeAttribute('aria-describedby');
      }
    }
  }
  form.addEventListener('submit', event => {
    if (!remoteOffline()) return;
    event.preventDefault();
    event.stopPropagation();
    updateConnection();
  });
  window.addEventListener('offline', updateConnection);
  window.addEventListener('online', updateConnection);
  updateConnection();
  root.querySelector('[data-finish-ride]').addEventListener('click', () => dialog.showModal());
  dialog.querySelector('[data-keep-riding]').addEventListener('click', () => dialog.close());
  form.elements.distanceKm.addEventListener('input', () => {
    if (form.elements.distanceKm.getAttribute('aria-invalid') !== 'true') return;
    form.elements.distanceKm.removeAttribute('aria-invalid');
    form.querySelector('.form-message').textContent = '';
  });
  dialog.addEventListener('cancel', event => {
    if (form.dataset.busy) event.preventDefault();
  });
  return () => {
    window.removeEventListener('offline', updateConnection);
    window.removeEventListener('online', updateConnection);
    if (dialog.open) dialog.close();
  };
}

function mountRideDock(root) {
  const dock = root.querySelector('[data-ride-dock]');
  const primary = root.querySelector('[data-show-return-pass], [data-finish-ride]');
  const compact = matchMedia('(max-width: 39rem)');
  const pageStyle = document.documentElement.style;
  function reserveSpace() {
    if (dock.hidden) pageStyle.removeProperty('--ride-dock-height');
    else pageStyle.setProperty('--ride-dock-height', dock.offsetHeight + 'px');
  }
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(reserveSpace) : null;
  resize?.observe(dock);
  function sync() {
    const visible = compact.matches && primary.getBoundingClientRect().bottom <= 0;
    if (dock.hidden === !visible) return;
    if (!visible && dock.contains(document.activeElement)) primary.focus({ preventScroll: true });
    dock.hidden = !visible;
    reserveSpace();
  }
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync, { passive: true });
  sync();
  dock.querySelector('button').addEventListener('click', () => primary.click());
  const label = dock.querySelector('span');
  const time = dock.querySelector('strong');
  return {
    tick(phase, caption, value) {
      if (dock.dataset.phase !== phase) dock.dataset.phase = phase;
      if (label.textContent !== caption) label.textContent = caption;
      if (time.textContent !== value) time.textContent = value;
    },
    dispose() {
      resize?.disconnect();
      pageStyle.removeProperty('--ride-dock-height');
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    },
  };
}

export function mountRideTimer(root, booking) {
  const counter = root.querySelector('[data-ride-start]');
  if (!counter) return () => {};
  const start = Number(counter.dataset.rideStart);
  const end = Number(counter.dataset.rideEnd);
  const tariff = root.querySelector('[data-ride-phase]');
  const tariffCounter = tariff.querySelector('[data-ride-tariff-time]');
  const title = tariff.querySelector('[data-ride-tariff-title]');
  const status = tariff.querySelector('[data-ride-deadline]');
  const gauge = tariff.querySelector('.ride-tariff-gauge');
  const duration = Math.max(1, end - start);
  const deadline = formatDateTime(end);
  const disposeReturnMap = mountReturnMap(root);
  const disposeFinishRide = mountFinishRide(root);
  const returnPass = root.querySelector('[data-ride-return-pass]');
  const returnDialog = returnPass && connectBookingPass(returnPass, booking, stationById(booking.stationId), true);
  const returnStation = stationById(root.querySelector('[data-ride-return]')?.dataset.rideReturn);
  const disposeDistance = returnStation && mountReturnDistance(root, returnStation);
  const extension = mountRideExtension(root);
  const dock = mountRideDock(root);
  const display = mountRideDisplay(root, tick);
  const reminders = mountRideReminders(root, booking, tick);
  function tick() {
    const now = Date.now();
    extension?.tick(now);
    const label = elapsedLabel(start, now);
    if (counter.textContent !== label) counter.textContent = label;
    const { phase, seconds, remaining } = tariffClock(end, now);
    const tariffLabel = clockLabel(seconds);
    const caption = tariffTitle(phase, Boolean(returnPass));
    dock.tick(phase, caption, tariffLabel);
    if (tariffCounter.textContent !== tariffLabel) {
      tariffCounter.textContent = tariffLabel;
      gauge.style.setProperty('--tariff-angle', gaugeAngle(remaining, duration));
    }
    if (tariff.dataset.ridePhase !== phase) {
      tariff.dataset.ridePhase = phase;
      title.textContent = caption;
      status.textContent = tariffStatus(phase, deadline, Boolean(returnPass));
    }
    display.tick(phase, { caption, clock: tariffLabel, deadline: status.textContent, elapsed: label });
    reminders.tick(phase);
  }
  tick();
  const timer = setInterval(tick, 250);
  return () => {
    clearInterval(timer);
    disposeReturnMap();
    disposeFinishRide?.();
    if (returnDialog?.open) returnDialog.close();
    disposeDistance?.();
    extension?.dispose();
    dock.dispose();
    reminders.dispose();
    display.dispose();
  };
}
