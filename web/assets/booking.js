import { api } from './api.js';
import { bikeById, bookingLabels, bookingState, formatSlot, formatTripDistance, money, openingHours, stationById, stations, types } from './rentals.js';
import { bikeOptions, bikeType, mountRentalPeriod, options, rentalHours, tariffCards } from './rental-fields.js';
import { escapeHtml, icon, intro } from './views.js';
import { animateUpdate } from './motion.js';
import { renderSVG } from './uqr.js';

const draftKey = 'velostation-booking-draft';
export const bookingPath = /^\/booking\/([a-f0-9-]{36})$/;
export const clearDraft = () => sessionStorage.removeItem(draftKey);
const readDraft = () => JSON.parse(sessionStorage.getItem(draftKey)) ?? {};

export function bookingForm(params, user) {
  const repeat = params.get('repeat') === '1';
  const saved = repeat ? {} : readDraft();
  const bike = bikeById(params.get('bike'));
  const station = bike?.station ?? stations.find(({ id }) => id === (params.get('station') ?? saved.stationId)) ?? stations[0];
  const type = bike?.type ?? bikeType(params.get('type') ?? saved.type);
  const hours = rentalHours(params.get('hours') ?? saved.hours);
  const startsAt = Number(params.get('start') ?? saved.startsAt);
  return `<section class="container page">
    <a class="back-link" href="${bike ? '/booking/new?bike=' + bike.id : '/booking/new'}">${bike ? 'К старту сейчас' : 'К сканированию QR'}</a>
    ${intro(repeat ? 'Повторить бронь' : 'Забронировать на время', repeat
      ? 'Выберите время новой поездки.'
      : 'Выберите тариф и время, когда сможете забрать велосипед.')}
    <form id="booking-form" class="booking-layout" data-action="reserve" data-start="${startsAt}"${repeat ? ' data-choose-time' : ''}>
      <section class="card form-card form-grid">
        ${bike ? `<div class="rental-bike"><span class="feature-icon">${icon(types[type].icon)}</span>
          <div><h2>${escapeHtml(types[type].name)}</h2><p>${escapeHtml(station.name)} · ${bike.id.toUpperCase()}</p></div></div>
          <input type="hidden" name="stationId" value="${station.id}">
          <input type="hidden" name="type" value="${type}">
          <input type="hidden" name="bikeId" value="${bike.id}">` : `
          <div class="split-fields">
            <label>Станция<select name="stationId">${options(stations.map(({ id, name }) => [id, name]), station.id)}</select></label>
            <label>Тип велосипеда<select name="type">${options(bikeOptions(), type)}</select></label>
          </div>`}
        ${tariffCards(type, hours)}
        <div class="split-fields">
          <label>Дата<select name="date" required></select></label>
          <label>Начало<select name="startsAt" required></select></label>
        </div>
        <small class="muted">${openingHours} · время Астаны</small>
      </section>
      <aside class="card booking-summary">
        <div class="summary-heading"><span class="feature-icon">${icon('calendar')}</span><h2>Ваша поездка</h2></div>
        <div aria-live="polite">
          <div class="summary-trip"><p data-booking-station></p><p data-booking-slot></p></div>
          <div class="summary-price"><span>Стоимость проката</span><strong class="summary-total" data-booking-total></strong></div>
          <p class="summary-availability" data-booking-availability>Проверяем наличие…</p>
        </div>
        <button type="submit" class="button button-primary" disabled>${user ? 'Подтвердить бронь' : 'Войти и забронировать'}</button>
        <p class="form-message" role="status"></p>
      </aside>
    </form>
  </section>`;
}
export function readBookingForm(form) {
  const { stationId, type, startsAt, hours, bikeId } = Object.fromEntries(new FormData(form));
  return { stationId, type, hours: Number(hours), ...(bikeId ? { bikeId } : {}),
    startsAt: Number(startsAt) };
}
export function mountBooking(root) {
  const form = root.querySelector('#booking-form');
  if (!form) return;
  const readPeriod = mountRentalPeriod(form, Number(form.dataset.start), { chooseTime: form.hasAttribute('data-choose-time') });
  const status = root.querySelector('[data-booking-availability]');
  const total = root.querySelector('[data-booking-total]');
  const submit = form.querySelector('button[type=submit]');
  let revision = 0;
  async function refresh() {
    const token = ++revision;
    const period = readPeriod();
    const data = { ...readBookingForm(form), ...period };
    sessionStorage.setItem(draftKey, JSON.stringify(data));
    const station = stationById(data.stationId);
    root.querySelector('[data-booking-station]').textContent = station.name + ' · ' + types[data.type].name;
    for (const price of form.querySelectorAll('[data-tariff-price]')) {
      price.textContent = money(types[data.type].price * Number(price.dataset.tariffPrice));
    }
    root.querySelector('[data-booking-slot]').textContent = data.startsAt
      ? formatSlot(data.startsAt, data.startsAt + data.hours * 3_600_000) : '';
    const previousTotal = total.textContent;
    total.textContent = money(types[data.type].price * data.hours);
    if (previousTotal && previousTotal !== total.textContent) animateUpdate(total);
    submit.disabled = true;
    if (!data.startsAt) {
      status.textContent = 'Выберите время начала, чтобы проверить наличие.';
      return;
    }
    status.textContent = 'Проверяем наличие…';
    try {
      const { counts, bikeAvailable } = await api.availability(data.startsAt, data.hours, data.bikeId);
      if (token !== revision || !form.isConnected) return;
      const remaining = data.bikeId ? bikeAvailable : counts[data.stationId][data.type];
      status.textContent = data.bikeId
        ? (remaining ? 'Велосипед свободен на выбранное время.' : 'Этот велосипед занят на выбранное время.')
        : (remaining ? 'Доступно к бронированию: ' + remaining : 'На это время свободных велосипедов нет.');
      submit.disabled = !remaining || Boolean(form.dataset.busy);
    } catch (error) {
      if (token === revision && form.isConnected) status.textContent = error.message;
    }
  }
  form.addEventListener('change', refresh);
  form.addEventListener('velostation:refresh', refresh);
  void refresh();
}
function stateBadge(booking) {
  const status = bookingState(booking);
  return `<span class="badge ${status}">${bookingLabels[status]}</span>`;
}
const code = (booking) => booking.id.slice(0, 8).toUpperCase();
export function repeatBookingLink({ stationId, type, hours }) {
  const query = new URLSearchParams({ repeat: '1', station: stationId, type, hours });
  return `<a class="button button-outline" href="/booking/new?${escapeHtml(query.toString())}">Повторить бронь</a>`;
}
export function bookingRows(bookings, actions = () => '') {
  return `<ul class="record-list">${bookings.toSorted((a, b) => b.startsAt - a.startsAt).map((booking) => `
    <li class="card booking-row">
      <div><h2><a href="/booking/${escapeHtml(booking.id)}">${escapeHtml(stationById(booking.stationId).name)}</a></h2>
      <p>${formatSlot(booking.startsAt, booking.endsAt)} · ${escapeHtml(types[booking.type].name)}</p>
      <p class="muted">№ ${code(booking)} · ${money(booking.total)}</p></div>
      <div class="record-actions">${stateBadge(booking)}${actions(booking)}</div>
    </li>`).join('')}</ul>`;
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
export function staffActions(booking) {
  const state = bookingState(booking);
  if (state === 'picked_up') return bookingAction(booking, 'return', 'Принять возврат');
  if (state !== 'booked') return '';
  const issue = booking.startsAt - 15 * 60_000 <= Date.now()
    ? bookingAction(booking, 'pickup', 'Выдать велосипед') : '';
  return issue + bookingAction(booking, 'cancel', 'Отменить');
}
function pickupPass(booking, url, demo) {
  const qr = renderSVG(url, { border: 4, pixelSize: 1 });
  return `<section class="pickup-pass" aria-labelledby="pickup-pass-title">
    <h2 id="pickup-pass-title">QR-код для выдачи</h2>
    <p>Покажите код сотруднику на станции.</p>
    <div class="pickup-qr" role="img" aria-label="QR-код брони">${qr}</div>
    <p class="pickup-number">Номер брони <strong>${code(booking)}</strong></p>
    ${demo ? '<small>Демо-бронь хранится только в этом браузере.</small>' : ''}
  </section>`;
}
export function bookingDetail(booking, user, { url, demo }) {
  const station = stationById(booking.stationId);
  const staff = user.role === 'admin';
  const state = bookingState(booking);
  const canCancel = state === 'booked' && (booking.startsNow || booking.startsAt > Date.now());
  const actions = staff ? staffActions(booking)
    : repeatBookingLink(booking) + (canCancel ? bookingAction(booking, 'cancel', 'Отменить бронь') : '');
  return `<section class="container page narrow">
    <a class="back-link" href="${staff ? '/staff' : '/account'}">${staff ? 'К выдаче и возврату' : 'К моим броням'}</a>
    <header class="page-intro"><h1>Бронь № ${code(booking)}</h1></header>
    <section class="card form-card receipt">
      ${stateBadge(booking)}
      ${!staff && state === 'booked' ? pickupPass(booking, url, demo) : ''}
      <dl><div><dt>Станция</dt><dd>${escapeHtml(station.name)} · ${escapeHtml(station.area)}</dd></div>
      <div><dt>Время</dt><dd>${formatSlot(booking.startsAt, booking.endsAt)}</dd></div>
      <div><dt>Велосипед</dt><dd>${escapeHtml(types[booking.type].name)} · ${escapeHtml(booking.bikeId.toUpperCase())}</dd></div>
      <div><dt>Стоимость</dt><dd>${money(booking.total)}</dd></div>
      ${state === 'returned' && booking.distanceMeters != null
        ? `<div><dt>Пробег</dt><dd>${formatTripDistance(booking.distanceMeters)}</dd></div>` : ''}</dl>
      ${staff && state === 'booked' && booking.startsAt - 15 * 60_000 > Date.now()
        ? '<p class="muted">Выдача открывается за 15 минут до начала брони.</p>' : ''}
      ${actions ? `<div class="record-actions">${actions}</div>` : ''}
    </section>
  </section>`;
}
