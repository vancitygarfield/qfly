import { api, remoteOffline } from './api.js';
import { formatTime, pickupOpensAt } from './rentals.js';
import { icon } from './views.js';

export function bookingStatusPanel() {
  return `<div class="booking-sync" data-booking-sync>
    <div class="booking-sync-reading"><span class="booking-sync-icon">${icon('alert')}${icon('check')}</span><p role="status"></p></div>
    <button type="button" class="button button-outline" hidden>${icon('refresh')} Проверить статус</button>
  </div>`;
}

export function mountBookingStatus(root, booking, onChange) {
  const panel = root.querySelector('[data-booking-sync]');
  if (!panel) return;
  const status = panel.querySelector('[role=status]');
  const retry = panel.querySelector('button');
  let timer;
  let labelTimer;
  let checking = false;
  let disposed = false;
  let expiryConfirmed = false;
  let lastChecked = Date.now();
  let reconnecting = false;
  const unavailable = () => disposed || document.hidden || root.inert;

  function schedule() {
    clearTimeout(timer);
    if (unavailable() || expiryConfirmed || remoteOffline()) return;
    const now = Date.now();
    const nearPickup = booking.status === 'booked' ? pickupOpensAt(booking) - now : 0;
    const interval = nearPickup > 20000 ? Math.min(60000, nearPickup) : 20000;
    const untilEnd = booking.status === 'booked' && booking.endsAt > now ? booking.endsAt - now : interval;
    timer = setTimeout(check, Math.min(interval, untilEnd));
  }

  async function check(manual = false) {
    clearTimeout(timer);
    if (unavailable() || checking) return;
    if (remoteOffline()) {
      handleOffline();
      return;
    }
    if (root.querySelector('form[data-busy]')) {
      timer = setTimeout(check, 1500);
      return;
    }
    checking = true;
    clearTimeout(labelTimer);
    const startFocus = document.activeElement;
    retry.setAttribute('aria-disabled', 'true');
    if (manual) {
      panel.dataset.state = 'checking';
      status.textContent = 'Проверяем статус…';
    }
    try {
      const latest = await api.booking(booking.id);
      if (unavailable() || remoteOffline() || root.querySelector('form[data-busy]')) return;
      lastChecked = Date.now();
      if (latest.status !== booking.status || latest.startsAt !== booking.startsAt || latest.endsAt !== booking.endsAt || latest.bikeId !== booking.bikeId) {
        onChange(latest);
        return;
      }
      expiryConfirmed = latest.status === 'booked' && latest.endsAt <= Date.now();
      if (retry === document.activeElement || manual && startFocus === document.activeElement) {
        (root.querySelector('h1[tabindex]') ?? root).focus({ preventScroll: true });
      }
      const restored = reconnecting;
      reconnecting = false;
      status.textContent = manual ? 'Статус подтверждён.' : restored ? 'Связь восстановлена. Статус обновлён.' : '';
      panel.dataset.state = manual || restored ? 'confirmed' : '';
      if (restored && !manual) {
        clearTimeout(labelTimer);
        labelTimer = setTimeout(() => {
          if (panel.dataset.state === 'confirmed') status.textContent = '';
        }, 4500);
      }
      retry.hidden = true;
    } catch {
      if (unavailable()) return;
      if (remoteOffline()) {
        handleOffline();
        return;
      }
      panel.dataset.state = 'error';
      status.textContent = 'Не удалось обновить статус. Последняя проверка в ' + formatTime(lastChecked) + '.';
      retry.hidden = false;
    } finally {
      checking = false;
      retry.removeAttribute('aria-disabled');
      schedule();
    }
  }
  const refresh = () => void check();
  function handleOffline() {
    if (disposed || expiryConfirmed) return;
    clearTimeout(timer);
    clearTimeout(labelTimer);
    reconnecting = true;
    panel.dataset.state = 'offline';
    const riding = root.querySelector('[data-ride-start]');
    status.textContent = riding ? 'Нет связи. Таймер продолжает идти. Для подтверждения возврата нужен интернет.'
      : 'Нет связи. Показан последний известный статус.';
    retry.hidden = true;
  }
  function handleOnline() {
    if (disposed || !reconnecting) return;
    panel.dataset.state = 'checking';
    status.textContent = 'Связь восстановлена. Уточняем статус…';
    refresh();
  }
  const onVisible = () => { if (document.hidden) clearTimeout(timer); else refresh(); };
  const onRestore = event => { if (event.persisted) refresh(); };
  retry.addEventListener('click', () => void check(true));
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', onRestore);
  if (!remoteOffline()) schedule();
  else handleOffline();
  window.addEventListener('offline', handleConnection);
  window.addEventListener('online', handleOnline);
  function handleConnection() { if (remoteOffline()) handleOffline(); }
  root.addEventListener('velostation:status-refresh', refresh);
  return () => {
    disposed = true;
    clearTimeout(timer);
    clearTimeout(labelTimer);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pageshow', onRestore);
    window.removeEventListener('offline', handleConnection);
    window.removeEventListener('online', handleOnline);
    root.removeEventListener('velostation:status-refresh', refresh);
  };
}
