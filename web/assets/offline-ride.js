import { formatTime, stationById } from './rentals.js';
import { icon } from './views.js';
import { meetingNote } from './station-meeting.js';
import { encode } from './uqr.js';

const rootUrl = new URL('../', import.meta.url);
const storageKey = 'velostation-offline-ride:' + rootUrl.pathname;
const workerUrl = new URL('velostation-worker.js', rootUrl);
const cacheName = 'velostation-offline:' + rootUrl.pathname;
const offlineUrl = new URL('offline.html', rootUrl);
const maxAge = 86_400_000;
let registration;

export function offlineRidePanel() {
  return `<section class="card offline-ride-panel" data-offline-ride aria-labelledby="offline-ride-title" hidden>
    <div class="offline-ride-icon">${icon('download')}</div><div class="offline-ride-content">
      <h2 id="offline-ride-title">Поездка без связи</h2>
      <p data-offline-ride-description>Сохраните время поездки и станцию возврата для этой вкладки.</p>
      <p class="offline-ride-status" data-offline-ride-status role="status"></p>
    </div>
    <button class="button button-outline" type="button" data-save-offline-ride>Сохранить для офлайна</button>
  </section>`;
}

function offlineSupported() {
  return window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
}

function storedRide() {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey));
  } catch { return null; }
}
const recent = ride => Number.isFinite(ride?.savedAt) && Date.now() - ride.savedAt < maxAge;

export function clearOfflineRide() {
  try { sessionStorage.removeItem(storageKey); } catch { /* Storage may be disabled. */ }
}

function storeRide(user, booking) {
  const station = stationById(booking.stationId);
  let returnCode;
  if (!booking.startsNow) {
    const path = 'booking/' + encodeURIComponent(booking.id);
    const hash = document.querySelector('meta[name=velostation-routing]')?.content === 'hash';
    const url = new URL(hash ? '#/' + path : path, rootUrl);
    const { size, data } = encode(url.href, { border: 4 });
    returnCode = { size, bits: data.map(row => row.map(cell => cell ? '1' : '0').join('')).join('') };
  }
  sessionStorage.setItem(storageKey, JSON.stringify({
    owner: user.id,
    id: booking.id,
    bikeId: booking.bikeId,
    start: booking.pickedUpAt ?? booking.startsAt,
    end: booking.endsAt,
    requiresStaff: !booking.startsNow,
    returnCode,
    savedAt: Date.now(),
    station: { name: station?.name ?? booking.stationId, area: station?.area ?? '', note: meetingNote(station), lat: station?.lat, lon: station?.lon },
  }));
}

export function reconcileOfflineRide(user, booking, bookings) {
  const saved = storedRide();
  if (!saved) return;
  if (user?.role !== 'customer' || user.id !== saved.owner || !recent(saved)) {
    clearOfflineRide();
    return;
  }
  const latest = booking?.id === saved.id ? booking : bookings?.find(item => item.id === saved.id);
  if (!latest) return;
  if (latest.status !== 'picked_up') clearOfflineRide();
  else {
    try { storeRide(user, latest); } catch { /* Keep the previous copy if storage is unavailable. */ }
  }
}

export function savedOfflineUrl(bookingId, user) {
  const saved = storedRide();
  if (!bookingId || saved?.id !== bookingId || user && saved.owner !== user.id || !recent(saved)) return '';
  const url = new URL(offlineUrl);
  if (document.querySelector('meta[name=velostation-routing]')?.content === 'hash') url.searchParams.set('routing', 'hash');
  url.hash = '/booking/' + encodeURIComponent(bookingId);
  return url.href;
}

export function registerSiteWorker() {
  if (!offlineSupported()) return Promise.resolve();
  registration ??= register().catch(error => { registration = undefined; throw error; });
  return registration;
}

async function register() {
  const service = navigator.serviceWorker;
  const existing = await service.getRegistration(rootUrl.href);
  const current = existing?.active ?? existing?.waiting ?? existing?.installing;
  if (existing?.scope === rootUrl.href && current && current.scriptURL !== workerUrl.href) {
    throw Error('В этой версии сайта офлайн-карточка недоступна.');
  }
  return service.register(workerUrl, { scope: rootUrl.href });
}

async function prepareOfflinePage() {
  const service = navigator.serviceWorker;
  await registerSiteWorker();
  const cache = await caches.open(cacheName);
  try { await cache.add(new Request(offlineUrl, { cache: 'reload', signal: AbortSignal.timeout(5000) })); }
  catch (error) { if (!await cache.match(offlineUrl)) throw error; }
  if (service.controller?.scriptURL === workerUrl.href) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(Error('Браузер пока не подготовил офлайн-доступ.')), 8000);
    function finish(error) {
      clearTimeout(timer);
      service.removeEventListener('controllerchange', controlled);
      if (error) reject(error);
      else resolve();
    }
    function controlled() {
      if (service.controller?.scriptURL === workerUrl.href) finish();
    }
    service.addEventListener('controllerchange', controlled);
    controlled();
  });
}

export function mountOfflineRide(root, user, booking) {
  const panel = root.querySelector('[data-offline-ride]');
  if (!panel || !offlineSupported() || user?.role !== 'customer' || booking?.status !== 'picked_up') return;
  const button = panel.querySelector('[data-save-offline-ride]');
  const status = panel.querySelector('[data-offline-ride-status]');
  if (!booking.startsNow) panel.querySelector('[data-offline-ride-description]').textContent = 'Сохраните таймер, станцию и QR для возврата в этой вкладке.';
  const savedHere = () => {
    const saved = storedRide();
    return saved?.id === booking.id && saved.owner === user.id && recent(saved) ? saved : null;
  };
  function paint(message) {
    const saved = savedHere();
    button.textContent = saved ? 'Убрать офлайн-копию' : 'Сохранить для офлайна';
    panel.toggleAttribute('data-offline-saved', Boolean(saved));
    status.textContent = message ?? (saved ? 'Сохранено в этой вкладке в ' + formatTime(saved.savedAt) + '.' : '');
  }
  panel.hidden = false;
  paint();
  button.addEventListener('click', async () => {
    if (savedHere()) {
      clearOfflineRide();
      paint('Офлайн-копия удалена.');
      return;
    }
    button.disabled = true;
    status.textContent = 'Подготавливаем офлайн-карточку…';
    try {
      await prepareOfflinePage();
      if (!panel.isConnected) return;
      storeRide(user, booking);
      paint();
    } catch {
      paint('Не удалось сохранить поездку. Проверьте связь и попробуйте снова.');
    } finally {
      button.disabled = false;
    }
  });
}
