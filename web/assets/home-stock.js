import { api, remoteOffline } from './api.js';
import { formatTime, stations, types } from './rentals.js';
import { stockAt, stockCacheLifetime, stockRefreshDelay } from './station-alternatives.js';
import { escapeHtml, icon } from './views.js';
import { animateUpdate } from './motion.js';

const stationsPlural = new Intl.PluralRules('ru');

export function mountHomeStock(root, href) {
  const panel = root.querySelector('[data-home-stock]');
  if (!panel) return;
  const hours = Number(panel.dataset.homeStock);
  const select = panel.querySelector('[data-home-stock-type]');
  const mapLink = panel.querySelector('[data-home-stock-map]');
  const list = panel.querySelector('ul');
  const status = panel.querySelector('[data-home-stock-status]');
  const button = panel.querySelector('[data-home-stock-refresh]');
  const total = panel.querySelector('[data-home-stock-total]');
  const scheduleLink = panel.querySelector('[data-home-stock-schedule]');
  const snapshots = new Map();
  let visible = false;
  let disposed = false;
  let pending;
  let revision = 0;
  let timer;
  let listedMarkup = '';
  const previousType = window.history.state?.homeStockType;
  if (Object.hasOwn(types, previousType)) select.value = previousType;
  mapLink.href = mapPath();

  function mapPath(station) {
    const query = new URLSearchParams({ mode: 'now', type: select.value, hours });
    if (station) query.set('station', station);
    return href('/stations?' + query);
  }
  function paint(phase, snapshot) {
    if (snapshot && Date.now() - snapshot.fetchedAt >= stockCacheLifetime) snapshot = undefined;
    const known = snapshot ? stations.map(station => ({ station, count: stockAt(snapshot.counts, station.id, select.value) })) : [];
    const shortlist = known.filter(({ count }) => count > 0).sort((a, b) => b.count - a.count).slice(0, 3);
    const lastChecked = snapshot && formatTime(snapshot.at);
    const showCached = phase !== 'current' && Boolean(snapshot);
    const availableStations = known.filter(row => row.count > 0).length;
    const complete = known.length === stations.length && known.every(row => row.count != null);
    const markup = shortlist.map(({ station, count }) => `<li><a class="card home-stock-card" data-home-stock-station="${escapeHtml(station.id)}" href="${escapeHtml(mapPath(station.id))}">
      <span class="home-stock-pin">${icon('pin')}</span><span class="home-stock-place"><strong>${escapeHtml(station.name)}</strong>
        ${station.area ? `<small>${escapeHtml(station.area)}</small>` : ''}</span>
      <span class="home-stock-count">${showCached ? 'Было свободно ' : 'Свободно '}${count}</span>${icon('arrow')}</a></li>`).join('');
    if (markup !== listedMarkup) {
      const focused = list.contains(document.activeElement) ? document.activeElement.dataset.homeStockStation : undefined;
      list.innerHTML = markup;
      listedMarkup = markup;
      if (focused) (list.querySelector(`[data-home-stock-station="${CSS.escape(focused)}"]`) ?? select).focus({ preventScroll: true });
      if (shortlist.length) animateUpdate(list);
    }
    mapLink.href = mapPath();
    scheduleLink.href = href('/booking/new?' + new URLSearchParams({ mode:'schedule', type:select.value, hours }));
    scheduleLink.hidden = phase !== 'current' || !complete || availableStations > 0;
    total.hidden = phase !== 'current' || !complete || !availableStations;
    if (!total.hidden) {
      const ending = stationsPlural.select(availableStations) === 'one' ? 'станции' : 'станциях';
      total.textContent = `· Есть на ${availableStations} ${ending}`;
    }
    if (phase === 'checking') status.textContent = lastChecked ? 'Обновляем · данные на ' + lastChecked : 'Проверяем наличие…';
    else if (phase === 'offline') status.textContent = lastChecked ? 'Нет связи · данные на ' + lastChecked : 'Нет связи. Наличие обновится после подключения.';
    else if (phase === 'stale') status.textContent = lastChecked ? 'Последняя проверка в ' + lastChecked : 'Обновите наличие.';
    else if (phase === 'error') status.textContent = lastChecked ? 'Не обновилось · данные на ' + lastChecked : 'Не удалось проверить наличие.';
    else if (shortlist.length) status.textContent = 'Обновлено в ' + lastChecked;
    else status.textContent = complete ? 'Свободных велосипедов этого типа сейчас нет.' : 'Наличие по части станций уточняется.';
    panel.dataset.stockState = phase;
    button.setAttribute('aria-disabled', String(phase === 'checking'));
  }
  function schedule() {
    clearTimeout(timer);
    if (disposed || !visible || document.hidden) return;
    const snapshot = snapshots.get(select.value);
    const offline = remoteOffline();
    if (offline || snapshot?.legacy) {
      const now = Date.now();
      const checked = snapshot?.fetchedAt;
      const freshUntil = checked + stockRefreshDelay;
      const expiresAt = checked + stockCacheLifetime;
      const next = !offline && freshUntil > now ? freshUntil : expiresAt;
      if (next > now) timer = setTimeout(() => {
        paint(offline ? 'offline' : 'stale', snapshots.get(select.value));
        schedule();
      }, next - now);
    } else {
      const age = Date.now() - (snapshot?.fetchedAt ?? 0);
      timer = setTimeout(refresh, Math.max(1_000, panel.dataset.stockState === 'current' ? stockRefreshDelay - age : stockRefreshDelay));
    }
  }
  function goOffline() {
    if (!remoteOffline() || disposed) return;
    revision++;
    pending = undefined;
    paint('offline', snapshots.get(select.value));
    schedule();
  }
  async function refresh() {
    const type = select.value;
    if (disposed) return;
    if (remoteOffline()) { goOffline(); return; }
    if (pending === type) return;
    const token = ++revision;
    clearTimeout(timer);
    pending = type;
    const cached = snapshots.get(type);
    paint('checking', cached);
    try {
      const stock = await api.stationStockNow(hours, type);
      if (disposed || revision !== token) return;
      if (!Number.isFinite(stock?.startsAt) || !stations.some(station => stockAt(stock.counts, station.id, type) != null)) {
        throw Error('Не удалось проверить наличие.');
      }
      const snapshot = { at: stock.startsAt, counts: stock.counts, fetchedAt: Date.now(), legacy: stock.legacy };
      for (const id of Object.keys(types)) {
        if (stations.some(station => stockAt(stock.counts, station.id, id) != null)) snapshots.set(id, snapshot);
      }
      paint('current', snapshot);
    } catch {
      if (!disposed && revision === token) paint('error', cached);
    } finally {
      if (!disposed && revision === token) {
        pending = undefined;
        schedule();
      }
    }
  }
  function whenVisible() {
    clearTimeout(timer);
    if (!visible || document.hidden) return;
    const cached = snapshots.get(select.value);
    if (!remoteOffline() && panel.dataset.stockState === 'current' && cached && Date.now() - cached.fetchedAt < stockRefreshDelay) schedule();
    else void refresh();
  }
  select.addEventListener('change', () => {
    window.history.replaceState({ ...window.history.state, homeStockType: select.value }, '');
    const cached = snapshots.get(select.value);
    if (remoteOffline() || !cached || Date.now() - cached.fetchedAt >= stockRefreshDelay) {
      void refresh();
      return;
    }
    revision++;
    pending = undefined;
    paint('current', cached);
    schedule();
  });
  button.addEventListener('click', () => void refresh());
  const stockChanged = () => { if (visible && !document.hidden) void refresh(); };
  root.addEventListener('velostation:home-stock', stockChanged);
  document.addEventListener('visibilitychange', whenVisible);
  window.addEventListener('offline', goOffline);
  window.addEventListener('online', stockChanged);
  const observer = typeof IntersectionObserver === 'function' && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    whenVisible();
  }, { rootMargin: '80px' });
  if (observer) observer.observe(panel);
  else { visible = true; whenVisible(); }
  return () => {
    disposed = true;
    clearTimeout(timer);
    if (observer) observer.disconnect();
    root.removeEventListener('velostation:home-stock', stockChanged);
    document.removeEventListener('visibilitychange', whenVisible);
    window.removeEventListener('offline', goOffline);
    window.removeEventListener('online', stockChanged);
  };
}
