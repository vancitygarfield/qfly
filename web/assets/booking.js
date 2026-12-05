import { api } from './api.js';
import { staffBikePath } from './fleet-status.js';
import { activeQrRide, bikeById, bookingBikeSwap, bookingGroupLimit, bookingLabels, bookingState, canReschedule, dateKey, formatDate, formatDateTime, formatFullDate, formatSlot, formatTime, formatTripDistance, hasTripDistance, money, openingHours, pickupOpensAt, stationById, stations, types } from './rentals.js';
import { bikeOptions, bikeType, hourOptions, mountRentalPeriod, options, rentalHours, tariffCards } from './rental-fields.js';
import { bikeStudioPoster, escapeHtml, icon } from './views.js';
import { animateUpdate } from './motion.js';
import { renderSVG } from './uqr.js';
import { trackingCard } from './ride-tracking.js';
import { bookingCalendar } from './booking-calendar.js';
import { bookingStatusPanel } from './booking-status.js';
import { reportBikePath } from './bike-report-data.js';
import { mountReschedule, rescheduleDialog } from './booking-reschedule.js';
import { staffMileageView } from './staff-mileage.js';
import { bookingPassDialog, connectBookingPass } from './booking-pass.js';
import { cancellationTrigger } from './booking-cancellation.js';
import { stationMeeting } from './station-meeting.js';
import { alternativeDetails, stationAlternatives, stockAt } from './station-alternatives.js';
import { stationDirections } from './station-links.js';
import { renterContactPanel } from './staff-renter-contact.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';
import { offlineRidePanel } from './offline-ride.js';
import { bookingOptionsView, mountBookingOptions } from './booking-options.js';
import { bookingDayPickerView, mountBookingDayPicker } from './booking-day-picker.js';
import { groupPath, quantityOf } from './booking-group-data.js';
import { bookingBikeSwapView } from './booking-bike-swap.js';
import { mountStaffFrameCheck, staffFrameCheck } from './staff-frame-check.js';
import { readDraft, saveDraft } from './booking-session.js';
import { bookingDaylight } from './daylight.js';

