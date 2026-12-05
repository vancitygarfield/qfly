import { api } from './api.js';
import { tripSummary } from './achievements.js';
import { dateKey, formatDate, formatDateTime, formatTripDistance } from './rentals.js';
import { escapeHtml, icon } from './views.js';

const dayMs = 86_400_000;
const period = 30;

export function fleetActivityPanel() {
  return `<section class="fleet-activity" aria-label="Поездки велосипеда за 30 дней" data-fleet-activity>
    <h3>${icon('chart')} Поездки за 30 дней</h3><div data-fleet-activity-data></div>
  </section>`;
}

function elapsedLabel(elapsed) {
  const minutes = Math.floor(elapsed / 60_000);
  if (elapsed > 0 && !minutes) return 'Меньше минуты';
  return [Math.floor(minutes / 60) ? Math.floor(minutes / 60) + ' ч' : '', minutes % 60 || !minutes ? minutes % 60 + ' мин' : ''].filter(Boolean).join(' ');
}

function activityData(bookings, bikeId, now) {
  const start = now - (period - 1) * dayMs;
  const first = dateKey(start);
  const last = dateKey(now);
  const rows = bookings.filter(ride => ride.bikeId === bikeId && ride.status === 'returned' &&
    Number.isFinite(ride.returnedAt) && ride.returnedAt >= start - dayMs && ride.returnedAt <= now && dateKey(ride.returnedAt) >= first);
  const counts = new Map();
  let recent;
  for (const ride of rows) {
    const day = dateKey(ride.returnedAt);
    counts.set(day, (counts.get(day) ?? 0) + 1);
    if (!recent || ride.returnedAt > recent.returnedAt) recent = ride;
  }
  const intervals = Array.from({ length: period / 5 }, (_, index) => {
    const from = start + index * 5 * dayMs;
    const to = from + 4 * dayMs;
    const count = Array.from({ length: 5 }, (_, day) => counts.get(dateKey(from + day * dayMs)) ?? 0)
      .reduce((sum, value) => sum + value, 0);
    return { from, to, count };
  });
  return { summary: tripSummary(rows), recent, intervals, first, last };
}

function coverage(recorded, completed) {
  return recorded !== completed ? `<small>${recorded} из ${completed}</small>` : '';
}

function activityView(data, bikeId, href) {
  const { summary, recent, first, last, intervals } = data;
  if (!recent) return '<p class="fleet-activity-empty">За этот период возвратов нет.</p>';
  const { completed, measured, meters, timed, elapsed } = summary;
  const history = (from, to) => href('/staff/history?' + new URLSearchParams({ bike: bikeId, status: 'returned', from, to }));
  const maximum = Math.max(...intervals.map(item => item.count));
  return `<dl class="fleet-activity-metrics"><div><dt>Возвраты</dt><dd>${completed}</dd></div>
    <div><dt>Время в прокате</dt><dd>${timed ? elapsedLabel(elapsed) : 'Нет данных'}${coverage(timed, completed)}</dd></div>
    <div><dt>Пробег</dt><dd>${measured ? formatTripDistance(meters) : 'Нет данных'}${coverage(measured, completed)}</dd></div></dl>
    <ol class="fleet-activity-chart" aria-label="Возвраты за каждые пять дней">${intervals.map(({ from, to, count }) => {
      const label = `${formatDate(from)} — ${formatDate(to)}, возвратов ${count}`;
      const day = dateKey(to).slice(5).split('-').reverse().join('.');
      const content = `<strong aria-hidden="true">${count}</strong><span aria-hidden="true"><i style="--activity-height:${count / maximum * 100}%"></i></span><small aria-hidden="true">${day}</small>`;
      return count ? `<li><a href="${escapeHtml(history(dateKey(from), dateKey(to)))}" aria-label="${escapeHtml(label)}">${content}</a></li>`
        : `<li><div><span class="sr-only">${escapeHtml(label)}</span>${content}</div></li>`;
    }).join('')}</ol>
    <div class="fleet-activity-bottom"><p>Последний возврат <time datetime="${new Date(recent.returnedAt).toISOString()}">${formatDateTime(recent.returnedAt)}</time></p>
      <a href="${escapeHtml(history(first, last))}">Журнал за 30 дней ${icon('arrow')}</a></div>`;
}

export function fleetActivityLoader(href, now) {
  const requests = new Map();
  return async function load(card, bikeId) {
    const body = card.querySelector('[data-fleet-activity-data]');
    if (!body || body.dataset.state === 'loading' || body.dataset.state === 'ready') return;
    body.dataset.state = 'loading';
    body.innerHTML = '<p class="fleet-activity-empty" role="status">Загружаем поездки…</p>';
    if (!requests.has(bikeId)) requests.set(bikeId, Promise.resolve().then(() => api.staffBookings({ bikeId, reportSince: now - period * dayMs })));
    const pending = requests.get(bikeId);
    try {
      const bookings = await pending;
      if (!body.isConnected) return;
      body.innerHTML = activityView(activityData(bookings, bikeId, now), bikeId, href);
      body.dataset.state = 'ready';
    } catch {
      if (requests.get(bikeId) === pending) requests.delete(bikeId);
      if (!body.isConnected) return;
      body.dataset.state = 'error';
      body.innerHTML = '<p class="fleet-activity-empty" role="status">Поездки временно недоступны.</p><button type="button" class="button button-outline">Повторить загрузку поездок</button>';
      body.querySelector('button').addEventListener('click', () => {
        card.querySelector(':scope > summary').focus({ preventScroll: true });
        void load(card, bikeId);
      });
    }
  };
}
