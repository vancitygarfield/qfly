import { options } from './rental-fields.js';
import { bookingState, dateKey, formatDateTime, formatTime, formatTripDistance, hasTripDistance, money, stationById, types } from './rentals.js';
import { escapeHtml, icon } from './views.js';
import { renterEmailAddress } from './staff-renter-contact.js';
import { serializeCsv } from './csv.js';
import { staffBikePath } from './fleet-status.js';

const pageSize = 20;
const filterDate = new Intl.DateTimeFormat('ru-KZ', { dateStyle: 'medium', timeZone: 'UTC' });
const states = {
  booked: 'Ожидает выдачи', picked_up: 'В прокате', overdue: 'Возврат просрочен',
  returned: 'Возвращён', cancelled: 'Бронь отменена', expired: 'Срок брони истёк',
};

function historyState(booking, now) {
  if (booking.status === 'picked_up' && booking.endsAt <= now) return 'overdue';
  return bookingState(booking, now);
}

function returnedInRange(booking, from, to) {
  if (!from && !to) return true;
  if (booking.status !== 'returned' || !Number.isFinite(booking.returnedAt)) return false;
  const day = dateKey(booking.returnedAt);
  return (!from || day >= from) && (!to || day <= to);
}

function duration(start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 'Нет данных';
  const seconds = Math.floor((end - start) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && hours + ' ч', (hours || minutes) && minutes + ' мин', seconds % 60 + ' с'].filter(Boolean).join(' ');
}

