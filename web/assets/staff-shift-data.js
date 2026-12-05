import { api, remoteOffline } from './api.js';
import { formatTime } from './rentals.js';

export function mountShiftRefresh(root, onData) {
  const button = root.querySelector('[data-shift-refresh]');
  const freshness = root.querySelector('[data-shift-freshness]');
  let refreshedAt = Date.now();
  let timer;
  let refreshing = false;
  let disposed = false;
  let reconnecting = false;
  const unavailable = () => disposed || document.hidden || root.inert;
  const busy = () => root.querySelector('form[data-busy]');

  function schedule() {
    clearTimeout(timer);
    if (!unavailable() && !remoteOffline()) timer = setTimeout(refresh, 25_000);
  }

  function status(state, message) {
    freshness.dataset.state = state;
    if (freshness.textContent !== message) freshness.textContent = message;
  }

  function showOffline() {
    if (!remoteOffline() || unavailable()) return;
    clearTimeout(timer);
    status('stale', 'Нет связи · данные на ' + formatTime(refreshedAt));
  }

  function afterReconnect() {
    if (unavailable()) return;
    if (refreshing) reconnecting = true;
    else void refresh();
  }

  async function refresh(manual = false) {
    if (unavailable() || refreshing) return;
    clearTimeout(timer);
    if (remoteOffline()) { showOffline(); return; }
    if (busy()) {
      timer = setTimeout(refresh, 1000);
      return;
    }
    refreshing = true;
    button.setAttribute('aria-disabled', 'true');
    if (manual) status('pending', 'Обновляем список…');
    try {
      const latest = await api.staffBookings({ activeOnly: true });
      if (unavailable() || busy() || remoteOffline()) return;
      if (!Array.isArray(latest)) throw Error('Не удалось обновить список.');
      refreshedAt = Date.now();
      onData(latest);
      status('current', 'Обновлено в ' + formatTime(refreshedAt));
    } catch {
      if (remoteOffline()) showOffline();
      else if (!unavailable()) status('stale', 'Не удалось обновить · данные на ' + formatTime(refreshedAt));
    } finally {
      refreshing = false;
      button.removeAttribute('aria-disabled');
      if (reconnecting) { reconnecting = false; afterReconnect(); }
      else schedule();
    }
  }

  const onVisible = () => { if (document.hidden) clearTimeout(timer); else void refresh(); };
  const onChange = () => void refresh();
  button.addEventListener('click', () => void refresh(true));
  root.addEventListener('velostation:shift-refresh', onChange);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('offline', showOffline);
  window.addEventListener('online', afterReconnect);
  showOffline();
  schedule();
  return () => {
    disposed = true;
    clearTimeout(timer);
    root.removeEventListener('velostation:shift-refresh', onChange);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('offline', showOffline);
    window.removeEventListener('online', afterReconnect);
  };
}