export function bookingForm(params, user, notice) {
  const repeat = params.get('repeat') === '1';
  const saved = repeat ? {} : readDraft();
  const requested = bikeById(params.get('bike'));
  const stationId = params.get('station') ?? saved.stationId;
  const originalStation = stations.find(({ id }) => id === stationId);
  const originalType = params.get('type');
  const bike = repeat && (requested?.station.id !== stationId || requested?.type !== originalType) ? null : requested;
  const station = bike?.station ?? originalStation ?? stations[0];
  const type = bike?.type ?? bikeType(params.get('type') ?? saved.type);
  const hours = rentalHours(params.get('hours') ?? saved.hours);
  const quantity = quantityOf(params.get('quantity') ?? saved.quantity, bookingGroupLimit);
  const startsAt = Number(params.get('start') ?? saved.startsAt);
  const repeatNotice = repeat && !originalStation && stationId ? 'Прежняя станция недоступна. Выберите другую станцию.'
    : repeat && params.has('bike') && !bike ? 'Прежний велосипед недоступен на этой станции. Можно подобрать другой.' : '';
  return `<section class="container page schedule-page">
    <a class="ride-back back-link" href="${bike ? '/booking/new?bike=' + encodeURIComponent(bike.id) : '/booking/new'}">${icon('arrow')} ${bike ? 'К старту сейчас' : 'К сканированию QR'}</a>
    <h1>${repeat ? 'Повторить бронь' : 'Забронировать на время'}</h1>
    ${notice ? `<p class="ops-notice" role="status">${escapeHtml(notice)}</p>` : ''}
    ${repeatNotice ? `<p class="schedule-repeat-notice" role="status">${icon('alert')} ${repeatNotice}</p>` : ''}
    <form id="booking-form" class="booking-layout" data-action="reserve" data-start="${startsAt}"${repeat ? ' data-choose-time' : ''}>
      <div class="schedule-sections">
      <section class="card form-card form-grid" aria-labelledby="schedule-bike-title">
        <header class="schedule-section-title"><span class="feature-icon">${icon('bike')}</span><h2 id="schedule-bike-title">Станция и велосипед</h2></header>
        ${bike ? `<div class="rental-bike"><span class="feature-icon">${icon(types[type].icon)}</span>
          <div><h3>${escapeHtml(types[type].name)}</h3><p>${escapeHtml(station.name)} · ${escapeHtml(bike.id.toUpperCase())}</p></div></div>
          <input type="hidden" name="stationId" value="${station.id}">
          <input type="hidden" name="type" value="${type}">
          <input type="hidden" name="bikeId" value="${bike.id}">` : `
          <div class="split-fields">
            <label>Станция<select name="stationId">${options(stations.map(({ id, name }) => [id, name]), station.id)}</select></label>
            <label>Тип велосипеда<select name="type">${options(bikeOptions(), type)}</select></label>
          </div>`}
        ${!bike && bookingGroupLimit > 1 ? `<div class="booking-quantity">
          <label for="booking-quantity">Велосипедов</label>
          <select name="quantity" id="booking-quantity">${options(Array.from({ length: bookingGroupLimit }, (_, index) => [index + 1, String(index + 1)]), quantity)}</select>
          <small data-group-price-note hidden>Тариф указан за один велосипед.</small>
        </div>` : ''}
        ${tariffCards(type, hours)}
      </section>
      <section class="card form-card form-grid" aria-labelledby="schedule-time-title">
        <header class="schedule-section-title"><span class="feature-icon">${icon('calendar')}</span><h2 id="schedule-time-title">Время выдачи</h2></header>
        ${bookingDayPickerView()}
        <div class="split-fields schedule-time-fields">
          <div><label for="schedule-start">Начало</label><select id="schedule-start" name="startsAt" required></select></div>
          <details class="schedule-all-days"><summary>Все даты <i class="history-chevron" aria-hidden="true"></i></summary>
            <label for="schedule-date">Дата</label><select id="schedule-date" name="date" required></select></details>
        </div>
        <div class="schedule-timing">
          <small>${icon('clock')} ${openingHours} · время Астаны</small>
          <div class="schedule-stock" data-stock-state="pending">
            <span role="status" data-booking-availability>Проверяем наличие…</span>
            <button type="button" data-retry-availability hidden>${icon('refresh')} Проверить ещё раз</button>
          </div>
          <section class="schedule-alternatives" aria-labelledby="same-time-title" hidden>
            <h2 id="same-time-title">Можно поехать в это же время</h2>
            <ul class="station-alternatives"></ul>
          </section>
          ${bookingOptionsView()}
        </div>
      </section>
      </div>
      <aside class="card booking-summary" id="booking-summary" aria-label="Итог брони">
        <div class="summary-heading"><div>
          <h2 data-booking-station tabindex="-1"></h2><p data-booking-type></p>
        </div></div>
        <div class="summary-bike-preview" data-summary-bike="${escapeHtml(type)}">${bikeStudioPoster(type)}</div>
        <div class="summary-itinerary">
          <p class="summary-window">${icon('calendar')} <span data-booking-day></span></p>
          <dl class="summary-times" data-booking-times hidden>
            <div><dt>Получить</dt><dd><time data-booking-pickup></time></dd></div>
            <div><dt>Вернуть до</dt><dd><time data-booking-return></time></dd></div>
          </dl>
          <p class="summary-sun" data-booking-sun hidden>${icon('sun')} <span></span></p>
          <div class="summary-address"><div>
            <p data-booking-address></p><p>Выдача по QR-билету. Возврат на эту же станцию.</p>
          </div><a class="summary-directions" data-booking-directions data-nav-station="${escapeHtml(station.id)}" aria-haspopup="dialog"
            href="${escapeHtml(stationDirections(station, 'walking'))}" target="_blank" rel="noopener noreferrer">${icon('route')} Как добраться</a></div>
        </div>
        <div class="summary-price"><div><span data-booking-total-label>Итого за прокат</span><small data-booking-breakdown hidden></small></div>
          <strong class="summary-total" data-booking-total></strong></div>
        <button type="submit" class="button button-primary" disabled>${user ? 'Подтвердить бронь' : 'Войти для брони'} ${icon('arrow')}</button>
        <p class="form-message" role="status" tabindex="-1"></p>
        <button type="submit" name="intent" value="checkgroup" class="button button-outline" data-group-retry hidden>${icon('refresh')} Проверить сохранение</button>
      </aside>
      <aside class="schedule-dock" aria-label="Переход к подтверждению" data-schedule-dock hidden><strong></strong>
        <button type="button" class="button button-primary" aria-controls="booking-summary">К подтверждению ${icon('arrow')}</button></aside>
    </form>
  </section>`;
}