function exportHistory(bookings, scopedBike, now) {
  const time = value => Number.isFinite(value) ? formatDateTime(value) : '';
  const csv = serializeCsv([[
    'Бронь', 'Велосипед', 'Станция', 'Тип', 'Статус', 'Начало по брони', 'Вернуть до',
    'Выдан в', 'Возвращён в', 'Время аренды, с', 'Пробег, км', 'Тариф, ч', 'Сумма, ₸',
  ], ...bookings.map(booking => {
    const { pickedUpAt, returnedAt, startsAt, endsAt, distanceMeters } = booking;
    const elapsed = Number.isFinite(pickedUpAt) && Number.isFinite(returnedAt) && returnedAt >= pickedUpAt
      ? Math.floor((returnedAt - pickedUpAt) / 1000) : '';
    return [booking.id.slice(0, 8).toUpperCase(), booking.bikeId.toUpperCase(),
      stationById(booking.stationId)?.name ?? booking.stationId, types[booking.type]?.name ?? booking.type, states[historyState(booking, now)],
      time(startsAt), time(endsAt), time(pickedUpAt), time(returnedAt), elapsed,
      hasTripDistance(distanceMeters) ? String(distanceMeters / 1000).replace('.', ',') : '', booking.hours, booking.total];
  })]);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  const suffix = scopedBike ? '-' + scopedBike.replace(/[^a-zA-Z0-9-]/g, '-') : '';
  link.href = url;
  link.download = 'velostation-rentals-' + dateKey(now) + suffix + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function renterContact(booking, email) {
  if (booking.riderEmail === undefined) return '<span class="history-rider">Контакты недоступны</span>';
  return `<span class="history-rider"><strong>${escapeHtml(booking.riderName || 'Имя не указано')}</strong><small>${escapeHtml(email || 'Почта не указана')}</small></span>`;
}

function rentalRow(booking, now, href, scopedBike) {
  const state = historyState(booking, now);
  const station = stationById(booking.stationId)?.name ?? booking.stationId;
  const issued = Number.isFinite(booking.pickedUpAt);
  const returned = Number.isFinite(booking.returnedAt);
  const riding = booking.status === 'picked_up';
  const number = '№ ' + escapeHtml(booking.id.slice(0, 8).toUpperCase());
  const lateEnd = returned ? booking.returnedAt : riding ? now : null;
  const late = lateEnd != null && lateEnd > booking.endsAt;
  const contact = renterEmailAddress(booking.riderEmail);
  return `<li><details class="history-record" data-id="${escapeHtml(booking.id)}">
    <summary><span class="history-bike">
      <strong>${scopedBike ? number : escapeHtml(booking.bikeId.toUpperCase())}</strong>
      <small>${escapeHtml(station)} · ${escapeHtml(types[booking.type]?.name ?? booking.type)}</small></span>
      ${renterContact(booking, contact.email)}
      <span class="history-when">${formatDateTime(issued ? booking.pickedUpAt : booking.startsAt)}
        <small>${scopedBike ? (issued ? 'Выдан' : 'Начало брони') : number}</small></span>
      <span class="badge ${state}">${states[state]}</span><span class="history-chevron" aria-hidden="true"></span>
    </summary>
    <div class="history-body">
      <dl class="history-times">
        <div><dt>${icon('bike')} Выдача</dt><dd>${issued ? formatDateTime(booking.pickedUpAt) : 'Нет отметки'}</dd>
          <dd class="history-plan">По брони с ${formatDateTime(booking.startsAt)}</dd></div>
        <div><dt>${icon('pin')} Возврат</dt><dd>${returned ? formatDateTime(booking.returnedAt) : 'Нет отметки'}</dd>
          <dd class="history-plan">По тарифу до ${formatDateTime(booking.endsAt)}</dd></div>
      </dl>
      <dl class="history-figures">
        <div><dt>Время в прокате${riding ? ' на ' + formatTime(now) : ''}</dt><dd>${duration(booking.pickedUpAt, riding ? now : booking.returnedAt)}</dd></div>
        <div><dt>Пробег</dt><dd>${hasTripDistance(booking.distanceMeters) ? formatTripDistance(booking.distanceMeters) : 'Нет данных'}</dd></div>
        <div><dt>Тариф</dt><dd>${booking.hours} ч · ${money(booking.total)}</dd></div>
        ${late ? `<div class="history-late"><dt>${riding ? 'Просрочка на ' + formatTime(now) : 'Опоздание при возврате'}</dt><dd>${duration(booking.endsAt, lateEnd)}</dd></div>` : ''}
      </dl>
      <div class="history-links"><a class="button button-outline" href="${escapeHtml(href('/booking/' + encodeURIComponent(booking.id)))}">Открыть бронь ${icon('arrow')}</a>
        ${contact.href ? `<a class="button button-outline" href="${escapeHtml(contact.href)}">Написать арендатору</a>` : ''}
        <details class="history-ids"><summary>Данные брони</summary>
          <dl><div><dt>Номер брони</dt><dd>${escapeHtml(booking.id)}</dd></div>
            <div><dt>ID арендатора</dt><dd>${escapeHtml(booking.riderId ?? 'Нет данных')}</dd></div>
            <div><dt>Оформление</dt><dd>${booking.startsNow ? 'Старт по коду велосипеда' : 'Бронь на время'}</dd></div></dl>
        </details></div>
    </div></details></li>`;
}

export function rentalHistoryView(bookings, params) {
  const bikeId = params.get('bike');
  const filtersOpen = Boolean(window.history.state?.rentalFiltersOpen ??
    ['filterBike', 'station', 'status', 'day', 'from', 'to'].some(name => params.has(name)));
  const bikes = bikeId ? [] : [...new Set(bookings.map((item) => item.bikeId))].sort((a, b) => a.localeCompare(b, 'ru', { numeric: true }));
  const places = [...new Set(bookings.map(item => item.stationId))].map(id => [id, stationById(id)?.name ?? id])
    .sort((a, b) => a[1].localeCompare(b[1], 'ru'));
  return `<section class="container ops-page rental-history">
    ${bikeId ? `<a class="back-link ride-back" href="${escapeHtml(staffBikePath(bikeId))}">${icon('arrow')} В парк велосипедов</a>` : ''}
    <header class="ops-shift-head history-head"><div class="ops-title ops-shift-title"><div><h1>История аренды</h1>
      <p>${bikeId ? 'Велосипед ' + escapeHtml(bikeId.toUpperCase()) : 'Выдача, возврат и контакты арендаторов'}</p></div>
      <button class="button button-outline" type="button" data-retry aria-label="Обновить">${icon('refresh')} <span>Обновить</span></button></div></header>
    ${bookings.some((booking) => booking.riderEmail === undefined)
      ? '<p class="muted" role="status">Данные арендаторов станут доступны после обновления базы Supabase.</p>' : ''}
    ${bookings.length ? `<form class="card history-filters" data-history-filters>
      <label class="history-search">Поиск<span>${icon('search')}<input name="q" type="search" placeholder="Велосипед, имя, почта или номер" value="${escapeHtml(params.get('q') ?? window.history.state?.rentalSearch)}"></span></label>
      ${bikeId ? `<input type="hidden" name="bike" value="${escapeHtml(bikeId)}">` : ''}
      <button class="button button-outline history-toggle" type="button" aria-expanded="${filtersOpen}" aria-controls="history-fields" data-history-toggle>${icon('filters')} Фильтры <i class="history-chevron" aria-hidden="true"></i></button>
      <div class="history-extra" id="history-fields"${filtersOpen ? '' : ' hidden'}>
      ${bikeId ? '' : `<label>Велосипед<select aria-label="Велосипед" name="filterBike">${options([['', 'Все велосипеды'], ...bikes.map((id) => [id, id.toUpperCase()])], params.get('filterBike'))}</select></label>`}
      <label>Станция<select aria-label="Станция" name="station">${options([['', 'Все станции'], ...places], params.get('station'))}</select></label>
      <label>Статус<select aria-label="Статус" name="status">${options([['', 'Все статусы'], ...Object.entries(states)], params.get('status'))}</select></label>
      <label>Дата начала<input name="day" type="date" value="${escapeHtml(params.get('day'))}"></label>
      <label>Возвраты с даты<input name="from" type="date" value="${escapeHtml(params.get('from'))}"></label>
      <label>Возвраты по дату<input name="to" type="date" value="${escapeHtml(params.get('to'))}"></label>
      <p class="history-date-error" role="status" hidden>Дата окончания раньше даты начала.</p></div>
      <div class="history-applied" hidden data-history-applied><div data-history-chips></div>
        <button type="button" class="history-reset" data-clear-history>Сбросить фильтры</button></div>
    </form>
    <div class="history-results"><div><strong role="status" data-history-count></strong><small>Время по Астане</small></div>
      <button class="button button-outline history-export" type="button" data-history-export title="Выгрузить отфильтрованные записи без контактов арендаторов">${icon('download')} Скачать CSV</button></div>
    <div class="history-columns" data-history-columns aria-hidden="true"><span>${bikeId ? 'Бронь' : 'Велосипед'}</span><span>Арендатор</span><span>Начало</span><span>Статус</span></div>
    <ul class="card history-list" data-history-list></ul>
    <p class="card empty" data-history-empty hidden>По этим условиям записей нет.</p>
    <button type="button" class="button button-outline" data-history-more hidden>Показать ещё</button>` :
    `<div class="card empty">${icon('bike')}<h2>${bikeId ? 'У этого велосипеда пока нет броней' : 'Броней пока нет'}</h2><p>Первая бронь появится здесь после оформления.</p></div>`}
  </section>`;
}

export function mountRentalHistory(root, bookings, href, returnBooking) {
  const form = root.querySelector('[data-history-filters]');
  if (!form) return;
  const list = root.querySelector('[data-history-list]');
  const count = root.querySelector('[data-history-count]');
  const empty = root.querySelector('[data-history-empty]');
  const more = root.querySelector('[data-history-more]');
  const reset = form.querySelector('[data-clear-history]');
  const toggle = form.querySelector('[data-history-toggle]');
  const fields = form.querySelector('.history-extra');
  const applied = form.querySelector('[data-history-applied]');
  const chips = form.querySelector('[data-history-chips]');
  const columns = root.querySelector('[data-history-columns]');
  const download = root.querySelector('[data-history-export]');
  const rangeError = form.querySelector('.history-date-error');
  const scopedBike = form.elements.bike?.value;
  const ordered = bookings.toSorted((a, b) => (b.pickedUpAt ?? b.startsAt) - (a.pickedUpAt ?? a.startsAt) || a.id.localeCompare(b.id));
  let matching = [];
  let shown = 0;
  let now;
  function showMore(size = pageSize) {
    const batch = matching.slice(shown, shown + size);
    list.insertAdjacentHTML('beforeend', batch.map((booking) => rentalRow(booking, now, href, scopedBike)).join(''));
    shown += batch.length;
    more.hidden = shown >= matching.length;
  }
  function filter() {
    const { q, filterBike, station, status, day, from, to } = form.elements;
    const term = q.value.trim().replace(/^№\s*/, '').toLowerCase();
    now = Date.now();
    const start = from.value;
    const end = to.value;
    const invalidRange = Boolean(start && end && end < start);
    rangeError.hidden = !invalidRange;
    matching = invalidRange ? [] : ordered.filter((b) =>
      (!filterBike?.value || b.bikeId === filterBike.value) && (!station.value || b.stationId === station.value) &&
      (!status.value || historyState(b, now) === status.value) &&
      (!day.value || dateKey(b.pickedUpAt ?? b.startsAt) === day.value) &&
      returnedInRange(b, start, end) &&
      (!term || [b.bikeId, b.id, b.riderId, b.riderName, b.riderEmail].some((value) => value?.toLowerCase().includes(term))));
    if (start || end) matching.sort((a, b) => b.returnedAt - a.returnedAt || a.id.localeCompare(b.id));
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) if (value && key !== 'q') params.set(key, value);
    window.history.replaceState({ ...window.history.state, rentalSearch: q.value, rentalFiltersOpen: !fields.hidden, returnBooking }, '', href('/staff/history' + (params.size ? '?' + params : '')));
    count.textContent = 'Найдено записей: ' + matching.length;
    const selected = [
      [filterBike, filterBike?.selectedOptions[0]?.textContent, 'велосипед'],
      [station, station.selectedOptions[0]?.textContent, 'станция'],
      [status, states[status.value], 'статус'],
      [day, day.value ? filterDate.format(day.valueAsNumber) : '', 'дата начала'],
      [from, from.value ? 'Возвраты с ' + filterDate.format(from.valueAsNumber) : '', 'возвраты с даты'],
      [to, to.value ? 'Возвраты по ' + filterDate.format(to.valueAsNumber) : '', 'возвраты по дату'],
    ].filter(([field]) => field?.value);
    applied.hidden = !q.value && !selected.length;
    chips.innerHTML = selected.map(([field, label, name]) => `<button type="button" data-clear-field="${field.name}"
      aria-label="Убрать фильтр: ${name}, ${escapeHtml(label)}">${escapeHtml(label)} <span aria-hidden="true">×</span></button>`).join('');
    columns.hidden = !matching.length;
    download.disabled = !matching.length;
    const opened = [...list.querySelectorAll('.history-record[open]')].map(details => details.dataset.id);
    list.replaceChildren();
    shown = 0;
    list.hidden = !matching.length;
    empty.hidden = Boolean(matching.length);
    const index = returnBooking ? matching.findIndex(b => b.id === returnBooking) : -1;
    showMore(Math.max(1, Math.ceil((index + 1) / pageSize)) * pageSize);
    for (const id of opened) list.querySelector(`[data-id="${CSS.escape(id)}"]`)?.setAttribute('open', '');
    returnBooking = null;
  }
  form.addEventListener('input', filter);
  form.addEventListener('submit', (event) => { event.preventDefault(); filter(); });
  toggle.addEventListener('click', () => {
    fields.hidden = !fields.hidden;
    toggle.setAttribute('aria-expanded', String(!fields.hidden));
    window.history.replaceState({ ...window.history.state, rentalFiltersOpen: !fields.hidden }, '');
  });
  chips.addEventListener('click', event => {
    const button = event.target.closest('[data-clear-field]');
    if (!button) return;
    const index = [...chips.children].indexOf(button);
    form.elements[button.dataset.clearField].value = '';
    filter();
    (chips.children[index] ?? chips.lastElementChild ?? toggle).focus();
  });
  reset.addEventListener('click', () => {
    for (const field of form.querySelectorAll('input:not([type="hidden"]), select')) field.value = '';
    filter();
    form.elements.q.focus();
  });
  more.addEventListener('click', () => showMore());
  download.addEventListener('click', () => exportHistory(matching, scopedBike, now));
  filter();
}
