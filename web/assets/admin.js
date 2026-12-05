import { staffActions } from './booking.js';
import { options } from './rental-fields.js';
import { bookingState, dateKey, formatDate, formatDateTime, formatTime, money, pickupOpensAt, stationById, stations, types } from './rentals.js';
import { escapeHtml, icon } from './views.js';
import { renterContactPanel } from './staff-renter-contact.js';
import { mountShiftRefresh } from './staff-shift-data.js';

const queues = {
  overdue: { title: 'Просрочка', symbol: 'alert' },
  ready: { title: 'К выдаче', symbol: 'check' },
  soon: { title: 'Возврат до 15 мин', symbol: 'clock' },
  riding: { title: 'Возврат позже', symbol: 'bike' },
  later: { title: 'Выдачи позже', symbol: 'calendar' },
};
const priority = Object.keys(queues);
const filters = [['', 'Все'], ...Object.entries(queues).map(([key, queue]) => [key, queue.title])];
const pageSize = 12;
const returnSoon = 15 * 60_000;
const stationName = (id) => stationById(id)?.name || id;
const focusTitles = {
  overdue: 'Просрочен возврат', ready: 'Можно выдать', soon: 'Скоро возврат',
  riding: 'Ближайший возврат', later: 'Следующая выдача',
};

function queueFor(booking, now) {
  const state = bookingState(booking, now);
  if (state === 'picked_up') {
    if (booking.endsAt <= now) return 'overdue';
    return booking.endsAt - now <= returnSoon ? 'soon' : 'riding';
  }
  if (state === 'booked') return pickupOpensAt(booking) <= now ? 'ready' : 'later';
  return null;
}

export function adminView(notice) {
  const now = Date.now();
  return `<section class="container ops-page ops-shift">
    <header class="ops-shift-head">
      <div class="ops-title ops-shift-title"><div><h1>Обзор смены</h1>
        <p><time datetime="${dateKey(now)}">${formatDate(now)}</time> · Время Астаны</p></div>
        <button class="button button-outline" type="button" data-shift-refresh aria-label="Обновить">${icon('refresh')} <span>Обновить</span></button>
      </div>
      <div class="ops-shift-tools">
        <div class="ops-shift-actions">
          <a class="button button-primary" href="/staff/scan">${icon('scan')} <span>Сканер билетов</span></a>
          <a class="button button-outline" href="/staff/plan" data-shift-plan-link>${icon('calendar')} <span>План смены</span></a>
          <a class="button button-outline" href="/staff/reports">${icon('tool')} <span>Неисправности</span></a>
        </div>
        <p class="ops-freshness" data-shift-freshness data-state="current" role="status">Обновлено в ${formatTime(now)}</p>
      </div>
    </header>
    ${notice ? `<p class="ops-notice" data-shift-notice tabindex="-1" role="status">${icon('check')} ${escapeHtml(notice)}</p>` : ''}
    <div class="ops-columns"><section class="ops-panel ops-work">
      <div class="ops-panel-head"><h2 tabindex="-1">Очередь операций</h2><span class="ops-count" data-queue-count role="status"></span></div>
      <label class="ops-mobile-station">Станция<select aria-label="Станция" data-queue-station></select></label>
      <a class="ops-focus" data-queue-focus hidden><span class="ops-focus-icon" aria-hidden="true"></span>
        <span class="ops-focus-copy"><strong></strong><small></small></span>${icon('arrow')}</a>
      <div class="ops-queue-filters" role="group" aria-label="Фильтры очереди">${filters.map(([key, title]) =>
        `<button type="button" data-queue="${key}" aria-pressed="${!key}"><span>${title}</span><strong data-count></strong></button>`).join('')}</div>
      <div class="ops-search"><label>${icon('search')}<input type="search" data-queue-search aria-label="Поиск по велосипеду, брони или станции" placeholder="Велосипед, бронь или станция"></label></div>
      <div class="ops-filter-note"><span data-queue-caption></span><button type="button" data-clear-queue>Сбросить фильтры</button></div>
      <ul class="ops-queue" data-queue-list></ul>
      <div class="ops-empty ops-queue-empty" data-queue-empty><span class="feature-icon">${icon('calendar')}</span><div><strong></strong><p></p></div></div>
      <button class="button button-outline ops-more" type="button" data-queue-more>Показать ещё</button>
    </section><aside class="ops-panel ops-stations">
      <div class="ops-panel-head"><h2>Станции</h2>${icon('pin')}</div>
      <p>Активные брони по станциям</p><div data-station-list></div>
    </aside></div></section>`;
}