function mountScheduleDock(form, submit) {
  const dock = form.querySelector('[data-schedule-dock]');
  const button = dock.querySelector('button');
  const price = dock.querySelector('strong');
  const mobile = matchMedia('(max-width: 46rem)');
  const summary = form.querySelector('#booking-summary');

  function sync() {
    const visible = mobile.matches && !submit.disabled && submit.getBoundingClientRect().top > window.innerHeight;
    if (dock.hidden === !visible) return;
    if (!visible && dock.contains(document.activeElement)) (submit.disabled ? summary.querySelector('h2') : submit).focus({ preventScroll: true });
    dock.hidden = !visible;
  }

  function jump() {
    submit.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  button.addEventListener('click', jump);
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync, { passive: true });
  return {
    update(total) { price.textContent = total; sync(); },
    dispose() {
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    },
  };
}
export function readBookingForm(form) {
  const { stationId, type, startsAt, hours, bikeId, quantity } = Object.fromEntries(new FormData(form));
  const count = bikeId ? 1 : quantityOf(quantity, bookingGroupLimit);
  return { stationId, type, hours: Number(hours), ...(bikeId ? { bikeId } : {}),
    ...(count > 1 ? { quantity: count } : {}),
    startsAt: Number(startsAt) };
}
async function availabilityAt({ stationId, type, startsAt, hours, bikeId }) {
  const { counts, bikeAvailable, pauses } = await api.availability(startsAt, hours, bikeId);
  const remaining = bikeId ? bikeAvailable : stockAt(counts, stationId, type);
  if (bikeId ? typeof remaining !== 'boolean' : remaining == null) {
    throw Error('Не удалось узнать наличие велосипедов.');
  }
  const pause = stationPause(stationById(stationId), pauses, startsAt);
  return { remaining: pause ? (bikeId ? false : 0) : remaining, counts, pause };
}
export function mountBooking(root, href) {
  const form = root.querySelector('#booking-form');
  if (!form) return;
  const period = mountRentalPeriod(form, Number(form.dataset.start), { chooseTime: form.hasAttribute('data-choose-time') });
  const syncDays = mountBookingDayPicker(form);
  const status = root.querySelector('[data-booking-availability]');
  const retry = form.querySelector('[data-retry-availability]');
  const total = root.querySelector('[data-booking-total]');
  const poster = form.querySelector('[data-summary-bike]');
  const totalLabel = root.querySelector('[data-booking-total-label]');
  const duration = new Map(hourOptions());
  const breakdown = form.querySelector('[data-booking-breakdown]');
  const bookedDay = form.querySelector('[data-booking-day]');
  const times = form.querySelector('[data-booking-times]');
  const pickup = times.querySelector('[data-booking-pickup]');
  const returns = times.querySelector('[data-booking-return]');
  const sun = form.querySelector('[data-booking-sun]');
  const sunText = sun.querySelector('span');
  const address = form.querySelector('[data-booking-address]');
  const directions = form.querySelector('[data-booking-directions]');
  const priceNote = form.querySelector('[data-group-price-note]');
  const groupRetry = form.querySelector('[data-group-retry]');
  const submit = form.querySelector('button[type=submit]');
  const dock = mountScheduleDock(form, submit);
  const alternatives = form.querySelector('.schedule-alternatives');
  const alternativesList = alternatives.querySelector('ul');
  const finder = mountBookingOptions(form, href, (stationId, time) => {
    groupRetry.hidden = true;
    form.elements.stationId.value = stationId;
    period.selectStart(time);
    form.elements.startsAt.focus({ preventScroll: true });
    void refresh();
  });
  let selection;
  let revision = 0;
  function showAvailability(state, message) {
    status.parentElement.dataset.stockState = state;
    status.textContent = message;
    retry.hidden = state !== 'error';
  }
  function showAlternatives(data, counts) {
    const choicesAtTime = stationAlternatives(counts, data, 2);
    alternatives.hidden = !choicesAtTime.length;
    alternativesList.innerHTML = choicesAtTime.map(choice => {
      const details = alternativeDetails(choice, data.hours, data.quantity);
      if (data.bikeId) {
        const query = new URLSearchParams({ mode: 'schedule', station: choice.stationId, type: choice.type,
          hours: data.hours, start: data.startsAt });
        return `<li><a href="${escapeHtml(href('/booking/new?' + query))}">${details}</a></li>`;
      }
      return `<li><button type="button" data-choice-station="${escapeHtml(choice.stationId)}"
        data-choice-type="${escapeHtml(choice.type)}">${details}</button></li>`;
    }).join('');
  }
  async function refresh() {
    const token = ++revision;
    const data = { ...readBookingForm(form), ...period.read() };
    const quantity = data.quantity ?? 1;
    selection = data;
    alternatives.hidden = true;
    syncDays();
    finder.sync(data);
    saveDraft(data);
    const station = stationById(data.stationId);
    root.querySelector('[data-booking-station]').textContent = station.name;
    root.querySelector('[data-booking-type]').textContent = types[data.type].name + (data.bikeId ? ' · ' + data.bikeId.toUpperCase() : '');
    if (poster.dataset.summaryBike !== data.type) {
      poster.dataset.summaryBike = data.type;
      poster.innerHTML = bikeStudioPoster(data.type);
    }
    for (const price of form.querySelectorAll('[data-tariff-price]')) {
      price.textContent = money(types[data.type].price * Number(price.dataset.tariffPrice));
    }
    times.hidden = !data.startsAt;
    bookedDay.textContent = data.startsAt ? formatDate(data.startsAt) + ' · время Астаны' : 'Время ещё не выбрано';
    const end = data.startsAt + data.hours * 3_600_000;
    if (data.startsAt) {
      const nextDay = dateKey(data.startsAt) !== dateKey(end);
      pickup.dateTime = new Date(data.startsAt).toISOString();
      pickup.textContent = formatTime(data.startsAt);
      returns.dateTime = new Date(end).toISOString();
      returns.textContent = formatTime(end) + (nextDay ? ' · ' + formatDate(end) : '');
    }
    const light = bookingDaylight(station, data.startsAt, end);
    sun.hidden = !light;
    sun.toggleAttribute('data-night-ride', Boolean(light?.title));
    sunText.textContent = light ? [light.title, light.text].filter(Boolean).join(' · ') : '';
    address.textContent = station.area || station.name;
    directions.dataset.navStation = station.id;
    directions.href = stationDirections(station, 'walking');
    const previousTotal = total.textContent;
    const unitPrice = types[data.type].price * data.hours;
    total.textContent = money(unitPrice * quantity);
    totalLabel.textContent = quantity > 1 ? 'Итого за ' + quantity + ' велосипеда' : 'Итого за прокат';
    breakdown.hidden = quantity === 1;
    breakdown.textContent = quantity > 1 ? quantity + ' × ' + money(unitPrice) + ' за ' + duration.get(data.hours) : '';
    if (priceNote) priceNote.hidden = quantity === 1;
    if (previousTotal && previousTotal !== total.textContent) animateUpdate(total);
    submit.disabled = true;
    dock.update(total.textContent);
    if (!data.startsAt) {
      showAvailability('idle', form.elements.date.length ? 'Выберите время начала.' : 'На этот тариф нет свободного времени.');
      finder.suggest();
      return;
    }
    showAvailability('pending', 'Проверяем наличие…');
    try {
      const { remaining, counts, pause } = await availabilityAt(data);
      if (token !== revision || !form.isConnected) return;
      const sufficient = data.bikeId ? remaining : remaining >= quantity;
      const message = pause ? pauseMessage(pause) : data.bikeId
        ? (remaining ? 'Этот велосипед свободен' : 'Этот велосипед занят')
        : (remaining ? (sufficient ? 'Свободно на это время · ' + remaining : 'Свободно ' + remaining + ' из ' + quantity + ' нужных') : 'На это время свободных велосипедов нет');
      showAvailability(sufficient ? 'available' : 'unavailable', message);
      submit.disabled = !sufficient || Boolean(form.dataset.busy);
      dock.update(total.textContent);
      if (!sufficient) {
        showAlternatives(data, counts);
        finder.suggest();
      }
    } catch (error) {
      if (token === revision && form.isConnected) showAvailability('error', error.message);
    }
  }
  alternativesList.addEventListener('click', event => {
    const button = event.target.closest('[data-choice-station]');
    if (!button || form.dataset.busy) return;
    groupRetry.hidden = true;
    const { stationId, type, startsAt } = form.elements;
    if (selection.startsAt <= Date.now()) {
      startsAt.focus();
      void refresh();
      return;
    }
    const field = stationId.value !== button.dataset.choiceStation ? stationId : type;
    stationId.value = button.dataset.choiceStation;
    type.value = button.dataset.choiceType;
    field.focus({ preventScroll: true });
    void refresh();
  });
  form.addEventListener('change', event => {
    if (!event.target.matches('[data-option-scope]')) {
      groupRetry.hidden = true;
      void refresh();
    }
  });
  retry.addEventListener('click', () => {
    form.elements.startsAt.focus();
    void refresh();
  });
  form.addEventListener('velostation:refresh', refresh);
  void refresh();
  return () => { dock.dispose(); finder.dispose(); };
}
function stateBadge(status) {
  return `<span class="badge ${status}">${bookingLabels[status]}</span>`;
}
const code = (booking) => booking.id.slice(0, 8).toUpperCase();
export function repeatBookingLink({ stationId, type, hours, bikeId }, href = path => path) {
  const query = new URLSearchParams({ repeat: '1', station: stationId, type, hours });
  if (bikeId) query.set('bike', bikeId);
  return `<a class="button button-outline" href="${escapeHtml(href('/booking/new?' + query))}">Повторить бронь</a>`;
}
function returnedInterval({ pickedUpAt, returnedAt }) {
  const issued = Number.isFinite(pickedUpAt);
  const returned = Number.isFinite(returnedAt);
  if (issued && returned && pickedUpAt <= returnedAt) {
    const sameDay = dateKey(pickedUpAt) === dateKey(returnedAt);
    return formatDateTime(pickedUpAt) + (sameDay ? '–' + formatTime(returnedAt) : ' — ' + formatDateTime(returnedAt));
  }
  if (returned) return 'Возврат · ' + formatDateTime(returnedAt);
  if (issued) return 'Выдача · ' + formatDateTime(pickedUpAt);
  return 'Время поездки не записано';
}

