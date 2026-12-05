import { serializeCsv } from './csv.js';
import { dateKey, formatDate, formatTime, stationById } from './rentals.js';
import { escapeHtml, icon } from './views.js';

const weekdays = [
  [1, 'Пн', 'Понедельник'], [2, 'Вт', 'Вторник'], [3, 'Ср', 'Среда'], [4, 'Чт', 'Четверг'],
  [5, 'Пт', 'Пятница'], [6, 'Сб', 'Суббота'], [0, 'Вс', 'Воскресенье'],
];
const intervals = Array.from({ length: 6 }, (_, index) => {
  const start = String(index * 4).padStart(2, '0');
  const end = String(index * 4 + 4).padStart(2, '0');
  return { start, end, label: start + ':00–' + end + ':00' };
});
const displayLimit = 5;
const weekdayAt = time => new Date(dateKey(time)).getUTCDay();
const stationName = id => stationById(id)?.name ?? id;

export function staffReturnTimeData(report) {
  const cells = new Map();
  const days = report.days === 1 ? weekdays.filter(([index]) => index === weekdayAt(report.now)) : weekdays;
  for (const [day, , long] of days) {
    intervals.forEach(({ label }, index) => cells.set(day + '-' + index, { day: long, label, trips: [] }));
  }
  for (const { trips } of report.bins) {
    for (const ride of trips) {
      const at = ride.returnedAt;
      const index = Math.floor(Number(formatTime(at).slice(0, 2)) / 4);
      cells.get(weekdayAt(at) + '-' + index)?.trips.push(ride);
    }
  }
  const [busiest, peak] = [...cells].reduce(([key, count], [slot, item]) =>
    item.trips.length > count ? [slot, item.trips.length] : [key, count], ['', 0]);
  return { days, cells, busiest, peak };
}

export function returnTimeRows(trips, href, limit) {
  return trips.slice(0, limit).map(booking => `<li><a href="${escapeHtml(href('/booking/' + encodeURIComponent(booking.id)))}" data-report-booking="${escapeHtml(booking.id)}">
    <span><strong>${escapeHtml(booking.bikeId.toUpperCase())}</strong><small>${escapeHtml(stationName(booking.stationId))}</small></span>
    <time datetime="${new Date(booking.returnedAt).toISOString()}">${formatDate(booking.returnedAt)} · ${formatTime(booking.returnedAt)}</time>${icon('arrow')}</a></li>`).join('');
}

export function returnTimeDetails(cell, href, limit = displayLimit, returnId) {
  if (!cell) return '<div id="ops-return-period" hidden></div>';
  const trips = cell.trips.toSorted((a, b) => b.returnedAt - a.returnedAt || a.id.localeCompare(b.id));
  const restoredIndex = returnId ? trips.findIndex(booking => booking.id === returnId) : -1;
  const shown = Math.max(limit, Math.ceil((restoredIndex + 1) / displayLimit) * displayLimit);
  return `<section id="ops-return-period" class="ops-interval ops-return-period" aria-labelledby="ops-return-period-title">
    <h3 id="ops-return-period-title">${cell.day} · ${cell.label}</h3>
    ${trips.length ? `<p>Возвратов: ${trips.length}</p><ul>${returnTimeRows(trips, href, shown)}</ul>` : '<p>В эти часы возвратов не записано.</p>'}
    ${trips.length > shown ? `<button type="button" class="button button-outline" data-return-time-more="${shown + displayLimit}">Показать ещё</button>` : ''}
  </section>`;
}

export function staffReturnTimeView(data, selected, href, returnId) {
  const { days, cells, busiest, peak } = data;
  const top = cells.get(busiest);
  return `<section class="ops-panel ops-return-times" aria-labelledby="ops-return-times-title">
    <div class="ops-panel-head"><h2 id="ops-return-times-title">Возвраты по часам</h2></div>
    ${top ? `<p class="ops-return-peak">${icon('clock')} <span>Больше всего возвратов <strong>${top.day.toLocaleLowerCase('ru')} · ${top.label} · ${peak}</strong></span></p>`
      : '<p class="ops-report-empty">За этот период возвратов нет.</p>'}
    <div class="ops-return-layout">
      <div class="ops-return-scroll" role="region" aria-label="Таблица возвратов по часу и дню недели">
        <table class="ops-return-table">
          <thead><tr><th scope="col">День</th>${intervals.map(item => `<th scope="col" aria-label="${item.label}"><abbr title="${item.label}">${item.start}<span>–${item.end}</span></abbr></th>`).join('')}</tr></thead>
          <tbody>${days.map(([day, short, long]) => `<tr><th scope="row"><abbr title="${long}">${short}</abbr></th>
            ${intervals.map(({ label }, index) => {
              const slot = day + '-' + index;
              const count = cells.get(slot).trips.length;
              const level = count ? Math.ceil(count / peak * 3) : 0;
              return `<td><button type="button" data-return-time="${slot}" data-traffic="${level}" aria-controls="ops-return-period"${selected === slot ? '' : ' tabindex="-1"'}
                aria-pressed="${selected === slot}" aria-label="${long}, ${label}, возвратов: ${count}">${count}</button></td>`;
            }).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      ${returnTimeDetails(cells.get(selected), href, displayLimit, returnId)}
    </div>
    <p class="sr-only" role="status" data-return-time-status></p>
  </section>`;
}

export function staffReturnTimeCsv(data, report, station) {
  return serializeCsv([
    ['Начало периода', 'Конец периода', 'Станция', 'День недели', 'Интервал по Астане', 'Возвратов'],
    ...[...data.cells.values()].map(({ day, label, trips }) =>
      [dateKey(report.first), dateKey(report.now), station ? stationName(station) : 'Все станции', day, label, trips.length]),
  ]);
}
