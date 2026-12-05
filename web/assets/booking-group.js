import { api, remoteOffline } from './api.js';
import { bookingLabels, bookingState, formatSlot, money, pickupTicketPath, stationById, types } from './rentals.js';
import { escapeHtml, icon } from './views.js';
import { stationDirections } from './station-links.js';
import { stationMeeting } from './station-meeting.js';
import { connectGroupPass, groupPassDialog } from './group-pass.js';

const groupLabels = { ...bookingLabels, cancelled: 'Бронь отменена', expired: 'Срок истёк' };
const groupSteps = [['booked','Ждут выдачи'], ['picked_up','В прокате'], ['returned','Возвращены'], ['closed','Не выданы']];

function countsFor(group, now) {
  const counts = { booked: 0, picked_up: 0, returned: 0, closed: 0, total: 0 };
  for (const booking of group.bookings) {
    const state = bookingState(booking, now);
    if (['booked','picked_up','returned'].includes(state)) {
      counts[state]++;
      counts.total += booking.total;
    } else counts.closed++;
  }
  return counts;
}

function groupTicketRows(group, now, href = path => path) {
  return group.bookings.map(booking => {
    const state = bookingState(booking, now);
    const frame = escapeHtml(booking.bikeId.toUpperCase());
    const hasTicket = state === 'booked' || state === 'picked_up';
    const action = state === 'picked_up' ? 'QR для возврата' : hasTicket ? 'QR-билет' : state === 'returned' ? 'Итоги поездки' : 'Открыть бронь';
    const ticket = hasTicket ? pickupTicketPath(booking.id) : '/booking/' + encodeURIComponent(booking.id);
    return `<li class="card group-ticket" data-group-ticket="${escapeHtml(booking.id)}">
      <div><h3>${frame}</h3><p>${escapeHtml(types[booking.type]?.name ?? booking.type)} · ${formatSlot(booking.startsAt, booking.endsAt)}</p></div>
      <span class="badge ${state}">${groupLabels[state]}</span>
      <a href="${escapeHtml(href(ticket))}" class="button ${hasTicket ? 'button-dark' : 'button-outline'}"
        aria-label="${action} ${frame}">${icon(hasTicket ? 'scan' : 'arrow')} ${action}</a></li>`;
  }).join('');
}

export function bookingGroupView(group) {
  const now = Date.now();
  const station = stationById(group.stationId);
  const counts = countsFor(group, now);
  const repeat = new URLSearchParams({ mode: 'schedule', station: group.stationId, type: group.type,
    hours: group.hours, quantity: group.quantity, repeat: '1' });
  return `<section class="container page rental-group" aria-labelledby="group-title" data-rental-group>
    <a class="ride-back back-link" href="/account">${icon('arrow')} К моим броням</a>
    <header class="group-heading"><div><h1 id="group-title" tabindex="-1">Групповая бронь</h1>
      <p>${group.quantity} велосипеда · ${escapeHtml(station?.name ?? group.stationId)} · № ${escapeHtml(group.id.slice(0, 8).toUpperCase())}</p></div></header>
    <div class="group-content">
    <section aria-labelledby="group-tickets-title" class="group-tickets">
      <header><h2 id="group-tickets-title">Билеты</h2>
        <button class="button button-outline" type="button" data-group-refresh>${icon('refresh')} Обновить билеты</button>
        <p>На станции покажите QR каждого велосипеда.</p></header>
      <p class="group-sync" role="status" data-group-sync></p>
      <div class="card group-progress"><dl>${groupSteps.map(([state, label]) => `<div data-group-step="${state}"${state === 'closed' && !counts.closed ? ' hidden' : ''}>
        <dt>${label}</dt><dd>${counts[state]}</dd></div>`).join('')}</dl>
        <div class="group-pass-actions">
          <button class="button button-dark" type="button" data-group-pass-open="pickup" aria-haspopup="dialog" aria-controls="group-pass"${counts.booked ? '' : ' hidden'}>${icon('scan')} Все QR для выдачи</button>
          <button class="button button-outline" type="button" data-group-pass-open="return" aria-haspopup="dialog" aria-controls="group-pass"${counts.picked_up ? '' : ' hidden'}>${icon('scan')} Все QR для возврата</button>
        </div>
      </div>
      <ul class="record-list" data-group-tickets>${groupTicketRows(group, now)}</ul>
    </section>
    <section class="card group-overview" aria-label="Место и условия брони">
      <div class="group-station"><span class="feature-icon">${icon('pin')}</span><div><h2>${escapeHtml(station?.name ?? group.stationId)}</h2>
        ${station?.area ? `<p>${escapeHtml(station.area)}</p>` : ''}</div></div>
      <dl><div><dt>Изначальное время</dt><dd>${formatSlot(group.startsAt, group.startsAt + group.hours * 3_600_000)}</dd></div>
        <div><dt>По тарифам билетов</dt><dd data-group-total>${money(counts.total)}</dd></div></dl>
      ${stationMeeting(station)}
      ${station ? `<a class="button button-outline" data-nav-station="${escapeHtml(station.id)}" aria-haspopup="dialog" href="${escapeHtml(stationDirections(station, 'walking'))}" target="_blank" rel="noopener noreferrer">${icon('route')} Пешком до станции</a>` : ''}
    </section>
    </div>
    ${groupPassDialog()}
    ${station?.active && types[group.type] ? `<a class="button button-outline group-repeat" href="/booking/new?${repeat}">${icon('calendar')} Повторить для группы</a>` : ''}
  </section>`;
}