export const currentRideAction = booking => activeQrRide(booking) ? 'Вернуться к поездке' : 'Детали проката';
const deadlineLabel = (qr, late) => qr ? (late ? 'Тариф закончился' : 'Тариф до') : (late ? 'Возврат просрочен' : 'Вернуть до');
export function rentalDeadline(booking) {
  const end = booking.endsAt;
  const late = end <= Date.now();
  const qr = activeQrRide(booking);
  return `<span class="account-deadline${late ? ' is-late' : ''}" data-rental-due="${end}"${qr ? ' data-qr-ride' : ''}>
    ${icon('clock')} <span data-deadline-label>${deadlineLabel(qr, late)}</span>
    <time datetime="${new Date(end).toISOString()}"><b>${formatTime(end)}</b> · ${formatDate(end)}</time></span>`;
}
export function mountRentalDeadlines(root) {
  const deadlines = Array.from(root.querySelectorAll('[data-rental-due]'));
  if (!deadlines.length) return;
  let timer;
  function sync() {
    clearTimeout(timer);
    const now = Date.now();
    let next = Infinity;
    for (const node of deadlines) {
      const end = Number(node.dataset.rentalDue);
      if (end > now) next = Math.min(next, end);
      const late = end <= now;
      if (node.classList.contains('is-late') === late) continue;
      node.classList.toggle('is-late', late);
      node.querySelector('[data-deadline-label]').textContent = deadlineLabel(node.hasAttribute('data-qr-ride'), late);
    }
    if (Number.isFinite(next)) timer = setTimeout(sync, Math.min(next - now, 2_147_483_647));
  }
  sync();
  document.addEventListener('visibilitychange', sync);
  return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', sync); };
}
export function bookingRows(bookings, actions = () => '', href = path => path) {
  return `<ul class="record-list">${bookings.map(booking => {
    const state = bookingState(booking);
    const result = state === 'returned';
    const url = escapeHtml(href('/booking/' + encodeURIComponent(booking.id)));
    const archived = !['booked', 'picked_up'].includes(state);
    const planned = formatSlot(booking.startsAt, booking.endsAt, { includeYear: archived });
    return `<li class="card booking-row" data-booking-row="${escapeHtml(booking.id)}">
      <div class="booking-row-head"><h3><a href="${url}">${escapeHtml(stationById(booking.stationId).name)}</a></h3>${stateBadge(state)}</div>
      ${state === 'picked_up' ? rentalDeadline(booking) : `<p class="booking-row-slot">${icon('clock')} ${result ? returnedInterval(booking) : planned}</p>`}
      <p class="muted booking-row-facts">${result && hasTripDistance(booking.distanceMeters) ? `<strong>${icon('route')} ${formatTripDistance(booking.distanceMeters)}</strong> ` : ''}<span>${escapeHtml(types[booking.type].name)} · ${money(booking.total)} · № ${code(booking)}</span></p>
      <div class="record-actions">
        ${state === 'booked' ? `<a class="button button-dark" href="${url}">${icon('scan')} Билет с QR</a>` : ''}
        ${state === 'picked_up' ? `<a class="button button-dark" href="${url}">${icon('bike')} ${currentRideAction(booking)}</a>` : ''}
        ${result ? `<a class="button button-dark" href="${url}">Итоги поездки ${icon('arrow')}</a>` : ''}
        ${actions(booking, href)}
        ${booking.groupId ? `<a class="button button-outline" href="${escapeHtml(href(groupPath(booking.groupId)))}">К групповой брони</a>` : ''}
      </div>
    </li>`;
  }).join('')}</ul>`;
}
export function bookingAction(booking, action, label) {
  const submit = `<button class="button button-outline" type="submit">${label}</button>`;
  return `<form data-action="bookingAction">
    <input type="hidden" name="id" value="${escapeHtml(booking.id)}">
    <input type="hidden" name="operation" value="${action}">
    ${action === 'return' ? `<div class="return-fields">
      <label>Пробег, км<input name="distanceKm" inputmode="decimal" autocomplete="off" placeholder="Необязательно"></label>
      ${submit}
    </div>` : submit}
    <p class="form-message" role="status"></p>
  </form>`;
}
export function staffActions(booking, now = Date.now()) {
  const state = bookingState(booking, now);
  if (state === 'picked_up') return bookingAction(booking, 'return', 'Принять возврат');
  if (state !== 'booked') return '';
  const issue = pickupOpensAt(booking) <= now
    ? bookingAction(booking, 'pickup', 'Выдать велосипед') : '';
  return issue + cancellationTrigger(booking, 'Отменить', true);
}
function pickupPass(booking, station, url, demo) {
  const qr = renderSVG(url, { border: 4, pixelSize: 1 });
  return `<section class="pickup-pass" aria-labelledby="pickup-pass-title" data-ticket-url="${escapeHtml(url)}"${demo ? ' data-demo-pass' : ''}>
    <h2 id="pickup-pass-title">QR-код для выдачи</h2>
    <button class="pickup-trigger" type="button" data-enlarge-pass aria-haspopup="dialog" aria-controls="pickup-display" aria-label="Показать крупно">
      <span class="pickup-qr" aria-hidden="true">${qr}</span>
      <span class="pickup-expand">${icon('scan')} Показать крупно</span>
    </button>
    <button class="button button-outline pickup-download" type="button" data-save-pickup>${icon('download')} Скачать QR-билет</button>
    <small>Можно показать без интернета</small>
    <p class="pickup-save-status" role="status" data-pickup-save-status></p>
    ${demo ? '<small>Демо-бронь хранится только в этом браузере.</small>' : ''}
    ${bookingPassDialog(booking, station)}
  </section>`;
}
const handoverLabels = { ...bookingLabels, later: 'Ожидает выдачи', ready: 'Можно выдать', overdue: 'Возврат просрочен',
  cancelled: 'Бронь отменена', expired: 'Срок брони истёк' };
