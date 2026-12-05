import { tripSummary } from './achievements.js';
import { options } from './rental-fields.js';
import { bookingState, dateKey, formatDate, formatTime, formatTripDistance, money, stationById, stations } from './rentals.js';
import { escapeHtml, icon, staffHeading } from './views.js';
import { serializeCsv } from './csv.js';
import { returnTimeDetails, returnTimeRows, staffReturnTimeCsv, staffReturnTimeData, staffReturnTimeView } from './staff-return-times.js';

const periods = [[1, 'Сегодня'], [7, '7 дней'], [30, '30 дней']];
const dayMs = 86_400_000;
export const staffReportSince = () => Date.now() - periods.at(-1)[0] * dayMs;
const stationName = id => stationById(id)?.name ?? id;
const reportViews = [['rides', 'Завершённые поездки'], ['bookings', 'Брони на время'], ['hours', 'Возвраты по часам']];
const rideMetrics = {
  rides: { title: 'Поездки', label: 'Число поездок', field: 'completed', recorded: 'completed', format: String },
  km: { title: 'Пробег', label: 'Пробег в километрах', field: 'meters', recorded: 'measured', format: formatTripDistance },
  tariff: { title: 'По тарифам', label: 'Стоимость по тарифам', field: 'tariffTotal', recorded: 'priced', format: money },
};
const outcomeLabels = [
  ['issued', 'Выдано', 'check'], ['pending', 'Ожидают', 'clock'],
  ['cancelled', 'Отменены', 'history'], ['missed', 'Не забрали', 'alert'],
];
const emptyOutcomes = () => ({ issued: 0, pending: 0, cancelled: 0, missed: 0 });
const outcomeCount = item => Object.values(item).reduce((sum, count) => sum + count, 0);
const meanDuration = ({elapsed, timed}) => {
  if (!timed) return 'Нет данных';
  const minutes = Math.round(elapsed / timed / 60_000);
  if (!minutes) return '< 1 мин';
  return minutes < 60 ? minutes + ' мин' : Math.floor(minutes / 60) + ' ч ' + minutes % 60 + ' мин';
};

function chartBins(days, now) {
  if (days === 1) return Array.from({length: 6}, (_, i) => ({
    label: String(i * 4).padStart(2, '0') + '–' + String(i * 4 + 4).padStart(2, '0'), trips: [],
  }));
  const step = days === 30 ? 5 : 1;
  return Array.from({length: days / step}, (_, i) => {
    const start = now - (days - 1 - i * step) * dayMs;
    const end = start + (step - 1) * dayMs;
    const short = epoch => dateKey(epoch).slice(5).split('-').reverse().join('.');
    return { label: step === 1 ? short(start) : short(start) + '–' + short(end), from: dateKey(start), to: dateKey(end), trips: [] };
  });
}

function intervalChart(bins, metric, selected) {
  const { field, format, label, recorded } = rideMetrics[metric];
  const maximum = Math.max(1, ...bins.map(bin => bin[field]));
  return `<ol class="ops-trend" aria-label="${label} за каждый интервал">
    ${bins.map((bin, index) => {
      const value = bin[field];
      const missing = bin.completed > 0 && !bin[recorded];
      return `<li><button type="button" class="ops-trend-point" data-report-bin="${index}" aria-pressed="${selected === index}" aria-controls="ops-interval-trips">
        <strong class="ops-trend-value">${missing ? 'Нет данных' : escapeHtml(format(value))}</strong>
        <span class="ops-trend-track" aria-hidden="true"><i style="--bin-fill:${value / maximum * 100}%"></i></span>
        <span class="ops-trend-label">${bin.label}</span></button></li>`;
    }).join('')}</ol>`;
}