function focusBooking(rows, link, href, now) {
  const next = priority.slice(0, 3).map(key => rows.get(key)).find(Boolean)
    ?? [rows.get('riding'), rows.get('later')].filter(Boolean).sort((a, b) => a.due - b.due)[0];
  link.hidden = !next;
  if (!next) return;
  const { queue, due, booking } = next;
  const title = focusTitles[queue];
  const time = (dateKey(due) === dateKey(now) ? '' : formatDate(due) + ', ') + formatTime(due);
  const summary = `${stationName(booking.stationId)} · ${booking.bikeId.toUpperCase()} · ${time}`;
  if (link.dataset.kind !== queue) {
    link.dataset.kind = queue;
    link.querySelector('.ops-focus-icon').innerHTML = icon(queues[queue].symbol);
    link.querySelector('strong').textContent = title;
  }
  const description = link.querySelector('small');
  if (description.textContent !== summary) description.textContent = summary;
  const target = href('/booking/' + encodeURIComponent(booking.id));
  if (link.getAttribute('href') !== target) link.href = target;
}

function queueTiming(queue, due, now) {
  if (queue === 'ready') return 'Можно выдать';
  const minutes = queue === 'overdue' ? Math.floor((now - due) / 60_000) : Math.ceil((due - now) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  const rest = minutes % 60;
  const interval = days ? days + ' д' + (hours ? ' ' + hours + ' ч' : '')
    : hours ? hours + ' ч' + (rest ? ' ' + rest + ' мин' : '') : minutes ? minutes + ' мин' : '< 1 мин';
  return (queue === 'overdue' ? 'Просрочка ' : queue === 'later' ? 'Выдача через ' : 'До возврата ') + interval;
}

function queueRow({booking, queue, due}, href, now) {
  const { id, stationId, bikeId, type } = booking;
  const { symbol } = queues[queue];
  const when = dateKey(due) === dateKey(now) ? formatTime(due) : formatDate(due) + ', ' + formatTime(due);
  const timing = { ready: 'Начало', later: 'Выдача с', overdue: 'Срок возврата', soon: 'Вернуть до', riding: 'Вернуть до' };
  return `<li data-starts-at="${booking.startsAt}" data-ends-at="${booking.endsAt}"><details class="ops-record" data-id="${escapeHtml(id)}" data-kind="${queue}">
    <summary><span class="ops-record-icon">${icon(types[type]?.icon || 'bike')}</span>
      <span class="ops-bike"><strong>${escapeHtml(bikeId.toUpperCase())}</strong><small><span>${escapeHtml(stationName(stationId))}</span><span>№ ${escapeHtml(id.slice(0, 8).toUpperCase())}</span></small></span>
      <span class="ops-timing"><span class="ops-status">${icon(symbol)} <span data-queue-time>${escapeHtml(queueTiming(queue, due, now))}</span></span><small>${timing[queue]} ${when}</small></span>
      <i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="ops-record-body"><dl class="ops-record-facts">
      <div><dt>Начало по брони</dt><dd>${formatDateTime(booking.startsAt)}</dd></div>
      <div><dt>Вернуть до</dt><dd>${formatDateTime(booking.endsAt)}</dd></div>
      <div><dt>Велосипед и тариф</dt><dd>${escapeHtml(types[type]?.name ?? type)} · ${booking.hours} ч · ${money(booking.total)}</dd></div>
      <div><dt>Бронь</dt><dd><a href="${escapeHtml(href('/booking/' + encodeURIComponent(id)))}">№ ${escapeHtml(id.slice(0, 8).toUpperCase())}</a></dd></div>
      </dl>
      <div class="record-actions">${staffActions(booking)}</div>
      ${renterContactPanel(id)}
      <a href="${escapeHtml(href('/staff/history?q=' + encodeURIComponent(id)))}">История брони</a></div>
    </details></li>`;
}

export function mountAdmin(root, bookings, params, href, returnBooking) {
  const search = root.querySelector('[data-queue-search]');
  const list = root.querySelector('[data-queue-list]');
  const more = root.querySelector('[data-queue-more]');
  const empty = root.querySelector('[data-queue-empty]');
  const clear = root.querySelector('[data-clear-queue]');
  const tiles = [...root.querySelectorAll('[data-queue]')];
  const stationList = root.querySelector('[data-station-list]');
  const stationSelect = root.querySelector('[data-queue-station]');
  const plan = root.querySelector('[data-shift-plan-link]');
  const date = root.querySelector('.ops-shift-title time');
  const focusLink = root.querySelector('[data-queue-focus]');
  const count = root.querySelector('[data-queue-count]');
  const caption = root.querySelector('[data-queue-caption]');
  let filter = priority.includes(params.get('queue')) ? params.get('queue') : '';
  let active = bookings;
  const ids = () => new Set([...stations.map(row => row.id), ...active.map(row => row.stationId)]);
  let station = ids().has(params.get('station')) ? params.get('station') : '';
  let limit = pageSize;
  let lastStationMarkup = '';
  search.value = window.history.state?.queueSearch || '';

  function paint() {
    const now = Date.now();
    plan.href = href('/staff/plan' + (station ? '?' + new URLSearchParams({ station }) : ''));
    const today = dateKey(now);
    if (date.dateTime !== today) { date.dateTime = today; date.textContent = formatDate(now); }
    const rows = [];
    const counts = Object.fromEntries(['', ...priority].map(key => [key, 0]));
    const nextByQueue = new Map();
    const byStation = new Map([...ids()].map(id => [id, 0]));
    if (station && !byStation.has(station)) byStation.set(station, 0);
    const term = search.value.trim().toLowerCase().replace(/^№\s*/, '');
    for (const booking of active) {
      const queue = queueFor(booking, now);
      if (!queue) continue;
      byStation.set(booking.stationId, (byStation.get(booking.stationId) ?? 0) + 1);
      if (station && booking.stationId !== station) continue;
      counts[queue]++;
      counts['']++;
      const due = queue === 'later' ? pickupOpensAt(booking) : queue === 'ready' ? booking.startsAt : booking.endsAt;
      const current = nextByQueue.get(queue);
      if (!current || current.due > due) nextByQueue.set(queue, {booking, queue, due});
      if (filter && filter !== queue) continue;
      if (term && ![booking.bikeId, booking.id, stationName(booking.stationId)].some(value => value.toLowerCase().includes(term))) continue;
      rows.push({booking, queue, due});
    }
    rows.sort((a, b) => priority.indexOf(a.queue) - priority.indexOf(b.queue) || a.due - b.due || a.booking.id.localeCompare(b.booking.id));
    for (const tile of tiles) {
      tile.setAttribute('aria-pressed', String(tile.dataset.queue === filter));
      tile.querySelector('[data-count]').textContent = counts[tile.dataset.queue];
    }
    const stationRows = [['', 'Все станции', [...byStation.values()].reduce((a, b) => a + b, 0)],
      ...[...byStation].sort((a, b) => b[1] - a[1] || stationName(a[0]).localeCompare(stationName(b[0]), 'ru'))
        .map(([id, count]) => [id, stationName(id), count])];
    const stationMarkup = stationRows.map(([id, title, count]) =>
      `<button type="button" data-station="${escapeHtml(id)}" aria-pressed="${station === id}"><span>${escapeHtml(title)}</span><b>${count}</b></button>`).join('');
    if (lastStationMarkup !== stationMarkup) {
      const focused = stationList.contains(document.activeElement) ? document.activeElement.dataset.station : undefined;
      stationList.innerHTML = stationMarkup;
      lastStationMarkup = stationMarkup;
      stationSelect.innerHTML = options(stationRows.map(([id, name, count]) => [id, name + ' · ' + count]), station);
      if (focused !== undefined) [...stationList.children].find(el => el.dataset.station === focused)?.focus({preventScroll:true});
    }
    if (count.textContent !== String(rows.length)) count.textContent = rows.length;
    if (!filter && !term) focusBooking(nextByQueue, focusLink, href, now);
    else focusLink.hidden = true;
    const filtered = Boolean(term || station || filter);
    const selection = [station && stationName(station), filter && queues[filter].title].filter(Boolean).join(' · ');
    caption.textContent = selection || (term ? 'Результаты поиска' : 'Все станции');
    clear.hidden = !filtered;
    more.hidden = rows.length <= limit;
    empty.hidden = Boolean(rows.length);
    if (!rows.length) {
      empty.querySelector('strong').textContent = filtered ? 'Операций не найдено' : 'Смена без активных броней';
      empty.querySelector('p').textContent = filtered ? 'Уточните поиск или сбросьте фильтры.' : 'Новые выдачи и возвраты появятся в очереди автоматически.';
    }
    if (returnBooking) {
      const index = rows.findIndex(row => row.booking.id === returnBooking);
      if (index >= limit) limit = pageSize * Math.ceil((index + 1) / pageSize);
      returnBooking = null;
    }
    const visible = rows.slice(0, limit);
    // Keep open forms and typed mileage when the clock ticks or more rows are shown.
    const existing = new Map([...list.children].map(li => [li.firstElementChild.dataset.id, li]));
    for (const [index, row] of visible.entries()) {
      let li = existing.get(row.booking.id);
      existing.delete(row.booking.id);
      let refocus = false;
      const rescheduled = li && (Number(li.dataset.startsAt) !== row.booking.startsAt || Number(li.dataset.endsAt) !== row.booking.endsAt);
      if (!li || rescheduled || li.firstElementChild.dataset.kind !== row.queue || li.dataset.day !== today) {
        const template = document.createElement('template');
        template.innerHTML = queueRow(row, href, now);
        const next = template.content.firstElementChild;
        if (rescheduled) {
          refocus = li.contains(document.activeElement);
          next.firstElementChild.open = li.firstElementChild.open;
          li.replaceWith(next);
          li = next;
        } else if (li) {
          if (li.firstElementChild.dataset.kind !== row.queue && row.queue === 'ready')
            li.querySelector('.record-actions').replaceWith(next.querySelector('.record-actions'));
          li.firstElementChild.dataset.kind = row.queue;
          li.querySelector('summary').innerHTML = next.querySelector('summary').innerHTML;
        } else {
          li = next;
        }
        li.dataset.day = today;
      } else {
        const time = li.querySelector('[data-queue-time]');
        const label = queueTiming(row.queue, row.due, now);
        if (time.textContent !== label) time.textContent = label;
      }
      if (list.children[index] !== li) list.insertBefore(li, list.children[index] ?? null);
      if (refocus) li.querySelector('summary').focus({ preventScroll: true });
    }
    for (const li of existing.values()) {
      if (li.contains(document.activeElement)) root.querySelector('.ops-work h2').focus({ preventScroll: true });
      li.remove();
    }
  }

  function change() {
    limit = pageSize;
    const query = new URLSearchParams();
    if (filter) query.set('queue', filter);
    if (station) query.set('station', station);
    window.history.replaceState({ ...window.history.state, queueSearch: search.value }, '', href('/staff' + (query.size ? '?' + query : '')));
    paint();
  }
  for (const tile of tiles) tile.addEventListener('click', () => { filter = filter === tile.dataset.queue ? '' : tile.dataset.queue; change(); });
  stationList.addEventListener('click', event => {
    const button = event.target.closest('[data-station]');
    if (button) { station = button.dataset.station; change(); }
  });
  stationSelect.addEventListener('change', () => { station = stationSelect.value; change(); });
  clear.addEventListener('click', () => { filter = ''; station = ''; search.value = ''; change(); search.focus(); });
  search.addEventListener('input', change);
  more.addEventListener('click', () => { limit += pageSize; paint(); });
  paint();
  const disposeRefresh = mountShiftRefresh(root, latest => { active = latest; paint(); });
  const interval = setInterval(paint, 15_000);
  return () => {
    clearInterval(interval);
    disposeRefresh();
  };
}