function handoverPhase(booking, now) {
  const state = bookingState(booking, now);
  if (state === 'booked') return pickupOpensAt(booking) > now ? 'later' : 'ready';
  return state === 'picked_up' && booking.endsAt <= now ? 'overdue' : state;
}
function handoverTime(time) {
  return `<time datetime="${new Date(time).toISOString()}"><b>${formatTime(time)}</b><small>${formatFullDate(time)}</small></time>`;
}
function handoverActions(booking, phase, now) {
  const actions = staffActions(booking, now);
  if (!actions) return '';
  return `${phase === 'later' ? `<p>${icon('clock')} Выдача откроется ${formatDateTime(pickupOpensAt(booking))}.</p>` : ''}
    <div class="record-actions">${actions}</div>`;
}
function staffBookingDetail(booking, origin, notice, mileageHistory) {
  const { bikeId, stationId, type, startsAt, endsAt, pickedUpAt, returnedAt } = booking;
  const now = Date.now();
  const state = bookingState(booking, now);
  const phase = handoverPhase(booking, now);
  const lateReturn = Number.isFinite(returnedAt) && returnedAt > endsAt;
  const backLabels = { '/staff/history': 'К истории аренды', '/staff/scan': 'К сканеру', '/staff/plan': 'К плану смены', '/staff/stats': 'К статистике проката' };
  const station = stationById(stationId);
  const issued = Number.isFinite(pickedUpAt);
  const returned = Number.isFinite(returnedAt);
  return `<section class="container page staff-booking" data-handover-phase="${phase}">
    <a class="back-link ride-back" href="${escapeHtml(origin || '/staff')}"${origin ? ' data-staff-back' : ''}>${icon('arrow')} ${backLabels[origin?.split('?')[0]] ?? 'К обзору смены'}</a>
    <header class="pass-heading"><h1 tabindex="-1">Бронь № ${code(booking)}</h1>
      <span class="badge ${phase}" data-handover-status role="status">${handoverLabels[phase]}</span></header>
    ${state === 'booked' || state === 'picked_up' ? bookingStatusPanel() : ''}
    ${notice ? `<p class="ops-notice" tabindex="-1" data-handover-notice role="status">${icon('check')} ${escapeHtml(notice)}</p>` : ''}
    <section class="card handover-card" aria-labelledby="handover-bike">
      <header class="handover-bike"><span class="handover-icon">${icon(types[type]?.icon || 'bike')}</span>
        <div><h2 id="handover-bike">${escapeHtml(bikeId.toUpperCase())}</h2><p>${escapeHtml(types[type]?.name ?? type)} · ${booking.hours} ч · ${money(booking.total)}</p></div></header>
      <div class="handover-place">${icon('pin')} <div><strong>${escapeHtml(station?.name ?? stationId)}</strong>${station?.area ? `<small>${escapeHtml(station.area)}</small>` : ''}</div></div>
      <div class="handover-times"><section><h3>По брони</h3><dl>
        <div><dt>Начало</dt><dd>${handoverTime(startsAt)}</dd></div>
        <div><dt>Вернуть до</dt><dd data-handover-due${phase === 'overdue' ? ' class="late-time"' : ''}>${handoverTime(endsAt)}</dd></div></dl></section>
        <section><h3>Фактически</h3><dl>
        <div><dt>Выдача</dt><dd data-issued>${issued ? handoverTime(pickedUpAt) : state === 'booked' ? 'Ожидается' : 'Нет отметки'}</dd></div>
        <div><dt>Возврат</dt><dd${lateReturn ? ' class="late-time"' : ''}>${returned ? handoverTime(returnedAt) : state === 'picked_up' ? 'Ещё в прокате' : state === 'returned' ? 'Нет отметки' : '—'}
        ${lateReturn ? '<small>Позже срока</small>' : ''}</dd></div></dl></section></div>
      ${state === 'returned' ? staffMileageView(booking, mileageHistory) : ''}
      ${state === 'booked' || state === 'picked_up' ? staffFrameCheck(bikeId) : ''}
      <div class="handover-actions">${handoverActions(booking, phase, now)}</div>
      ${bookingBikeSwap ? bookingBikeSwapView(booking, state === 'booked') : ''}
      ${renterContactPanel(booking.id)}
      <nav class="handover-links" aria-label="Сведения о велосипеде">
        <a href="${escapeHtml(staffBikePath(bikeId))}">${icon('bike')} Карточка велосипеда</a>
        <a href="/staff/history?${new URLSearchParams({ bike: bikeId })}">${icon('history')} История этого велосипеда</a></nav>
    </section>
    ${state === 'picked_up' ? trackingCard(booking) : ''}
  </section>`;
}

