import { api, isDemo } from './api.js';
import { tripMilestones, tripSummary } from './achievements.js';
import { bookingState } from './rentals.js';
import { icon } from './views.js';

const storagePrefix = 'velostation-achievement-notices-v1';
const activationKey = storagePrefix + ':started';
const inMemory = new Map();

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* The notice can still be shown when storage is unavailable. */ }
}

const savedStart = read(activationKey);
const activeSince = Number.isFinite(savedStart) ? savedStart : Date.now();
if (!Number.isFinite(savedStart)) save(activationKey, activeSince);

function showNotice(slot, milestones) {
  const card = document.createElement('div');
  card.className = 'achievement-notice';
  const title = milestones.length === 1 ? 'Новое достижение' : 'Новые достижения';
  const symbol = milestones.length === 1 ? milestones[0].symbol : 'check';
  card.innerHTML = `<span class="achievement-notice-emblem">${icon(symbol)}</span>
    <div class="achievement-notice-copy">
      <p>${title}</p>
      ${milestones.map(({ id, title: achievement }) => `<button type="button" class="notice-award" aria-controls="award-${id}"
        aria-label="Показать в истории награду «${achievement}»">${achievement} ${icon('arrow')}</button>`).join('')}
    </div>
    <button type="button" class="notice-close" aria-label="Закрыть уведомление"><span aria-hidden="true">×</span></button>`;
  const close = card.querySelector('.notice-close');
  const announcement = document.querySelector('[data-achievement-announcement]');
  const canHover = window.matchMedia('(hover: hover)').matches;
  let timer;
  function dismiss() {
    clearTimeout(timer);
    card.remove();
    if (!slot.childElementCount) announcement.textContent = '';
  }
  function schedule() {
    clearTimeout(timer);
    if (card.isConnected && !(canHover && card.matches(':hover')) && !card.contains(document.activeElement)) {
      timer = setTimeout(dismiss, 8_000);
    }
  }
  close.addEventListener('click', () => {
    const wasFocused = document.activeElement === close;
    dismiss();
    if (wasFocused) document.querySelector('main')?.focus({ preventScroll: true });
  });
  card.querySelector('.achievement-notice-copy').addEventListener('click', event => {
    const button = event.target.closest('.notice-award');
    if (!button) return;
    const row = document.getElementById(button.getAttribute('aria-controls'));
    if (!row) return;
    dismiss();
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center' });
  });
  card.addEventListener('pointerenter', (event) => {
    if (canHover && event.pointerType !== 'touch') clearTimeout(timer);
  });
  card.addEventListener('pointerleave', schedule);
  card.addEventListener('focusin', () => clearTimeout(timer));
  card.addEventListener('focusout', () => queueMicrotask(schedule));
  slot.append(card);
  announcement.textContent = title + '. ' + milestones.map(({ title }) => title).join('. ') + '.';
  schedule();
  return dismiss;
}

export function mountAchievementNotices(root, userId, { bookings, milestones }, onUnlock) {
  const earned = milestones.filter(({ earned }) => earned);
  const observed = new Set(earned.map(({ id }) => id));
  const key = storagePrefix + ':' + userId;
  const shouldRefresh = !isDemo && earned.length < milestones.length &&
    bookings.some((booking) => ['booked', 'picked_up'].includes(bookingState(booking)));
  let disposed = false;
  let refreshing = false;
  let dismissNotice;

  function announce() {
    if (!earned.length || disposed || document.hidden) return;
    const slot = document.querySelector('[data-achievement-notices]');
    if (!slot) return;
    const claim = () => {
      if (disposed || document.hidden) return;
      const saved = read(key);
      const seen = new Set([...(Array.isArray(saved) ? saved : []), ...(inMemory.get(key) ?? [])]);
      if (!Array.isArray(saved) && !inMemory.has(key)) {
        const olderTrips = bookings.filter(({ returnedAt }) => !Number.isFinite(returnedAt) || returnedAt < activeSince);
        for (const { id, earned } of tripMilestones(tripSummary(olderTrips))) {
          if (earned) seen.add(id);
        }
      }
      const fresh = earned.filter(({ id }) => !seen.has(id));
      for (const { id } of fresh) seen.add(id);
      inMemory.set(key, seen);
      save(key, [...seen]);
      if (fresh.length) dismissNotice = showNotice(slot, fresh);
    };
    if (navigator.locks) void navigator.locks.request(key, claim).catch(claim);
    else claim();
  }

  async function refresh() {
    if (!shouldRefresh || disposed || document.hidden || refreshing || root.querySelector('form[data-busy]')) return;
    refreshing = true;
    try {
      const updated = tripMilestones(tripSummary(await api.bookings()));
      if (!disposed && updated.some(({ id, earned }) => earned && !observed.has(id))) onUnlock();
    } catch {
      // A temporary connection error leaves the current view available.
    } finally {
      refreshing = false;
    }
  }

  function checkVisible() {
    announce();
    void refresh();
  }
  announce();
  document.addEventListener('visibilitychange', checkVisible);
  const timer = shouldRefresh ? setInterval(refresh, 12_000) : undefined;
  return () => {
    disposed = true;
    dismissNotice?.();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', checkVisible);
  };
}