function intervalTrips(bin, station, href) {
  if (!bin) return '<div id="ops-interval-trips" class="ops-interval" hidden></div>';
  const latest = bin.trips.toSorted((a, b) => b.returnedAt - a.returnedAt).slice(0, 5);
  const history = bin.from && latest.length
    ? href('/staff/history?' + new URLSearchParams({ status: 'returned', from: bin.from, to: bin.to, ...(station ? { station } : {}) })) : '';
  return `<section id="ops-interval-trips" class="ops-interval" aria-labelledby="ops-interval-title">
    <h3 id="ops-interval-title">${bin.label} · ${latest.length < bin.completed ? `Последние ${latest.length} из ${bin.completed} поездок` : `Поездки (${bin.completed})`}</h3>
    ${latest.length ? `<ul>${returnTimeRows(latest, href, latest.length)}</ul>`
      : '<p>За этот интервал завершённых поездок нет.</p>'}
    ${history ? `<a class="ops-interval-history" href="${escapeHtml(history)}">Открыть журнал за этот период ${icon('arrow')}</a>` : ''}
  </section>`;
}

function reportData(bookings, days, station, now) {
  const bins = chartBins(days, now);
  const first = now - (days - 1) * dayMs;
  const dayIndex = new Map(Array.from({length: days}, (_, i) => [dateKey(first + i * dayMs), i]));
  const rides = [];
  const byStation = new Map();
  const scheduled = emptyOutcomes();
  const byScheduleStation = new Map();
  let undated = 0;
  for (const b of bookings) {
    if (station && b.stationId !== station) continue;
    const scheduledInPeriod = dayIndex.has(dateKey(b.startsAt));
    if (!b.startsNow && scheduledInPeriod) {
      const state = bookingState(b, now);
      const outcome = state === 'booked' ? 'pending' : state === 'cancelled' ? 'cancelled' : state === 'expired' ? 'missed' : 'issued';
      const totals = byScheduleStation.get(b.stationId) ?? emptyOutcomes();
      totals[outcome]++;
      scheduled[outcome]++;
      byScheduleStation.set(b.stationId, totals);
    }
    if (b.status !== 'returned') continue;
    if (!Number.isFinite(b.returnedAt)) {
      if (scheduledInPeriod) undated++;
      continue;
    }
    if (b.returnedAt > now) continue;
    const offset = dayIndex.get(dateKey(b.returnedAt));
    if (offset === undefined) continue;
    rides.push(b);
    const group = byStation.get(b.stationId) ?? [];
    group.push(b);
    byStation.set(b.stationId, group);
    const index = days === 1 ? Math.floor(Number(formatTime(b.returnedAt).slice(0, 2)) / 4)
      : Math.floor(offset / (days === 30 ? 5 : 1));
    bins[index].trips.push(b);
  }
  const compare = (a, b, measure) => measure(b[1]) - measure(a[1]) || stationName(a[0]).localeCompare(stationName(b[0]), 'ru');
  const tripRow = group => ({ ...tripSummary(group), late: group.filter(b => b.returnedAt > b.endsAt).length });
  return {
    days, now, first, bins: bins.map(bin => ({ ...bin, ...tripSummary(bin.trips) })), undated, completed: tripRow(rides), scheduled,
    rideRows: [...byStation].sort((a, b) => compare(a, b, group => group.length))
      .map(([id, group]) => [id, tripRow(group)]),
    scheduleRows: [...byScheduleStation].sort((a, b) => compare(a, b, outcomeCount)),
  };
}

function reportPeriod({ days, now, first }) {
  return (days === 1 ? formatDate(now) : formatDate(first) + ' — ' + formatDate(now)) + ' · Время Астаны';
}
function stationCell(id, station) {
  const name = escapeHtml(stationName(id));
  return station ? name : `<button type="button" class="ops-station-pick" data-report-pick="${escapeHtml(id)}" aria-label="Отчёт по станции ${name}">${name} ${icon('arrow')}</button>`;
}
function stationReset(station) {
  return station ? '<button type="button" class="ops-all-stations" data-report-pick="">Все станции</button>' : icon('pin');
}