export function mountStaffBooking(root, booking) {
  const card = root.querySelector('[data-handover-phase]');
  if (!card || !['booked','picked_up'].includes(booking.status)) return () => {};
  const frame = mountStaffFrameCheck(card, booking.bikeId);
  let timer;
  function sync() {
    clearTimeout(timer);
    const now = Date.now();
    const phase = handoverPhase(booking, now);
    if (phase !== card.dataset.handoverPhase) {
      const actions = card.querySelector('.handover-actions');
      if (actions.querySelector('form[data-busy]')) {
        timer = setTimeout(sync, 1000);
        return;
      }
      card.dataset.handoverPhase = phase;
      const badge = card.querySelector('[data-handover-status]');
      badge.className = 'badge ' + phase;
      badge.textContent = handoverLabels[phase];
      card.querySelector('[data-handover-due]').classList.toggle('late-time', phase === 'overdue');
      if (booking.status === 'booked') {
        const focused = actions.contains(document.activeElement);
        actions.innerHTML = handoverActions(booking, phase, now);
        if (phase === 'expired') {
          card.querySelector('[data-issued]').textContent = 'Нет отметки';
          card.querySelector('[data-bike-swap-open]')?.remove();
        }
        if (focused) (actions.querySelector('button') ?? card.querySelector('h1')).focus({ preventScroll: true });
      }
      frame?.sync(phase);
    }
    const next = phase === 'later' ? pickupOpensAt(booking) : booking.endsAt;
    if (next > now) timer = setTimeout(sync, Math.min(next - now, 2_147_483_647));
  }
  sync();
  document.addEventListener('visibilitychange', sync);
  return () => { frame?.dispose(); clearTimeout(timer); document.removeEventListener('visibilitychange', sync); };
}

