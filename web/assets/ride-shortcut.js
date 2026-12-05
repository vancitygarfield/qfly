import { api } from './api.js';
import { bookingState, dateKey, formatDate, formatTime, pickupOpensAt, pickupTicketPath, stationById, tariffClock } from './rentals.js';
import { groupPath } from './booking-group-data.js';

const refreshDelay = 20_000;
const pickupReminder = 24 * 60 * 60_000;
let cached;

const currentRental = (booking) => Number.isFinite(booking.endsAt) && Number.isFinite(booking.startsAt) &&
  ['booked', 'picked_up'].includes(bookingState(booking));

export function rememberOwnRental(user, booking) {
  const previous = cached?.owner === user.id ? cached : { owner: user.id, rentals: [], checkedAt: 0 };
  const rentals = previous.rentals.filter(item => item.id !== booking.id);
  if (currentRental(booking)) rentals.push(booking);
  cached = { ...previous, rentals };
}

function shortTime(seconds, overdue) {
  if (seconds < 60) return 'меньше минуты';
  const minutes = overdue ? Math.floor(seconds / 60) : Math.ceil(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? hours + ' ч' + (minutes % 60 ? ' ' + minutes % 60 + ' мин' : '') : minutes + ' мин';
}

function shortcut(rentals, now) {
  const rides = rentals.filter(item => item.status === 'picked_up');
  const trip = rides.reduce((nearest, item) => !nearest || item.endsAt < nearest.endsAt ? item : nearest, null);
  if (trip) {
    const { phase, seconds } = tariffClock(trip.endsAt, now);
    const overdue = phase === 'overdue';
    const group = rides.length > 1;
    return { phase, trip: true, label: group ? 'Активных поездок · ' + rides.length : 'Поездка идёт',
      endsAt: trip.endsAt, when: (overdue ? 'Просрочено ' : 'Осталось ') + shortTime(seconds, overdue),
      path: group ? '/account' : '/booking/' + encodeURIComponent(trip.id), action: group ? 'К поездкам' : 'К поездке' };
  }
  const booking = rentals.reduce((nearest, item) => item.status === 'booked' && item.endsAt > now &&
    pickupOpensAt(item) <= now + pickupReminder && (!nearest || item.startsAt < nearest.startsAt) ? item : nearest, null);
  if (!booking) return null;
  const opens = pickupOpensAt(booking);
  const ready = opens <= now;
  const endsAt = ready ? booking.endsAt : opens;
  const date = dateKey(endsAt) === dateKey(now) ? '' : formatDate(endsAt) + ', ';
  const target = booking.groupId ? groupPath(booking.groupId) : ready ? pickupTicketPath(booking.id) : '/booking/' + encodeURIComponent(booking.id);
  return { phase: ready ? 'pickup-ready' : 'pickup-later', trip: false,
    label: ready ? 'Можно забирать' : 'Ближайшая бронь', station: stationById(booking.stationId)?.name,
    endsAt, when: (ready ? 'до ' : 'выдача ') + date + formatTime(endsAt),
    path: target, action: ready ? booking.groupId ? 'QR-билеты' : 'QR-билет' : 'К брони' };
}

export function mountRideShortcut(root, user, href) {
  const strip = root.querySelector('[data-ride-shortcut]');
  if (!strip) return;
  const status = strip.querySelector('[data-ride-shortcut-title]');
  const station = strip.querySelector('[data-ride-shortcut-station]');
  const timing = strip.querySelector('[data-ride-shortcut-time]');
  const staleLabel = strip.querySelector('[data-ride-shortcut-stale]');
  const link = strip.querySelector('a');
  const action = link.querySelector('span');
  const bike = strip.querySelector('[data-shortcut-bike]');
  const calendar = strip.querySelector('[data-shortcut-calendar]');
  let rentals = cached?.owner === user.id ? cached.rentals : [];
  let stale = cached?.owner === user.id && Date.now() - cached.checkedAt > 2 * refreshDelay;
  let checking = false;
  let disposed = false;
  let timer;
  let selected;

  function draw() {
    if (document.hidden) return;
    const next = shortcut(rentals, Date.now());
    if (!next) {
      if (strip.contains(document.activeElement)) root.querySelector('main')?.focus({ preventScroll: true });
      if (selected) strip.hidden = true;
      selected = null;
      return;
    }
    if (next.label !== selected?.label) status.textContent = next.label;
    if (next.station !== selected?.station) {
      station.hidden = !next.station;
      station.textContent = next.station ? next.station + ' · ' : '';
    }
    if (next.trip !== selected?.trip) {
      bike.hidden = !next.trip;
      calendar.hidden = next.trip;
    }
    if (next.endsAt !== selected?.endsAt) timing.dateTime = new Date(next.endsAt).toISOString();
    if (next.when !== selected?.when) timing.textContent = next.when;
    if (next.phase !== selected?.phase) strip.dataset.phase = next.phase;
    if (next.path !== selected?.path) link.href = href(next.path);
    if (next.action !== selected?.action) {
      action.textContent = next.action;
      if (next.trip) link.setAttribute('aria-label', next.path === '/account' ? 'Открыть активные поездки' : 'Открыть активную поездку');
      else link.removeAttribute('aria-label');
    }
    staleLabel.hidden = !stale;
    strip.hidden = false;
    selected = next;
  }
  async function refresh() {
    if (disposed || checking || document.hidden) return;
    clearTimeout(timer);
    checking = true;
    try {
      const latest = await api.currentRentals();
      if (disposed) return;
      if (!Array.isArray(latest)) throw Error('Не удалось обновить прокат.');
      rentals = latest.filter(currentRental);
      cached = { owner: user.id, rentals, checkedAt: Date.now() };
      stale = false;
    } catch {
      stale = true;
    } finally {
      checking = false;
      if (!disposed) {
        draw();
        if (!document.hidden) timer = setTimeout(refresh, refreshDelay);
      }
    }
  }
  const onChange = () => void refresh();
  const onVisible = () => {
    if (document.hidden) clearTimeout(timer);
    else { draw(); onChange(); }
  };
  const onRestore = event => { if (event.persisted) onVisible(); };
  draw();
  onChange();
  const ticker = setInterval(draw, 1000);
  root.addEventListener('velostation:current-rentals', onChange);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', onRestore);
  return () => {
    disposed = true;
    clearTimeout(timer);
    clearInterval(ticker);
    root.removeEventListener('velostation:current-rentals', onChange);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pageshow', onRestore);
  };
}
