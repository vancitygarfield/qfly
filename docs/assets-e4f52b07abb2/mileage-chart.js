import { dateKey, formatTripDistance, hasTripDistance } from './rentals.js';

const dayMs = 86_400_000;
const weekMs = 7 * dayMs;
const weekFormat = new Intl.DateTimeFormat('ru-KZ', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const monthFormat = new Intl.DateTimeFormat('ru-KZ', { timeZone: 'UTC', month: 'long', year: 'numeric' });

// Use the Astana calendar date as a UTC value for week and month arithmetic.
const calendarDate = (time) => new Date(dateKey(time));
const weekStart = (date) => date.getTime() - (date.getUTCDay() + 6) % 7 * dayMs;
const monthStart = (date, offset = 0) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1);

function mileageSeries(bookings, today, weekly) {
  const size = weekly ? 8 : 6;
  const buckets = new Map();
  for (let offset = 1 - size; offset <= 0; offset++) {
    const start = weekly ? weekStart(today) + offset * weekMs : monthStart(today, offset);
    const label = weekly ? weekFormat.formatRange(start, start + 6 * dayMs) : monthFormat.format(start);
    buckets.set(start, { label, meters: 0, recorded: false });
  }
  const findStart = weekly ? weekStart : monthStart;
  for (const { status, returnedAt, distanceMeters } of bookings) {
    if (status !== 'returned' || !hasTripDistance(distanceMeters) ||
        !Number.isFinite(returnedAt) || Math.abs(returnedAt) > 8.64e15) continue;
    const bucket = buckets.get(findStart(calendarDate(returnedAt)));
    if (!bucket) continue;
    bucket.meters += distanceMeters;
    bucket.recorded = true;
  }
  return [...buckets.values()];
}

function mileagePanel(bookings, today, period, active) {
  const weekly = period === 'week';
  const series = mileageSeries(bookings, today, weekly);
  const peak = Math.max(1, ...series.map(({ meters }) => meters));
  return `<div id="mileage-${period}" data-mileage-panel="${period}"${active ? '' : ' hidden'}>
    <p class="mileage-caption">${weekly ? 'Последние 8 недель' : 'Последние 6 месяцев'}</p>
    ${series.some(({ recorded }) => recorded) ? `<ol class="mileage-bars" role="list">
      ${series.map(({ label, meters }) => `<li class="mileage-row">
        <span class="mileage-period">${label}</span>
        <span class="mileage-track" aria-hidden="true"><span style="--bar-width: ${meters / peak * 100}%"></span></span>
        <strong class="mileage-value">${formatTripDistance(meters)}</strong>
      </li>`).join('')}
    </ol>` : '<p class="mileage-empty">За этот период ещё нет поездок с записанным пробегом.</p>'}
  </div>`;
}

export function mileageChart(bookings, period) {
  const monthly = period === 'month';
  const today = calendarDate(Date.now());
  return `<section class="card mileage-chart" data-mileage-chart aria-labelledby="mileage-chart-title">
    <div class="mileage-heading">
      <h3 id="mileage-chart-title">Динамика пробега</h3>
      <div class="mileage-switch" role="group" aria-label="Период графика">
        <button type="button" data-mileage-period="week" aria-controls="mileage-week" aria-pressed="${!monthly}">Недели</button>
        <button type="button" data-mileage-period="month" aria-controls="mileage-month" aria-pressed="${monthly}">Месяцы</button>
      </div>
    </div>
    ${mileagePanel(bookings, today, 'week', !monthly)}
    ${mileagePanel(bookings, today, 'month', monthly)}
  </section>`;
}

export function mountMileageChart(root, onPeriodChange) {
  const chart = root.querySelector('[data-mileage-chart]');
  if (!chart) return;
  chart.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mileage-period]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    const period = button.dataset.mileagePeriod;
    for (const toggle of chart.querySelectorAll('[data-mileage-period]')) {
      toggle.setAttribute('aria-pressed', String(toggle === button));
    }
    for (const panel of chart.querySelectorAll('[data-mileage-panel]')) {
      panel.hidden = panel.dataset.mileagePanel !== period;
    }
    onPeriodChange(period);
  });
}