const customerPhases = { ...handoverLabels, ready: 'Можно забирать' };
function ticketInstruction(booking, phase) {
  if (phase === 'cancelled') return '<p>Можно забронировать такой же велосипед на другое время.</p>';
  if (phase === 'expired') return '<p>Время выдачи закончилось. Выберите новое время для поездки.</p>';
  const returning = phase === 'picked_up' || phase === 'overdue';
  const label = returning ? 'Вернуть до' : phase === 'later' ? 'Начало выдачи' : 'Забрать до';
  const time = phase === 'later' ? pickupOpensAt(booking) : booking.endsAt;
  const pickupLimit = phase === 'later' && (dateKey(booking.endsAt) === dateKey(time)
    ? formatTime(booking.endsAt) : formatDateTime(booking.endsAt));
  return `<div><span>${icon('clock')} ${label}</span>${handoverTime(time)}</div>
    ${pickupLimit ? `<p class="ticket-pickup-limit">Забрать можно до <strong>${pickupLimit}</strong>.</p>` : ''}
    <p>${returning ? 'Передайте велосипед сотруднику на станции.' : 'Покажите QR-код сотруднику на станции.'}</p>`;
}
export function mountPickupPass(root, booking) {
  const ticket = root.querySelector('[data-ticket-phase]');
  if (!ticket) return;
  mountReschedule(ticket, booking);
  const reschedule = ticket.querySelector('[data-reschedule-dialog]');
  const rescheduleTrigger = ticket.querySelector('[data-reschedule-open]');
  const pass = ticket.querySelector('.pickup-pass');
  const dialog = pass && connectBookingPass(pass, booking, stationById(booking.stationId));
  if (!['booked', 'picked_up'].includes(booking.status)) return;
  let timer;
  function sync() {
    clearTimeout(timer);
    const now = Date.now();
    const phase = handoverPhase(booking, now);
    const cancel = ticket.querySelector('[data-cancel-booking]');
    const calendar = ticket.querySelector('[data-booking-calendar]');
    let restoreFocus = false;
    if (phase !== ticket.dataset.ticketPhase) {
      if (phase === 'expired' && pass) {
        restoreFocus = pass.contains(document.activeElement);
        if (dialog.open) dialog.close();
        pass.remove();
        ticket.querySelector('.receipt-body').classList.remove('with-pass');
        ticket.querySelector('.receipt > .station-meeting')?.remove();
        const directions = ticket.querySelector('[data-ticket-directions]');
        restoreFocus ||= directions === document.activeElement;
        directions?.remove();
      }
      ticket.dataset.ticketPhase = phase;
      const badge = ticket.querySelector('[data-ticket-status]');
      badge.className = 'badge ' + phase;
      badge.textContent = customerPhases[phase];
      ticket.querySelector('.ticket-instruction').innerHTML = ticketInstruction(booking, phase);
    }
    if (calendar && now >= booking.startsAt) {
      restoreFocus ||= calendar.contains(document.activeElement);
      calendar.remove();
    }
    if (reschedule?.isConnected && !canReschedule(booking, now) && !reschedule.querySelector('form[data-busy]')) {
      restoreFocus ||= reschedule.open || rescheduleTrigger === document.activeElement;
      if (reschedule.open) reschedule.close();
      reschedule.remove();
      rescheduleTrigger.remove();
    }
    if (cancel && (phase === 'expired' || !booking.startsNow && now >= booking.startsAt)) {
      restoreFocus ||= cancel.contains(document.activeElement);
      cancel.remove();
    }
    if (restoreFocus) ticket.querySelector('h1').focus();
    const next = reschedule?.isConnected && !canReschedule(booking, now) ? now + 1000
      : [pickupOpensAt(booking), booking.startsAt, booking.endsAt].find(time => time > now);
    if (next) timer = setTimeout(sync, Math.min(next - now, 2_147_483_647));
  }
  sync();
  document.addEventListener('visibilitychange', sync);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', sync);
    if (dialog?.open) dialog.close();
  };
}

