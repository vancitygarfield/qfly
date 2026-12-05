import { bookingRows, repeatBookingLink } from './booking.js';
import { options } from './rental-fields.js';
import { bookingState, dateKey, formatTimeWithSeconds, stationById, types } from './rentals.js';
import { escapeHtml, icon } from './views.js';
import { tripSummary } from './achievements.js';
import { serializeCsv } from './csv.js';

const pageSize = 12;
const statuses = Object.entries({ '': 'Все статусы', returned: 'Завершённые', cancelled: 'Отменённые', expired: 'Истёкшие' });
const exportStatuses = { returned: 'Завершена', expired: 'Срок истёк', cancelled: 'Отменена' };
const normalize = value => String(value ?? '').trim().toLocaleLowerCase('ru').replaceAll('ё', 'е');

function archiveCsv(bookings) {
  const columns = ['Номер брони', 'Статус', 'Станция', 'Велосипед', 'Тип велосипеда', 'Начало по брони (Астана)',
    'Выдача (Астана)', 'Возврат (Астана)', 'В прокате, сек.', 'Пробег, км', 'Сумма по тарифу, ₸'];
  const time = value => Number.isFinite(value) ? dateKey(value) + ' ' + formatTimeWithSeconds(value) : '';
  const rows = bookings.map(booking => {
    const { timed, elapsed, measured, meters } = tripSummary([booking]);
    return [booking.id, exportStatuses[bookingState(booking)] ?? '', stationById(booking.stationId)?.name ?? booking.stationId,
      booking.bikeId.toUpperCase(), types[booking.type]?.name ?? booking.type, time(booking.startsAt), time(booking.pickedUpAt), time(booking.returnedAt),
      timed ? Math.floor(elapsed / 1000) : '', measured ? String(meters / 1000).replace('.', ',') : '',
      Number.isSafeInteger(booking.total) && booking.total >= 0 ? booking.total : ''];
  });
  return serializeCsv([columns, ...rows]);
}

function byMonth(months, month, query, status) {
  if (months.has(month) || month === 'all') return month;
  return query || status ? 'all' : months.keys().next().value;
}

export function bookingArchive(months, { month, status, query, opened, count, hasCurrent }) {
  if (!count) return '';
  const selected = byMonth(months, month, query, status);
  const first = months.values().next().value;
  const open = opened ?? (!hasCurrent || month || status || query);
  return `<details class="card booking-archive"${open ? ' open' : ''}>
    <summary>${icon('history')}<span class="archive-title">История броней</span><span class="archive-total">${count}</span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="archive-period">
      <label class="archive-search">Поиск
        <input type="search" data-archive-query value="${escapeHtml(query)}" placeholder="Станция, велосипед или номер брони" maxlength="120">
      </label>
      ${months.size > 1 ? `<label>Месяц<select data-booking-month>${options([
        ['all', 'Все месяцы'], ...Array.from(months, ([key, group]) => [key, group.label]),
      ], selected)}</select></label>` : `<strong>${first.label}</strong>`}
      <label>Статус<select data-archive-status>${options(statuses, status)}</select></label>
      <div class="archive-count"><span role="status" data-month-count></span>
        <div class="archive-actions"><button type="button" class="button button-outline" data-archive-reset hidden>Сбросить фильтры</button>
          <button type="button" class="button button-outline" data-archive-export aria-describedby="archive-export-hint" disabled>${icon('download')} Скачать CSV</button></div>
      </div>
      <small id="archive-export-hint" class="archive-export-hint">В файл попадут все записи по текущему фильтру.</small>
      <p class="archive-export-feedback" data-archive-export-feedback role="status"></p>
    </div>
    <div data-month-bookings></div>
    <button type="button" class="button button-outline archive-more" data-archive-more hidden>Показать ещё</button>
  </details>`;
}

export function mountBookingArchive(root, months, href, filters, save) {
  const archive = root.querySelector('.booking-archive');
  if (!archive) return;
  const query = archive.querySelector('[data-archive-query]');
  const picker = archive.querySelector('[data-booking-month]');
  const status = archive.querySelector('[data-archive-status]');
  const count = archive.querySelector('[data-month-count]');
  const reset = archive.querySelector('[data-archive-reset]');
  const download = archive.querySelector('[data-archive-export]');
  const feedback = archive.querySelector('[data-archive-export-feedback]');
  const more = archive.querySelector('[data-archive-more]');
  const list = archive.querySelector('[data-month-bookings]');
  let month = filters.month;
  let limit = pageSize;
  let exportMonth;
  let exportRows = [];

  function draw(restoreId) {
    const search = normalize(query.value).replaceAll('№', ' ').trim();
    const words = search ? search.split(/\s+/) : [];
    const selected = byMonth(months, month, search, status.value);
    if (picker) picker.value = selected;
    const groups = selected === 'all' ? [...months.values()] : [months.get(selected)];
    const matches = groups.flatMap(group => group.bookings).filter(booking => {
      if (status.value && bookingState(booking) !== status.value) return false;
      if (!words.length) return true;
      const name = stationById(booking.stationId)?.name ?? booking.stationId;
      const searchable = normalize([name, booking.bikeId, booking.id, types[booking.type]?.name].join(' '));
      return words.every(word => searchable.includes(word));
    });
    exportMonth = selected;
    exportRows = matches;
    download.disabled = !matches.length;
    feedback.textContent = '';
    const index = restoreId ? matches.findIndex(booking => booking.id === restoreId) : -1;
    if (index >= limit) limit = Math.ceil((index + 1) / pageSize) * pageSize;
    const visible = matches.slice(0, limit);
    list.innerHTML = visible.length ? bookingRows(visible, repeatBookingLink, href)
      : '<p class="archive-empty">По этим условиям поездок и броней нет.</p>';
    const baseLabel = search || status.value || selected === 'all' ? 'Найдено: ' : 'Броней за месяц: ';
    count.textContent = baseLabel + matches.length + (matches.length > visible.length ? ' · показано ' + visible.length : '');
    reset.hidden = !search && !status.value && !month;
    more.hidden = matches.length <= visible.length;
    if (index >= 0) list.querySelector(`[data-booking-row="${CSS.escape(restoreId)}"] h3 a`)?.focus();
  }

  function saveState() {
    if (!archive.isConnected || root.inert) return;
    save({ month, status: status.value, query: query.value, opened: archive.open });
  }
  function change() {
    limit = pageSize;
    draw();
    saveState();
  }
  query.addEventListener('input', change);
  status.addEventListener('change', change);
  picker?.addEventListener('change', () => { month = picker.value; change(); });
  archive.addEventListener('toggle', saveState);
  reset.addEventListener('click', () => {
    month = '';
    query.value = status.value = '';
    change();
    query.focus({ preventScroll: true });
  });
  more.addEventListener('click', () => {
    const offset = limit;
    limit += pageSize;
    draw();
    list.querySelectorAll('h3 a')[offset]?.focus();
  });
  download.addEventListener('click', () => {
    if (!exportRows.length) return;
    let url;
    try {
      url = URL.createObjectURL(new Blob([archiveCsv(exportRows)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'velostation-bookings-' + exportMonth + '.csv';
      archive.append(link);
      link.click();
      link.remove();
      feedback.textContent = 'Файл с выбранными записями подготовлен.';
    } catch {
      feedback.textContent = 'Не удалось подготовить CSV. Попробуйте ещё раз.';
    } finally {
      if (url) setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  });
  draw(filters.returnId);
}
