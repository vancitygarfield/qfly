import { bookingDays, bookingState, dateKey, formatDate, formatTime, pickupOpensAt, stationById, stations } from './rentals.js';
import { options } from './rental-fields.js';
import { mountShiftRefresh } from './staff-shift-data.js';
import { escapeHtml, icon } from './views.js';
import { motionAllowed } from './motion.js';

const dayMs = 86_400_000;
const dayOffset = (day, offset) => new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0, 10);

function validDay(day, first, last) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= first && day <= last &&
    Number.isFinite(Date.parse(day)) && dayOffset(day, 0) === day;
}

function planForDay(bookings, day, station, now) {
  const today = dateKey(now);
  const events = [];
  for (const booking of bookings) {
    if (station && booking.stationId !== station) continue;
    const state = bookingState(booking, now);
    if (state !== 'booked' && state !== 'picked_up') continue;
    const { endsAt } = booking;
    if (state === 'booked') {
      const time = pickupOpensAt(booking);
      if (dateKey(time) === day || (day === today && dateKey(time) < day && dateKey(booking.startsAt) === day)) {
        events.push({ kind: 'pickup', time, booking, ready: time <= now });
      }
    }
    const late = state === 'picked_up' && endsAt <= now;
    if (late ? day === today : dateKey(endsAt) === day) {
      events.push({ kind: late ? 'late' : state === 'picked_up' ? 'return' : 'expected', time: endsAt, booking });
    }
  }
  return events.sort((a, b) => a.time - b.time || Number(a.kind === 'pickup') - Number(b.kind === 'pickup') ||
    a.booking.id.localeCompare(b.booking.id));
}

const eventLabels = {
  pickup: ['Выдача', 'calendar'], return: ['Возврат', 'bike'],
  expected: ['Возврат после выдачи', 'clock'], late: ['Просрочен возврат', 'alert'],
};

function eventRow({ kind, time, booking, ready }, day, href) {
  const [label, symbol] = eventLabels[kind];
  const when = (dateKey(time) === day ? '' : formatDate(time) + ' · ') + formatTime(time);
  const name = stationById(booking.stationId)?.name ?? booking.stationId;
  const id = escapeHtml(booking.id);
  return `<li><a class="shift-event" data-plan-booking="${id}" data-event-kind="${kind}" href="${escapeHtml(href('/booking/' + encodeURIComponent(booking.id)))}">
    <time datetime="${new Date(time).toISOString()}">${when}</time>
    <div class="shift-event-copy"><strong>${escapeHtml(booking.bikeId.toUpperCase())}</strong>
      <small>${escapeHtml(name)} · № ${escapeHtml(booking.id.slice(0, 8).toUpperCase())}</small></div>
    <span class="shift-event-tag">${icon(symbol)} ${ready ? 'Можно выдать' : label}</span>${icon('arrow')}
  </a></li>`;
}

function groupEvents(events, day) {
  const groups = new Map();
  for (const event of events) {
    const hour = formatTime(event.time).slice(0, 2);
    const key = event.kind === 'late' ? 'late' : dateKey(event.time) !== day ? 'opened' : hour;
    if (!groups.has(key)) groups.set(key, { key, operations: [], pickup: 0, return: 0, expected: 0 });
    const group = groups.get(key);
    group.operations.push(event);
    if (event.kind !== 'late') group[event.kind]++;
  }
  const late = groups.get('late');
  groups.delete('late');
  return late ? [late, ...groups.values()] : [...groups.values()];
}

const nextHour = hour => String((Number(hour) + 1) % 24).padStart(2, '0');
const hourCaption = key => key === 'late' ? 'Просроченные возвраты' : key === 'opened' ? 'Выдача уже открыта' : `${key}:00–${nextHour(key)}:00`;

function eventLists(groups, day, href) {
  return groups.map(({key, operations}) => `<section class="shift-hour" aria-labelledby="shift-hour-${key}"><h3 id="shift-hour-${key}" tabindex="-1">${hourCaption(key)}</h3>
    <ul class="shift-events">${operations.map(event => eventRow(event, day, href)).join('')}</ul></section>`).join('');
}

const loadKinds = [['pickup', 'Выдачи'], ['return', 'Возвраты из проката'], ['expected', 'Возвраты после выдачи']];