function ridesReport(data, station, metric, selected, href) {
  const { bins, completed: total, rideRows, undated } = data;
  const tariff = metric === 'tariff';
  const stationMetric = tariff ? rideMetrics.tariff : rideMetrics.km;
  const ordered = rideRows.toSorted((a, b) => b[1][rideMetrics[metric].field] - a[1][rideMetrics[metric].field]);
  const stats = [
    ['check', 'Завершено поездок', total.completed, 'По дате возврата'],
    ['route', 'Общий пробег', total.measured ? formatTripDistance(total.meters) : 'Нет данных', 'С пробегом: ' + total.measured + ' из ' + total.completed],
    ['clock', 'Средняя поездка', meanDuration(total), 'С длительностью: ' + total.timed + ' из ' + total.completed],
    ['alert', 'Поздние возвраты', total.late, 'Из ' + total.completed + ' поездок'],
    ['wallet', 'Стоимость по тарифам', total.completed && !total.priced ? 'Нет данных' : money(total.tariffTotal),
      total.priced === total.completed ? 'Завершённые поездки' : 'С тарифом: ' + total.priced + ' из ' + total.completed],
  ];
  return `<div class="ops-totals ops-ride-totals">${stats.map(([symbol, label, value, note]) =>
    `<div><span>${icon(symbol)} ${label}</span><strong>${escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></div>`).join('')}</div>
    <div class="ops-columns ops-reports"><section class="ops-panel"><div class="ops-panel-head ops-trend-head"><h2>Динамика проката</h2>
      <div class="ops-period" role="group" aria-label="Показатель графика">
        ${Object.entries(rideMetrics).map(([key, { title }]) => `<button type="button" data-report-metric="${key}" aria-pressed="${metric === key}">${title}</button>`).join('')}</div></div>
      ${total.completed ? intervalChart(bins, metric, selected) + intervalTrips(bins[selected], station, href)
        : '<p class="ops-report-empty">За этот период завершённых поездок нет.</p>'}
      ${metric === 'km' && total.measured < total.completed ? `<p class="ops-mileage-note">Пробег записан у ${total.measured} из ${total.completed} поездок.</p>` : ''}
      ${tariff && total.priced < total.completed ? `<p class="ops-mileage-note">Стоимость по тарифам записана у ${total.priced} из ${total.completed} поездок.</p>` : ''}
    </section><section class="ops-panel"><div class="ops-panel-head"><h2>По станциям</h2>${stationReset(station)}</div>
      ${ordered.length ? `<table class="ops-ranking" role="table"><thead role="rowgroup"><tr role="row"><th scope="col">Станция</th>
        <th scope="col"${metric === 'rides' ? ' aria-sort="descending"' : ''}>Поездки</th>
        <th scope="col"${metric !== 'rides' ? ' aria-sort="descending"' : ''}>${stationMetric.title}</th><th scope="col">Позже срока</th></tr></thead><tbody role="rowgroup">
      ${ordered.map(([id, ride]) => `<tr role="row"><th scope="row" role="rowheader">${stationCell(id, station)}</th>
        <td role="cell"><span class="ops-ranking-label" aria-hidden="true">Поездки</span>${ride.completed}</td>
        <td role="cell"><span class="ops-ranking-label" aria-hidden="true">${stationMetric.title}</span>${ride[stationMetric.recorded] ? escapeHtml(stationMetric.format(ride[stationMetric.field])) : 'Нет данных'}
        ${ride[stationMetric.recorded] && ride[stationMetric.recorded] < ride.completed ? `<small>У ${ride[stationMetric.recorded]} из ${ride.completed}</small>` : ''}</td>
        <td role="cell"><span class="ops-ranking-label" aria-hidden="true">Позже срока</span>${ride.late}</td></tr>`).join('')}</tbody></table>`
        : '<p class="ops-report-empty">Станции появятся здесь после возврата велосипеда.</p>'}
    </section></div>
    ${undated ? `<p class="ops-footnote">Без времени возврата · ${undated} поездок, начавшихся в этот период.</p>` : ''}`;
}

function scheduleReport(data, station) {
  return `<div class="ops-totals ops-outcomes">${outcomeLabels.map(([key, label, symbol]) => `<div data-outcome="${key}">
      <span>${icon(symbol)} ${label}</span><strong>${data.scheduled[key]}</strong></div>`).join('')}</div>
    <section class="ops-panel ops-booking-stations">
      <div class="ops-panel-head"><h2>Брони по станциям</h2>${stationReset(station)}</div>
      ${data.scheduleRows.length ? `<ul>${data.scheduleRows.map(([id, entry]) => `<li>
        <h3>${stationCell(id, station)}</h3>
        <dl>${outcomeLabels.map(([key, label]) => `<div><dt>${label}</dt><dd>${entry[key]}</dd></div>`).join('')}</dl>
      </li>`).join('')}</ul>` : '<p class="ops-report-empty">На этот период броней на время нет.</p>'}
    </section>`;
}

function reportCsv(data, station, view) {
  const range = [dateKey(data.first), dateKey(data.now)];
  const header = ['Начало периода', 'Конец периода', 'Станция'];
  const byBooking = view === 'bookings';
  const values = byBooking ? outcomeLabels.map(([, label]) => label) : ['Завершено поездок', 'Пробег, км', 'Поздние возвраты', 'По тарифам, ₸', 'Поездок с тарифом'];
  const source = byBooking ? data.scheduleRows : data.rideRows;
  const aggregate = byBooking ? data.scheduled : data.completed;
  const selectedRows = station ? [[station, aggregate]] : [['', aggregate], ...source];
  const rows = selectedRows.map(([id, item]) => [...range, id ? stationName(id) : 'Все станции',
    ...(byBooking ? outcomeLabels.map(([key]) => item[key]) : [item.completed,
      item.measured ? String(item.meters / 1000).replace('.', ',') : '', item.late,
      item.priced || !item.completed ? item.tariffTotal : '', item.priced])]);
  return serializeCsv([[...header, ...values], ...rows]);
}

export function staffStatsView(bookings, params) {
  const ids = [...new Set([...stations.map(s => s.id), ...bookings.map(b => b.stationId)])];
  return `<section class="container ops-page ops-statistics">
    ${staffHeading('Статистика проката', 'Итоги поездок и бронирований по станциям.')}
    <div class="ops-panel ops-stat-controls">
      <div class="ops-report-filters">
        <div class="ops-period ops-stat-tools" role="group" aria-label="Раздел статистики">${reportViews.map(([id, label]) =>
          `<button type="button" data-report-view="${id}">${label}</button>`).join('')}</div>
        <div class="ops-period" role="group" aria-label="Период отчёта">
          ${periods.map(([days, label]) => `<button type="button" data-days="${days}">${label}</button>`).join('')}</div>
        <label>Станция<select aria-label="Станция" data-report-station>${options([['', 'Все станции'], ...ids.sort((a,b) => stationName(a).localeCompare(stationName(b), 'ru')).map(id => [id, stationName(id)])], params.get('station'))}</select></label>
      </div>
      <div class="ops-stat-export"><p class="ops-report-date" data-report-date></p>
        <a class="button button-outline" data-report-export download>${icon('download')} Скачать CSV</a></div>
    </div>
    <div data-staff-report></div></section>`;
}

export function mountStaffStats(root, bookings, params, href) {
  const buttons = [...root.querySelectorAll('[data-days]')];
  const views = [...root.querySelectorAll('[data-report-view]')];
  const station = root.querySelector('[data-report-station]');
  const results = root.querySelector('[data-staff-report]');
  const download = root.querySelector('[data-report-export]');
  const date = root.querySelector('[data-report-date]');
  let days = periods.some(([n]) => n === Number(params.get('days'))) ? Number(params.get('days')) : 7;
  const requestedMetric = params.get('metric');
  let metric = Object.hasOwn(rideMetrics, requestedMetric) ? requestedMetric : 'rides';
  let view = reportViews.some(([id]) => id === params.get('view')) ? params.get('view') : 'rides';
  let selected = /^\d+$/.test(params.get('interval') ?? '') ? Number(params.get('interval')) : null;
  let timeSlot = params.get('slot');
  let times;
  let blobUrl;
  let data;

  function draw() {
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.reportView === view));
    for (const button of buttons) button.setAttribute('aria-pressed', String(Number(button.dataset.days) === days));
    data = reportData(bookings, days, station.value, Date.now());
    if (!data.bins[selected] || !data.completed.completed) selected = null;
    date.textContent = reportPeriod(data) + (view === 'bookings' ? ' · По запланированной дате выдачи' : ' · По фактической дате возврата');
    if (view === 'hours') {
      times = staffReturnTimeData(data);
      if (!times.cells.has(timeSlot)) timeSlot = times.busiest || times.cells.keys().next().value;
      results.innerHTML = staffReturnTimeView(times, timeSlot, href, window.history.state?.returnBooking);
    } else results.innerHTML = view === 'bookings' ? scheduleReport(data, station.value) : ridesReport(data, station.value, metric, selected, href);
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    const csv = view === 'hours' ? staffReturnTimeCsv(times, data, station.value) : reportCsv(data, station.value, view);
    blobUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    download.href = blobUrl;
    const stationSuffix = station.value ? '-' + station.value.replace(/[^a-z0-9-]/gi, '-') : '';
    download.download = 'velostation-' + view + '-' + dateKey(data.first) + '-' + dateKey(data.now) + stationSuffix + '.csv';
  }
  function save() {
    const query = new URLSearchParams();
    if (days !== 7) query.set('days', days);
    if (station.value) query.set('station', station.value);
    if (metric !== 'rides') query.set('metric', metric);
    if (view !== 'rides') query.set('view', view);
    if (selected !== null) query.set('interval', selected);
    if (view === 'hours' && timeSlot) query.set('slot', timeSlot);
    const path = '/staff/stats' + (query.size ? '?' + query : '');
    root.dataset.route = path;
    window.history.replaceState(window.history.state, '', href(path));
  }

  function change() {
    draw();
    save();
  }
  for (const b of buttons) b.addEventListener('click', () => { days = Number(b.dataset.days); selected = null; timeSlot = null; change(); });
  for (const button of views) button.addEventListener('click', () => { view = button.dataset.reportView; selected = null; change(); });
  station.addEventListener('change', change);
  results.addEventListener('keydown', event => {
    const cell = event.target.closest('[data-return-time]');
    if (!cell || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
    const table = cell.closest('table');
    const row = cell.closest('tr').rowIndex;
    const column = cell.closest('td').cellIndex;
    const rowIndex = Math.max(1, Math.min(table.rows.length - 1, row + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0)));
    const lastColumn = table.rows[rowIndex].cells.length - 1;
    const columnIndex = event.key === 'Home' ? 1 : event.key === 'End' ? lastColumn
      : Math.max(1, Math.min(lastColumn, column + (event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0)));
    const next = table.rows[rowIndex].cells[columnIndex].querySelector('button');
    event.preventDefault();
    next.click();
    next.focus();
  });
  results.addEventListener('click', event => {
    const button = event.target.closest('[data-report-metric], [data-report-pick], [data-report-bin], [data-return-time], [data-return-time-more]');
    if (!button) return;
    if (button.hasAttribute('data-return-time-more')) {
      const previous = results.querySelector('#ops-return-period');
      const shown = previous.querySelectorAll('li').length;
      previous.outerHTML = returnTimeDetails(times.cells.get(timeSlot), href, Number(button.dataset.returnTimeMore));
      results.querySelectorAll('#ops-return-period [data-report-booking]')[shown]?.focus();
      return;
    }
    if (button.hasAttribute('data-return-time')) {
      if (timeSlot === button.dataset.returnTime) return;
      const previous = results.querySelector('[data-return-time][aria-pressed="true"]');
      previous.setAttribute('aria-pressed', 'false');
      previous.tabIndex = -1;
      timeSlot = button.dataset.returnTime;
      button.setAttribute('aria-pressed', 'true');
      button.tabIndex = 0;
      const cell = times.cells.get(timeSlot);
      results.querySelector('#ops-return-period').outerHTML = returnTimeDetails(cell, href);
      results.querySelector('[data-return-time-status]').textContent = 'Возвратов в выбранном интервале: ' + cell.trips.length;
      save();
      return;
    }
    if (button.hasAttribute('data-report-bin')) {
      const interval = Number(button.dataset.reportBin);
      selected = selected === interval ? null : interval;
      for (const point of results.querySelectorAll('[data-report-bin]')) {
        const pressed = selected === Number(point.dataset.reportBin);
        point.setAttribute('aria-pressed', String(pressed));
      }
      results.querySelector('#ops-interval-trips').outerHTML = intervalTrips(data.bins[selected], station.value, href);
      save();
      return;
    }
    if (button.hasAttribute('data-report-metric')) {
      if (metric === button.dataset.reportMetric) return;
      metric = button.dataset.reportMetric;
      change();
      results.querySelector('[data-report-metric][aria-pressed="true"]').focus({ preventScroll: true });
    } else {
      station.value = button.dataset.reportPick;
      change();
      station.focus();
    }
  });
  draw();
  return () => URL.revokeObjectURL(blobUrl);
}