export function bookingDetail(booking, user, { url, demo, staffOrigin, notice, accountOrigin, mileageHistory }) {
  if (user.role === 'admin') return staffBookingDetail(booking, staffOrigin, notice, mileageHistory);
  const station = stationById(booking.stationId);
  const now = Date.now();
  const state = bookingState(booking, now);
  const phase = handoverPhase(booking, now);
  const showPass = state === 'booked';
  const canMove = canReschedule(booking, now);
  const canCancel = showPass && (booking.startsNow || booking.startsAt > now);
  const calendar = showPass && booking.startsAt > now ? bookingCalendar(booking, station, url, now) : '';
  const directions = showPass || state === 'picked_up' ? stationDirections(station, showPass ? 'walking' : 'bicycling') : '';
  const actions = (canMove ? `<button type="button" class="button button-dark" data-reschedule-open aria-haspopup="dialog">${icon('calendar')} Перенести бронь</button>` : '')
    + repeatBookingLink(booking) + (canCancel ? cancellationTrigger(booking, 'Отменить бронь') : '');
  return `<section class="container page pass-page" data-ticket-phase="${phase}">
    <a class="back-link ride-back" href="${escapeHtml(accountOrigin || (booking.groupId ? groupPath(booking.groupId) : '/account'))}"${accountOrigin ? ' data-account-back' : ''}>${icon('arrow')} ${accountOrigin ? 'К истории броней' : booking.groupId ? 'К групповой брони' : 'К моим броням'}</a>
    <header class="pass-heading"><h1 tabindex="-1">Бронь № ${code(booking)}</h1>
      <span class="badge ${phase}" data-ticket-status role="status">${customerPhases[phase]}</span></header>
    ${notice ? `<p class="ops-notice" tabindex="-1" data-reschedule-notice role="status">${icon('check')} ${escapeHtml(notice)}</p>` : ''}
    ${showPass || state === 'picked_up' ? bookingStatusPanel() : ''}
    <section class="card receipt">
      <header class="receipt-stop">
        <div class="receipt-place">${icon('pin')}<div>
          <p class="receipt-stop-label">${state === 'picked_up' ? 'Станция возврата' : 'Станция выдачи'}</p>
          <h2>${escapeHtml(station.name)}</h2>${station.area ? `<p>${escapeHtml(station.area)}</p>` : ''}</div></div>
        ${directions || station.active ? `<div class="receipt-stop-actions">
          ${directions ? `<a class="button button-primary ticket-directions" data-ticket-directions data-nav-station="${escapeHtml(station.id)}" data-nav-mode="${showPass ? 'walking' : 'bicycling'}" aria-haspopup="dialog" href="${escapeHtml(directions)}" target="_blank" rel="noopener noreferrer">${icon('route')} ${showPass ? 'Пешком до станции' : 'Маршрут до станции'}</a>` : ''}
          ${station.active ? `<a class="ticket-map" href="/stations?${new URLSearchParams({ station: station.id })}">${icon('map')} На карте</a>` : ''}</div>` : ''}
      </header>
      ${showPass || state === 'picked_up' ? stationMeeting(station) : ''}
      <div class="receipt-body${showPass ? ' with-pass' : ''}">
        <div class="ticket-plan">
          <div class="ticket-instruction">${ticketInstruction(booking, phase)}</div>
          ${calendar ? `<div class="ticket-calendar" data-booking-calendar>
            <a class="button button-outline" download="velostation-${code(booking)}.ics" href="${escapeHtml(calendar)}">${icon('calendar')} В календарь</a>
            <small>Напоминание за 15 минут до начала брони</small></div>` : ''}
        </div>
        ${showPass ? pickupPass(booking, station, url, demo) : ''}
        <div class="receipt-details">
          <dl><div><dt>Велосипед</dt><dd>${escapeHtml(types[booking.type].name)}<small>${escapeHtml(booking.bikeId.toUpperCase())}</small></dd></div>
          <div><dt>По брони</dt><dd>${formatSlot(booking.startsAt, booking.endsAt)}</dd></div>
          ${state === 'picked_up' && Number.isFinite(booking.pickedUpAt) ? `<div><dt>Выдан</dt><dd>${formatDateTime(booking.pickedUpAt)}</dd></div>` : ''}
          <div><dt>Тариф на ${booking.hours} ч</dt><dd>${money(booking.total)}</dd></div>
          ${state === 'returned' && booking.distanceMeters != null
            ? `<div><dt>Пробег</dt><dd>${formatTripDistance(booking.distanceMeters)}</dd></div>` : ''}</dl>
          ${actions ? `<div class="record-actions">${actions}</div>` : ''}
          ${state === 'picked_up' ? `<a class="bike-report-link" href="${escapeHtml(reportBikePath(booking.bikeId, booking.id))}">${icon('tool')} Сообщить о неисправности</a>` : ''}
        </div>
      </div>
    </section>
    ${canMove ? rescheduleDialog(booking) : ''}
    ${state === 'picked_up' ? offlineRidePanel() + trackingCard(booking) : ''}
  </section>`;
}