function workloadView(groups) {
  const hours = groups.filter(group => /^\d{2}$/.test(group.key));
  const maximum = Math.max(1, ...hours.map(group => group.operations.length));
  const urgent = groups.filter(group => group.key === 'late' || group.key === 'opened');
  return `${urgent.length ? `<div class="shift-load-urgent">${urgent.map(({key, operations}) =>
    `<button type="button" class="button button-outline" data-load-hour="${key}" aria-controls="shift-hour-${key}">
      ${icon(key === 'late' ? 'alert' : 'calendar')} ${hourCaption(key)} <strong>${operations.length}</strong></button>`).join('')}</div>` : ''}
  ${hours.length ? `<div class="shift-load-legend" aria-hidden="true">${loadKinds.map(([kind, label]) =>
    `<span data-load-kind="${kind}">${label}</span>`).join('')}</div>
    <ol class="shift-load-track" aria-label="Часы с операциями">${hours.map(group => {
      const label = [hourCaption(group.key), ...loadKinds.filter(([kind]) => group[kind]).map(([kind, title]) => title + ' ' + group[kind])].join(' · ');
      return `<li><button type="button" class="shift-load-hour" data-load-hour="${group.key}" aria-label="${escapeHtml(label)}" aria-controls="shift-hour-${group.key}">
        <strong aria-hidden="true">${group.operations.length}</strong><span class="shift-load-bars" aria-hidden="true">${loadKinds.map(([kind]) => group[kind] ?
          `<i data-load-kind="${kind}" style="--load-share:${(group[kind] / maximum * 100).toFixed(2)}%"></i>` : '').join('')}</span>
        <time>${group.key}:00</time></button></li>`;
    }).join('')}</ol>` : ''}`;
}

export function staffPlanView() {
  const now = Date.now();
  return `<section class="container ops-page staff-plan">
    <a class="back-link ride-back" href="/staff" data-plan-queue>${icon('arrow')} К очереди операций</a>
    <header class="ops-title shift-plan-heading"><div><h1>План смены</h1>
      <p>Выдачи и возвраты · время Астаны</p></div></header>
    <div class="ops-panel shift-plan-controls">
      <div class="shift-plan-field"><label for="shift-plan-day">Дата</label><input id="shift-plan-day" type="date" data-plan-day></div>
      <div class="shift-plan-field"><label for="shift-plan-station">Станция</label><select id="shift-plan-station" data-plan-station></select></div>
      <div class="shift-plan-days" role="group" aria-label="Быстрый выбор даты">
        <button type="button" class="button button-outline" data-plan-today>Сегодня</button>
        <button type="button" class="button button-outline" data-plan-tomorrow>Завтра</button>
      </div>
    </div>
    <section class="ops-panel shift-schedule" aria-labelledby="shift-timeline-title">
      <header class="ops-panel-head shift-schedule-head"><h2 id="shift-timeline-title" tabindex="-1">Расписание</h2>
        <div class="shift-schedule-status"><p class="ops-freshness" data-shift-freshness data-state="current" role="status">Обновлено в ${formatTime(now)}</p>
          <button type="button" class="button button-outline" data-shift-refresh>${icon('refresh')} Обновить</button></div></header>
      <dl class="shift-plan-totals">
        <div><dt>Выдачи</dt><dd data-plan-pickups>0</dd></div>
        <div><dt>Возвраты</dt><dd data-plan-returns>0</dd><small data-plan-expected hidden></small></div>
        <div><dt>Просрочки</dt><dd data-plan-late>0</dd></div>
      </dl>
      <section class="shift-load" aria-labelledby="shift-load-title" data-shift-load hidden>
        <h3 id="shift-load-title">Нагрузка по часам</h3><div data-shift-load-data></div>
      </section>
      <div data-plan-events></div><p class="ops-empty" data-plan-empty hidden>На этот день операций нет.</p>
    </section>
  </section>`;
}

