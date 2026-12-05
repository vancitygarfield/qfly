import { api } from './api.js';
import { formatTime, stationById } from './rentals.js';
import { bikeOptions, bikeType, hourOptions, options, rentalHours } from './rental-fields.js';
import { stockAt } from './station-alternatives.js';
import { escapeHtml, icon } from './views.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';

const refreshDelay = 60_000;

function favoritePath(path, station, type, hours, mode) {
  return path + '?' + new URLSearchParams({ mode, type, hours, ...(station ? { station } : {}) });
}

function stationCard({ id, name, area }, selection) {
  const { type, hours } = selection ?? {};
  const map = selection ? favoritePath('/stations', id, type, hours, 'now') : '/stations?' + new URLSearchParams({ station: id });
  return `<li class="card favorite-station-card" data-favorite-station="${escapeHtml(id)}">
    <div class="favorite-place"><span class="favorite-pin">${icon('pin')}</span>
      <div><h3><a href="${escapeHtml(map)}" data-favorite-map>${escapeHtml(name)}</a></h3><p>${escapeHtml(area)}</p></div></div>
    <button type="submit" name="stationId" value="${escapeHtml(id)}" class="favorite-button"
      aria-label="Убрать из избранного, ${escapeHtml(name)}" title="Убрать из избранного">${icon('heart')}</button>
    ${selection ? `<p class="favorite-availability"><span data-favorite-stock>Проверяем наличие…</span></p>
      <div class="favorite-actions">
        <a class="button button-dark favorite-scan" data-favorite-scan aria-label="Сканировать QR на станции ${escapeHtml(name)}" hidden>${icon('scan')} Сканировать QR</a>
        <a class="button button-outline favorite-book" data-favorite-book href="${escapeHtml(favoritePath('/booking/new', id, type, hours, 'schedule'))}"
          aria-label="Забронировать на станции ${escapeHtml(name)}">${icon('calendar')} Забронировать на время</a>
      </div>` : ''}
  </li>`;
}

export function favoriteStations(favorites, notice) {
  const bikes = bikeOptions();
  const durations = hourOptions();
  const saved = window.history.state?.favoriteStock;
  const selection = favorites.length && bikes.length && durations.length
    ? { type: bikeType(saved?.type), hours: rentalHours(saved?.hours) } : null;
  const map = selection ? favoritePath('/stations', null, selection.type, selection.hours, 'now') : '/stations';
  return `<section class="account-section account-favorites" aria-labelledby="favorites-title">
    <header><h2 id="favorites-title" tabindex="-1">Избранные станции</h2>
      ${favorites.length ? `<a href="${escapeHtml(map)}" data-favorite-map-all>${icon('map')} На карту</a>` : ''}</header>
    <p class="favorites-feedback" role="status" tabindex="-1">${escapeHtml(notice)}</p>
    ${selection ? `<div class="favorite-stock-tools" data-favorite-tools>
      <label>Тип велосипеда<select data-favorite-type>${options(bikes, selection.type)}</select></label>
      <label>Длительность<select data-favorite-hours>${options(durations, selection.hours)}</select></label>
      <div class="favorite-stock-refresh"><p role="status">Проверяем наличие…</p>
        <button type="button" class="button button-outline" data-favorite-refresh aria-label="Обновить наличие" aria-disabled="true">${icon('refresh')} Обновить</button></div>
    </div>` : ''}
    ${favorites.length ? `<form data-action="removeFavorite"><p class="form-message" role="status" tabindex="-1"></p>
      <fieldset class="favorite-set" aria-labelledby="favorites-title"><ul class="record-list favorite-list">
      ${favorites.map(station => stationCard(station, selection)).join('')}</ul></fieldset></form>`
      : `<div class="card favorite-empty"><p>${icon('heart')} Сохраняйте станции сердечком на карте.</p>
        <a class="button button-outline" href="/stations">Открыть карту</a></div>`}
  </section>`;
}

