import { tripSummary } from './achievements.js';
import { dateKey, formatDate, formatTime, formatTripDistance, formatTripHours, money, stationById } from './rentals.js';
import { escapeHtml, icon } from './views.js';
import { animateUpdate } from './motion.js';

const dayMs = 86_400_000;
const weekMs = 7 * dayMs;
const tripsPerPage = 3;
const periods = { week: 8, month: 6 };
const weekFormat = new Intl.DateTimeFormat('ru-KZ', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const monthFormat = new Intl.DateTimeFormat('ru-KZ', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const weekTick = new Intl.DateTimeFormat('ru-KZ', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });
const monthTick = new Intl.DateTimeFormat('ru-KZ', { timeZone: 'UTC', month: 'short' });
const rangeFormat = new Intl.DateTimeFormat('ru-KZ', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const metrics = {
  distance: { title: 'Пробег', field: 'meters', recorded: 'measured', format: formatTripDistance, empty: 'Пробег не записан', coverage: 'Пробег записан' },
  time: { title: 'Время', field: 'elapsed', recorded: 'timed', format: formatTripHours, empty: 'Время не записано', coverage: 'Время записано' },
  rides: { title: 'Поездки', field: 'completed', recorded: 'completed', format: n => n.toLocaleString('ru-KZ') },
  cost: { title: 'Стоимость', label: 'По тарифам', field: 'tariffTotal', recorded: 'priced', format: money,
    empty: 'Стоимость не записана', coverage: 'Стоимость записана' },
};

// Dates are already in the service time zone. Use UTC for calendar arithmetic on those dates.
const calendarDate = time => new Date(dateKey(time));
const weekStart = date => date.getTime() - (date.getUTCDay() + 6) % 7 * dayMs;
const monthStart = (date, offset = 0) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1);

const monthIndex = date => date.getUTCFullYear() * 12 + date.getUTCMonth();
const periodStart = (date, period) => period === 'week' ? weekStart(date) : monthStart(date);
const periodKey = time => new Date(time).toISOString().slice(0, 10);
const monthOffset = (start, amount) => monthStart(new Date(start), amount);
const periodOffset = (start, amount, period) => period === 'week' ? start + amount * weekMs : monthOffset(start, amount);
const periodEnd = (start, period) => periodOffset(start, 1, period) - dayMs;
const periodsBetween = (first, second, period) => period === 'week' ? (weekStart(second) - weekStart(first)) / weekMs
  : monthIndex(second) - monthIndex(first);

function mileageSeries(trips, end, period) {
  const weekly = period === 'week';
  const size = periods[period];
  const groups = new Map();
  for (let offset = 1 - size; offset <= 0; offset++) {
    const start = periodOffset(end, offset, period);
    const label = weekly ? weekFormat.formatRange(start, start + 6 * dayMs) : monthFormat.format(start);
    const tick = (weekly ? weekTick : monthTick).format(start).replace(/\.$/, '');
    groups.set(start, { start, key: periodKey(start), label, tick, trips: [] });
  }
  const firstDay = weekly ? weekStart : monthStart;
  for (const { date, booking } of trips) groups.get(firstDay(date))?.trips.push(booking);
  return [...groups.values()].map(bucket => ({ ...bucket, totals: tripSummary(bucket.trips) }));
}

function selectWindow(data, key) {
  const { period, today, trips } = data;
  const current = periodStart(today, period);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(key) ? new Date(key) : today;
  const valid = Number.isFinite(date.getTime()) && (date === today || periodKey(date) === key);
  const earliest = trips.at(-1)?.date ?? today;
  const size = periods[period];
  const lastPage = Math.floor(periodsBetween(earliest, today, period) / size);
  const offset = valid ? Math.floor(periodsBetween(date, today, period) / size) : 0;
  const page = Math.max(0, Math.min(lastPage, offset));
  const end = periodOffset(current, -page * size, period);
  const series = mileageSeries(trips, end, period);
  const selected = series.find(bucket => valid && bucket.start === periodStart(date, period)) ?? series.at(-1);
  return {
    current, series, selected, label: rangeFormat.formatRange(series[0].start, periodEnd(end, period)),
    previous: page < lastPage ? periodKey(periodOffset(end, -size, period)) : '',
    next: page > 0 ? periodKey(periodOffset(end, size, period)) : '',
  };
}

export function prepareMileageChart(bookings, params, now = Date.now()) {
  const period = params.get('period') === 'month' ? 'month' : 'week';
  const requestedMetric = params.get('metric');
  const metric = Object.hasOwn(metrics, requestedMetric) ? requestedMetric : 'distance';
  const trips = [];
  let undated = false;
  for (const booking of bookings) {
    if (booking.status !== 'returned') continue;
    const at = booking.returnedAt;
    if (!Number.isFinite(at) || Math.abs(at) > 8.64e15) { undated = true; continue; }
    if (at <= now) trips.push({ date: calendarDate(at), booking });
  }
  trips.sort((a, b) => b.booking.returnedAt - a.booking.returnedAt || a.booking.id.localeCompare(b.booking.id));
  const data = { period, metric, trips, today: calendarDate(now), undated };
  return { ...data, window: selectWindow(data, params.get('bucket')) };
}

function reading(totals, metric) {
  const item = metrics[metric];
  const recorded = totals[item.recorded];
  const value = totals[item.field];
  const missing = Boolean(totals.completed && !recorded);
  const note = recorded && recorded < totals.completed ? `${item.coverage} у ${recorded} из ${totals.completed} поездок` : '';
  return { value, missing, text: missing ? item.empty : item.format(value), note };
}

function chartPlot(series, metric, selected, period) {
  if (!series.some(bucket => bucket.totals.completed)) return '<p class="mileage-empty">За этот период нет завершённых поездок.</p>';
  const peak = Math.max(1, ...series.map(bucket => bucket.totals[metrics[metric].field]));
  return `<div class="mileage-bars" role="group" aria-label="Выбрать ${period === 'week' ? 'неделю' : 'месяц'}">
    ${series.map(bucket => {
      const item = reading(bucket.totals, metric);
      const height = item.value ? Math.max(1, item.value / peak * 100) : 0;
      return `<button type="button" class="mileage-bucket" aria-pressed="${bucket === selected}" data-bucket-start="${bucket.key}"${bucket === selected ? '' : ' tabindex="-1"'}
        aria-label="${escapeHtml([bucket.tick, bucket.label, item.text, item.note].filter(Boolean).join(', '))}">
        <span class="mileage-column" aria-hidden="true"${item.missing ? ' data-unrecorded' : ''}><span${item.missing ? '' : ` style="height: ${height}%"`}></span></span>
        <span class="mileage-tick">${escapeHtml(bucket.tick)}</span></button>`;
    }).join('')}</div>`;
}

function comparisonView(data, bucket) {
  const { metric, period, trips, today } = data;
  const previousStart = periodOffset(bucket.start, -1, period);
  const previousEnd = periodEnd(previousStart, period);
  const current = bucket.start === data.window.current;
  const days = current ? Math.min((today.getTime() - bucket.start) / dayMs, (previousEnd - previousStart) / dayMs + 1) : undefined;
  if (!trips.length || days === 0) return '';
  const chosenEnd = current ? bucket.start + (days - 1) * dayMs : periodEnd(bucket.start, period);
  const comparedEnd = current ? previousStart + (days - 1) * dayMs : previousEnd;
  const totals = (start, end) => tripSummary(trips.filter(({ date }) => date >= start && date <= end).map(({ booking }) => booking));
  const first = current ? totals(bucket.start, chosenEnd) : bucket.totals;
  const second = totals(previousStart, comparedEnd);
  if (!first.completed && !second.completed) return '';
  const firstReading = reading(first, metric);
  const secondReading = reading(second, metric);
  const difference = firstReading.value - secondReading.value;
  const comparable = ![firstReading, secondReading].some(item => item.missing || item.note);
  const delta = comparable ? `${difference > 0 ? '+' : difference < 0 ? '−' : ''}${metrics[metric].format(Math.abs(difference))}` : '';
  const column = (label, start, end, item) => `<div><dt>${label}<small>${escapeHtml(weekFormat.formatRange(start, end))}</small></dt>
    <dd>${escapeHtml(item.text)}${item.note ? `<small>${escapeHtml(item.note)}</small>` : ''}</dd></div>`;
  return `<section class="mileage-comparison" aria-label="Сравнение с предыдущим периодом" data-mileage-comparison>
    <header><strong>Сравнение периодов</strong>${delta ? `<span data-mileage-difference>Разница ${escapeHtml(delta)}</span>` : ''}</header>
    ${current ? `<p>Полных дней для сравнения · ${days}</p>` : ''}
    <dl>${column('Выбранный период', bucket.start, chosenEnd, firstReading)}${column('Предыдущий период', previousStart, comparedEnd, secondReading)}</dl>
  </section>`;
}

function bucketSummary(data, bucket) {
  const { metric } = data;
  const { text, note } = reading(bucket.totals, metric);
  const extras = Object.entries(metrics).filter(([key]) => key !== metric).map(([key, item]) => {
    const data = reading(bucket.totals, key);
    return `<div><dt>${item.label || item.title}</dt><dd${data.missing ? ' class="mileage-missing"' : ''}>${escapeHtml(data.text)}
      ${data.note ? `<small>У ${bucket.totals[item.recorded]} из ${bucket.totals.completed} поездок</small>` : ''}</dd></div>`;
  }).join('');
  const description = [note, metric === 'cost' ? 'Стоимость по сохранённым тарифам.' : ''].filter(Boolean).join(' · ');
  return `<p class="mileage-reading"><span data-mileage-label>${escapeHtml(bucket.label)}</span>
    <strong data-mileage-value>${escapeHtml(text)}</strong><small data-mileage-note>${escapeHtml(description)}</small></p>
    <dl class="mileage-breakdown" aria-label="Другие показатели периода">${extras}</dl>${comparisonView(data, bucket)}`;
}

function tripList(bucket, metric, href, limit) {
  if (!bucket.trips.length) return '<p class="mileage-trips-empty">В этом интервале нет завершённых поездок.</p>';
  const visible = bucket.trips.slice(0, limit);
  const rowMetric = metric === 'rides' ? 'distance' : metric;
  const rows = visible.map(booking => {
    const station = stationById(booking.stationId)?.name ?? booking.stationId;
    const value = reading(tripSummary([booking]), rowMetric);
    const time = formatDate(booking.returnedAt) + ' · ' + formatTime(booking.returnedAt);
    return `<li><a href="${escapeHtml(href('/booking/' + encodeURIComponent(booking.id)))}" class="mileage-trip" data-chart-trip="${escapeHtml(booking.id)}">
      <span><strong>${escapeHtml(station)}</strong><time datetime="${new Date(booking.returnedAt).toISOString()}">${time}</time></span>
      <span class="${value.missing ? 'mileage-trip-missing' : ''}">${escapeHtml(value.missing ? 'Без данных' : value.text)}</span>${icon('arrow')}</a></li>`;
  }).join('');
  return `<ul class="mileage-trip-rows">${rows}</ul>${visible.length < bucket.trips.length ? `
    <button type="button" class="button button-outline" data-mileage-more>Показать ещё поездки</button>
    <small>Показано ${visible.length} из ${bucket.trips.length}</small>` : ''}`;
}

function panelContent(data, href, limit) {
  const { period, window: { series, selected, label, previous, next } } = data;
  const hasTrips = series.some(bucket => bucket.totals.completed);
  return `<div class="mileage-period-range">
    <p class="mileage-caption" data-mileage-caption tabindex="-1">${escapeHtml(label)}</p>
    ${previous || next ? `<div role="group" aria-label="Архив графика">
      <button type="button" data-mileage-range="previous" aria-label="Более ранний период"${previous ? '' : ' disabled'}>${icon('arrow')}</button>
      <button type="button" data-mileage-range="next" aria-label="Более поздний период"${next ? '' : ' disabled'}>${icon('arrow')}</button>
    </div>` : ''}</div>
    ${chartPlot(series, data.metric, selected, period)}
    ${hasTrips ? `<div data-mileage-summary aria-live="polite">${bucketSummary(data, selected)}</div>
      <section class="mileage-trips" aria-labelledby="mileage-trips-${period}">
        <h4 id="mileage-trips-${period}">Поездки за период</h4>
        <div data-mileage-trips>${tripList(selected, data.metric, href, limit)}</div>
      </section>` : ''}`;
}

export function mileageChart(data) {
  return `<section class="card mileage-chart" data-mileage-chart aria-labelledby="mileage-chart-title">
    <div class="mileage-heading">
      <h3 id="mileage-chart-title">Динамика поездок</h3>
      <div class="mileage-switch" role="group" aria-label="Период графика">
        ${[['week', 'Недели'], ['month', 'Месяцы']].map(([period, text]) =>
          `<button type="button" data-mileage-period="${period}" aria-controls="mileage-${period}" aria-pressed="${data.period === period}">${text}</button>`).join('')}
      </div>
    </div>
    <div class="mileage-metrics" role="group" aria-label="Показатель графика">
      ${Object.entries(metrics).map(([key, {title}]) => `<button type="button" data-mileage-metric="${key}" aria-pressed="${data.metric === key}">${title}</button>`).join('')}
    </div>
    ${Object.keys(periods).map(period => `<div id="mileage-${period}" data-mileage-panel="${period}"${data.period === period ? '' : ' hidden'}>
      ${data.period === period ? panelContent(data, path => path, tripsPerPage) : ''}</div>`).join('')}
    <p class="sr-only" role="status" data-mileage-range-status></p>
    ${data.undated ? '<p class="mileage-undated">Поездки без даты возврата учтены только в общей статистике.</p>' : ''}
  </section>`;
}

export function mountMileageChart(root, initial, href, onChange, returnId) {
  const chart = root.querySelector('[data-mileage-chart]');
  if (!chart) return;
  const data = { ...initial };
  const panels = new Map([...chart.querySelectorAll('[data-mileage-panel]')].map(panel => [panel.dataset.mileagePanel, panel]));
  const rangeStatus = chart.querySelector('[data-mileage-range-status]');
  let limit = tripsPerPage;
  const activePanel = () => panels.get(data.period);
  function revealBucket() {
    const plot = activePanel().querySelector('.mileage-bars');
    const selected = plot?.querySelector('[aria-pressed="true"]');
    if (!selected || plot.scrollWidth <= plot.clientWidth) return;
    const view = plot.getBoundingClientRect();
    const bar = selected.getBoundingClientRect();
    if (bar.left < view.left) plot.scrollLeft += bar.left - view.left;
    else if (bar.right > view.right) plot.scrollLeft += bar.right - view.right;
  }
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(revealBucket) : null;
  resize?.observe(chart);
  revealBucket();
  function paintTrips() {
    const list = activePanel().querySelector('[data-mileage-trips]');
    if (list) list.innerHTML = tripList(data.window.selected, data.metric, href, limit);
    return list;
  }
  function showPanel() {
    const panel = activePanel();
    panel.innerHTML = panelContent(data, href, limit);
    panel.hidden = false;
    const plot = panel.querySelector('.mileage-bars');
    if (plot) animateUpdate(plot);
    revealBucket();
    return panel;
  }
  function remember() {
    const selected = data.window.selected;
    onChange({ period: data.period, metric: data.metric, bucket: selected.start === data.window.current ? null : selected.key });
  }
  if (returnId) {
    const index = data.window.selected.trips.findIndex(booking => booking.id === returnId);
    if (index >= limit) {
      limit = Math.ceil((index + 1) / tripsPerPage) * tripsPerPage;
      paintTrips();
    }
    const link = chart.querySelector(`[data-chart-trip="${CSS.escape(returnId)}"]`);
    (link ?? chart.querySelector('[data-bucket-start][aria-pressed="true"]'))?.focus();
  }
  chart.addEventListener('keydown', event => {
    const bucket = event.target.closest('[data-bucket-start]');
    if (!bucket || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const choices = [...bucket.parentElement.children];
    const index = choices.indexOf(bucket);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1
      : Math.max(0, Math.min(choices.length - 1, index + (event.key === 'ArrowLeft' ? -1 : 1)));
    event.preventDefault();
    choices[next].click();
    choices[next].focus();
  });
  chart.addEventListener('click', event => {
    if (event.target.closest('[data-mileage-more]')) {
      const index = limit;
      limit += tripsPerPage;
      paintTrips()?.querySelectorAll('[data-chart-trip]')[index]?.focus();
      return;
    }
    const button = event.target.closest('button[data-mileage-metric], button[data-mileage-period], button[data-bucket-start], button[data-mileage-range]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    const { mileageMetric: metric, mileagePeriod: period, bucketStart: bucket, mileageRange: direction } = button.dataset;
    if (direction) {
      const key = data.window[direction];
      if (!key) return;
      limit = tripsPerPage;
      data.window = selectWindow(data, key);
      const panel = showPanel();
      const step = panel.querySelector(`[data-mileage-range="${direction}"]:enabled`);
      (step ?? panel.querySelector('[data-mileage-caption]')).focus({ preventScroll: true });
      rangeStatus.textContent = step ? data.window.label : '';
      remember();
      return;
    }
    if (bucket) {
      limit = tripsPerPage;
      data.window.selected = data.window.series.find(item => item.key === bucket);
      const panel = activePanel();
      const previous = panel.querySelector('[aria-pressed="true"]');
      previous.setAttribute('aria-pressed', 'false');
      previous.tabIndex = -1;
      button.setAttribute('aria-pressed', 'true');
      button.tabIndex = 0;
      const summary = panel.querySelector('[data-mileage-summary]');
      summary.innerHTML = bucketSummary(data, data.window.selected);
      animateUpdate(summary);
      revealBucket();
      paintTrips();
    } else {
      if (period) {
        limit = tripsPerPage;
        const { selected, current } = data.window;
        const lastTrip = selected.trips[0];
        const reference = lastTrip ? calendarDate(lastTrip.returnedAt) : new Date(selected.start);
        const key = selected.start === current ? null : periodKey(periodStart(reference, period));
        activePanel().hidden = true;
        data.period = period;
        data.window = selectWindow(data, key);
      } else data.metric = metric;
      const group = button.closest('[role="group"]');
      group.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      showPanel();
    }
    remember();
  });
  return () => resize?.disconnect();
}