export function mountBookingGroup(root, initial, href) {
  const section = root.querySelector('[data-rental-group]');
  const list = section.querySelector('[data-group-tickets]');
  const status = section.querySelector('[data-group-sync]');
  const button = section.querySelector('[data-group-refresh]');
  const dialog = section.querySelector('#group-pass');
  const actions = section.querySelectorAll('[data-group-pass-open]');
  const steps = section.querySelectorAll('[data-group-step]');
  const total = section.querySelector('[data-group-total]');
  const pass = connectGroupPass(dialog, href, () => void refresh(), () => void refresh(true));
  let group = initial;
  let html;
  let timer;
  let checking = false;
  let disposed = false;
  let stale = false;

  function schedule() {
    clearTimeout(timer);
    if (!disposed && !document.hidden) timer = setTimeout(refresh, dialog.open ? 6000 : 20000);
  }
  function paint() {
    const now = Date.now();
    const counts = countsFor(group, now);
    for (const step of steps) {
      const state = step.dataset.groupStep;
      step.hidden = state === 'closed' && !counts.closed;
      step.querySelector('dd').textContent = counts[state];
    }
    for (const action of actions) {
      const hide = !counts[action.dataset.groupPassOpen === 'return' ? 'picked_up' : 'booked'];
      if (hide && action === document.activeElement) button.focus({ preventScroll: true });
      action.hidden = hide;
    }
    total.textContent = money(counts.total);
    const markup = groupTicketRows(group, now, href);
    if (markup !== html) {
      const focused = list.contains(document.activeElement) && document.activeElement.closest('[data-group-ticket]')?.dataset.groupTicket;
      list.innerHTML = markup;
      html = markup;
      if (focused) (list.querySelector(`[data-group-ticket="${CSS.escape(focused)}"] a`) ?? button).focus({ preventScroll: true });
    }
    pass.update(group);
  }
  function announce(message, retry = false) {
    if (status.textContent !== message) status.textContent = message;
    pass.report(message, retry);
  }
  async function refresh(manual = false) {
    if (disposed || checking || document.hidden || root.inert) return;
    if (remoteOffline()) {
      stale = true;
      paint();
      announce('Нет связи. Показаны последние сохранённые в памяти билеты.');
      schedule();
      return;
    }
    clearTimeout(timer);
    checking = true;
    button.setAttribute('aria-disabled', 'true');
    if (manual) announce('Проверяем билеты…');
    try {
      const latest = await api.bookingGroup(group.id);
      if (disposed) return;
      group = latest;
      paint();
      announce(manual || stale ? 'Билеты обновлены.' : '');
      stale = false;
    } catch {
      if (disposed) return;
      stale = true;
      paint();
      announce('Статусы не обновились. Показаны последние данные.', true);
    } finally {
      checking = false;
      button.removeAttribute('aria-disabled');
      schedule();
    }
  }
  for (const action of actions) action.addEventListener('click', () => {
    const where = stationById(group.stationId)?.name ?? group.stationId;
    pass.open(group, action.dataset.groupPassOpen, where);
  });
  button.addEventListener('click', () => void refresh(true));
  const connection = () => { if (document.hidden) clearTimeout(timer); else void refresh(); };
  document.addEventListener('visibilitychange', connection);
  window.addEventListener('online', connection);
  window.addEventListener('offline', connection);
  root.addEventListener('velostation:group-refresh', connection);
  paint();
  schedule();
  return () => {
    disposed = true;
    clearTimeout(timer);
    pass.close();
    document.removeEventListener('visibilitychange', connection);
    window.removeEventListener('online', connection);
    window.removeEventListener('offline', connection);
    root.removeEventListener('velostation:group-refresh', connection);
  };
}