export function mountFavoriteStock(root, href) {
  const tools = root.querySelector('[data-favorite-tools]');
  if (!tools) return;
  const cards = [...root.querySelectorAll('[data-favorite-station]')].map(card => ({
    id: card.dataset.favoriteStation, badge: card.querySelector('[data-favorite-stock]'),
    map: card.querySelector('[data-favorite-map]'), scan: card.querySelector('[data-favorite-scan]'),
    book: card.querySelector('[data-favorite-book]'),
  }));
  const typeSelect = tools.querySelector('[data-favorite-type]');
  const hourSelect = tools.querySelector('[data-favorite-hours]');
  const status = tools.querySelector('[role=status]');
  const button = tools.querySelector('[data-favorite-refresh]');
  const mapAll = root.querySelector('[data-favorite-map-all]');
  const selection = () => ({ type: typeSelect.value, hours: Number(hourSelect.value) });
  const key = ({ type, hours }) => JSON.stringify([type, hours]);
  const stationIds = cards.map(card => card.id);
  let pending;
  let snapshot;
  let visible = false;
  let disposed = false;
  let timer;

  function paint(phase, data) {
    const { type, hours } = selection();
    const checkedAt = data && formatTime(data.startsAt);
    const fresh = data && phase === 'current';
    mapAll.href = href(favoritePath('/stations', null, type, hours, 'now'));
    let complete = true;
    for (const { id, badge, map, scan, book } of cards) {
      const count = stockAt(data?.counts, id, type);
      const pause = stationPause(stationById(id), data?.pauses);
      const showScan = fresh && count > 0 && !pause;
      complete &&= count != null;
      badge.dataset.state = pause ? 'paused' : count == null ? 'unknown' : showScan ? 'ready' : 'known';
      badge.textContent = pause ? pauseMessage(pause) : count == null ? (phase === 'checking' ? 'Проверяем наличие…' : 'Наличие не проверено')
        : count > 0 ? (fresh ? 'Свободно ' : 'Было свободно ') + count
          : fresh ? 'Сейчас нет свободных' : 'Свободных не было';
      map.href = href(favoritePath('/stations', id, type, hours, 'now'));
      book.href = href(favoritePath('/booking/new', id, type, hours, 'schedule'));
      scan.href = href(favoritePath('/booking/new', id, type, hours, 'scan'));
      if (!showScan && !scan.hidden && document.activeElement === scan) book.focus({ preventScroll: true });
      scan.hidden = !showScan;
    }
    if (phase === 'current') status.textContent = (complete ? 'Обновлено в ' : 'Наличие по части станций уточняется · ') + checkedAt;
    else if (phase === 'checking') status.textContent = checkedAt ? 'Обновляем · данные на ' + checkedAt : 'Проверяем наличие…';
    else if (phase === 'stale') status.textContent = 'Наличие нужно обновить · данные на ' + checkedAt;
    else status.textContent = checkedAt ? 'Не обновилось · данные на ' + checkedAt : 'Не удалось проверить наличие.';
    button.setAttribute('aria-disabled', String(phase === 'checking'));
  }
  function schedule(delay = refreshDelay) {
    clearTimeout(timer);
    if (!visible || document.hidden) return;
    if (snapshot?.legacy && snapshot.key === key(selection())) timer = setTimeout(() => paint('stale', snapshot), delay);
    else timer = setTimeout(refresh, delay);
  }
  async function refresh() {
    const query = selection();
    const check = { key: key(query) };
    if (disposed || check.key === pending?.key) return;
    clearTimeout(timer);
    pending = check;
    const cached = snapshot?.key === check.key ? snapshot : undefined;
    paint('checking', cached);
    try {
      const stock = await api.stationStockNow(query.hours, query.type, stationIds);
      if (disposed || pending !== check) return;
      if (!Number.isFinite(stock?.startsAt) || !cards.some(({ id }) => stockAt(stock.counts, id, query.type) != null)) {
        throw Error('Missing availability');
      }
      snapshot = { ...stock, key: check.key, checkedAt: Date.now() };
      paint('current', snapshot);
    } catch {
      if (!disposed && pending === check) paint('error', cached);
    } finally {
      if (!disposed && pending === check) {
        pending = undefined;
        schedule();
      }
    }
  }
  function whenVisible() {
    clearTimeout(timer);
    if (!visible || document.hidden) return;
    const remaining = snapshot?.key === key(selection()) ? refreshDelay - (Date.now() - snapshot.checkedAt) : 0;
    if (remaining > 0) schedule(remaining);
    else void refresh();
  }
  function change() {
    window.history.replaceState({ ...window.history.state, favoriteStock: selection() }, '');
    void refresh();
  }
  typeSelect.addEventListener('change', change);
  hourSelect.addEventListener('change', change);
  button.addEventListener('click', () => void refresh());
  document.addEventListener('visibilitychange', whenVisible);
  const observer = typeof IntersectionObserver === 'function' && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    whenVisible();
  }, { rootMargin: '100px' });
  if (observer) observer.observe(tools.parentElement);
  else { visible = true; whenVisible(); }
  return () => {
    disposed = true;
    clearTimeout(timer);
    if (observer) observer.disconnect();
    document.removeEventListener('visibilitychange', whenVisible);
  };
}
