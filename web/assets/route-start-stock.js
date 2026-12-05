import { api } from './api.js';
import { animateUpdate } from './motion.js';
import { formatTime, money, types } from './rentals.js';
import { stockAt } from './station-alternatives.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';
import { escapeHtml, icon } from './views.js';

const maxAge = 60_000;

export function routeStartStockView() {
  return `<details class="route-related-panel route-start-stock" data-route-start-stock hidden>
    <summary><span class="feature-icon">${icon('bike')}</span><span><strong>Велосипеды на старте</strong>
      <small data-route-stock-context></small></span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="route-start-body">
      <p role="status" data-route-stock-status></p>
      <ul aria-label="Наличие велосипедов по типам" data-route-stock-list></ul>
      <button class="button button-outline" type="button" data-route-stock-refresh>${icon('refresh')} Обновить наличие</button>
    </div>
  </details>`;
}

export function mountRouteStartStock(root, href) {
  const section = root.querySelector('[data-route-start-stock]');
  const context = section.querySelector('[data-route-stock-context]');
  const status = section.querySelector('[data-route-stock-status]');
  const list = section.querySelector('ul');
  const retry = section.querySelector('button');
  const snapshots = new Map();
  let current;
  let loading = false;
  let ageTimer;

  function render(snapshot, state) {
    clearTimeout(ageTimer);
    const { station, hours } = current;
    const cached = state !== 'fresh';
    const pause = stationPause(station, snapshot?.pauses);
    const time = snapshot && formatTime(snapshot.at);
    if (state === 'pending') status.textContent = time ? 'Обновляем · данные на ' + time : 'Проверяем наличие…';
    else if (state === 'error') status.textContent = time ? 'Не обновилось · данные на ' + time : 'Не удалось проверить наличие.';
    else if (state === 'stale') status.textContent = 'Обновите наличие · данные на ' + time;
    else status.textContent = pause ? pauseMessage(pause) : 'Проверено в ' + time + ' по Астане';
    const focusType = list.contains(document.activeElement) && document.activeElement.dataset.routeStockType;
    list.innerHTML = snapshot ? Object.entries(types).map(([type, item]) => {
      const count = snapshot.counts[type];
      const text = count == null ? 'Уточняется' : count === 0 ? cached ? 'На момент проверки не было' : 'Сейчас нет'
        : (cached ? 'Было свободно ' : 'Свободно ') + count;
      const path = '/stations?' + new URLSearchParams({ mode: 'now', station: station.id, type, hours });
      return `<li><span class="route-stock-bike">${icon(item.icon || 'bike')} <span><strong>${escapeHtml(item.name)}</strong>
        <small>${money(item.price * hours)} за ${hours} ч</small></span></span>
        ${count > 0 ? `<a href="${escapeHtml(href(path))}" data-route-stock-type="${escapeHtml(type)}">${text} ${icon('arrow')}</a>`
          : `<span class="route-stock-unavailable">${text}</span>`}</li>`;
    }).join('') : '';
    if (focusType) (list.querySelector(`[data-route-stock-type="${CSS.escape(focusType)}"]`) ?? retry).focus({ preventScroll: true });
    retry.setAttribute('aria-disabled', String(state === 'pending'));
    if (state === 'fresh') {
      animateUpdate(list);
      ageTimer = setTimeout(() => {
        if (section.open && current?.station === station && current.hours === hours) render(snapshot, 'stale');
      }, Math.max(0, snapshot.fetchedAt + maxAge - Date.now()));
    }
  }

  async function refresh(force = false) {
    if (!current || loading || !section.open || root.inert) return;
    const request = current;
    const { station, hours, key } = request;
    const ids = Object.keys(types);
    const cached = snapshots.get(key);
    if (!force && cached && Date.now() - cached.fetchedAt < maxAge) {
      render(cached, 'fresh');
      return;
    }
    loading = true;
    render(cached, 'pending');
    try {
      const stock = await api.stationStockNow(hours, ids[0], [station.id]);
      if (request !== current) return;
      const counts = Object.fromEntries(ids.map(id => [id, stockAt(stock?.counts, station.id, id)]));
      if (stock?.legacy) {
        const missing = ids.filter(id => counts[id] == null);
        const replies = await Promise.allSettled(missing.map(id => api.stationStockNow(hours, id, [station.id])));
        if (request !== current) return;
        replies.forEach((reply, index) => {
          const id = missing[index];
          if (reply.status === 'fulfilled') counts[id] = stockAt(reply.value?.counts, station.id, id);
        });
      }
      if (!Number.isFinite(stock?.startsAt) || ids.every(id => counts[id] == null)) throw Error('Наличие неизвестно');
      const snapshot = { at: stock.startsAt, fetchedAt: Date.now(), counts, pauses: stock.pauses };
      snapshots.set(key, snapshot);
      render(snapshot, 'fresh');
    } catch {
      if (request === current) render(cached, 'error');
    } finally {
      if (request === current) loading = false;
    }
  }
  const refreshVisible = () => { if (!document.hidden) void refresh(); };
  retry.addEventListener('click', () => void refresh(true));
  section.addEventListener('toggle', refreshVisible);
  document.addEventListener('visibilitychange', refreshVisible);
  window.addEventListener('online', refreshVisible);
  return {
    update(station, hours) {
      if (current?.station.id === station.id && current.hours === hours) return;
      const focused = section.contains(document.activeElement);
      clearTimeout(ageTimer);
      section.hidden = hours == null;
      current = hours == null ? undefined : { station, hours, key: station.id + ':' + hours };
      loading = false;
      if (!current) {
        section.open = false;
        if (focused) root.querySelector('[data-route-pace]')?.focus({ preventScroll: true });
        return;
      }
      context.textContent = station.name + ' · тариф на ' + hours + ' ч';
      if (section.open) void refresh();
    },
    dispose() {
      current = undefined;
      clearTimeout(ageTimer);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('online', refreshVisible);
    },
  };
}