export function mountStaffPlan(root, initial, params, href) {
  const date = root.querySelector('[data-plan-day]');
  const station = root.querySelector('[data-plan-station]');
  const queue = root.querySelector('[data-plan-queue]');
  const todayButton = root.querySelector('[data-plan-today]');
  const tomorrowButton = root.querySelector('[data-plan-tomorrow]');
  const heading = root.querySelector('#shift-timeline-title');
  const list = root.querySelector('[data-plan-events]');
  const empty = root.querySelector('[data-plan-empty]');
  const pickups = root.querySelector('[data-plan-pickups]');
  const returns = root.querySelector('[data-plan-returns]');
  const expected = root.querySelector('[data-plan-expected]');
  const late = root.querySelector('[data-plan-late]');
  const load = root.querySelector('[data-shift-load]');
  const loadData = load.querySelector('[data-shift-load-data]');
  let selection = params.get('day') ?? '';
  let place = params.get('station') ?? '';
  let lastOptions;
  let lastEvents;
  let lastWorkload;
  let bookings = initial;

  function draw(save) {
    const now = Date.now();
    const today = dateKey(now);
    const tomorrow = dayOffset(today, 1);
    const latest = dayOffset(today, Math.max(1, bookingDays));
    const day = validDay(selection, today, latest) ? selection : today;
    date.min = today;
    date.max = latest;
    if (date.value !== day && (save || document.activeElement !== date)) date.value = day;
    todayButton.setAttribute('aria-pressed', String(day === today));
    tomorrowButton.setAttribute('aria-pressed', String(day === tomorrow));
    const availableStations = new Map(stations.map(({ id, name }) => [id, name]));
    for (const id of [place, ...bookings.map(booking => booking.stationId)]) {
      if (id && !availableStations.has(id) && stationById(id)) availableStations.set(id, stationById(id).name);
    }
    if (!availableStations.has(place)) place = '';
    const choices = options([['', 'Все станции'], ...availableStations], place);
    if (choices !== lastOptions) {
      station.innerHTML = choices;
      lastOptions = choices;
    }
    const query = new URLSearchParams();
    if (place) query.set('station', place);
    queue.href = href('/staff' + (query.size ? '?' + query : ''));
    if (day !== today) query.set('day', day);
    if (save) window.history.replaceState({ ...window.history.state, returnBooking: null }, '', href('/staff/plan' + (query.size ? '?' + query : '')));

    const events = planForDay(bookings, day, place, now);
    const label = 'Расписание · ' + formatDate(Date.parse(day + 'T12:00:00Z'));
    if (heading.textContent !== label) heading.textContent = label;
    const groups = groupEvents(events, day);
    const markup = eventLists(groups, day, href);
    if (lastEvents === markup) return;
    const focused = list.contains(document.activeElement) ? { ...document.activeElement.dataset, id: document.activeElement.id } : null;
    const loadFocus = loadData.contains(document.activeElement) ? document.activeElement.dataset.loadHour : undefined;
    list.innerHTML = markup;
    lastEvents = markup;
    pickups.textContent = events.filter(row => row.kind === 'pickup').length;
    const conditional = events.filter(row => row.kind === 'expected').length;
    returns.textContent = events.filter(row => row.kind === 'return').length + conditional;
    expected.hidden = !conditional;
    expected.textContent = conditional ? 'После выдачи · ' + conditional : '';
    late.textContent = events.filter(row => row.kind === 'late').length;
    empty.hidden = events.length > 0;
    load.hidden = !events.length;
    const workload = workloadView(groups);
    if (workload !== lastWorkload) {
      const savedTrack = loadData.querySelector('.shift-load-track')?.scrollLeft;
      loadData.innerHTML = workload;
      lastWorkload = workload;
      const track = loadData.querySelector('.shift-load-track');
      if (track && savedTrack) track.scrollLeft = savedTrack;
      if (loadFocus) (loadData.querySelector(`[data-load-hour="${CSS.escape(loadFocus)}"]`) ?? heading).focus({ preventScroll: true });
    }
    if (focused) {
      const item = focused.id ? list.querySelector('#' + CSS.escape(focused.id)) : [...list.querySelectorAll('[data-plan-booking]')].find(link =>
        link.dataset.planBooking === focused.planBooking && link.dataset.eventKind === focused.eventKind);
      (item ?? heading).focus({ preventScroll: true });
    }
  }

  date.addEventListener('change', () => { selection = date.value; draw(true); });
  station.addEventListener('change', () => { place = station.value; draw(true); });
  todayButton.addEventListener('click', () => { selection = ''; draw(true); });
  tomorrowButton.addEventListener('click', () => { selection = dayOffset(dateKey(Date.now()), 1); draw(true); });
  loadData.addEventListener('click', event => {
    const button = event.target.closest('[data-load-hour]');
    if (!button) return;
    const target = list.querySelector('#' + CSS.escape(button.getAttribute('aria-controls')));
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start', behavior: motionAllowed() ? 'smooth' : 'instant' });
  });
  draw(false);
  const clock = setInterval(() => { if (!document.hidden) draw(false); }, 15_000);
  const disposeRefresh = mountShiftRefresh(root, latest => { bookings = latest; draw(false); });
  return () => { clearInterval(clock); disposeRefresh(); };
}
