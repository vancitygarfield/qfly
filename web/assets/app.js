import { activeQrRide, bikeById, brand, rentalDurations, stations, types } from './rentals.js';
import { layout, home, missing, escapeHtml, intro } from './views.js';
import { pricing, faq } from './information.js';
import { stationsView, mountStationMap } from './station-map.js';
import { routesView, mountRoutesMap } from './cycling-routes.js';
import { bookingForm, mountBooking, bookingDetail, bookingPath, readBookingForm, clearDraft } from './booking.js';
import { authView, accountView, profileView } from './account.js';
import { adminView } from './admin.js';
import { api, isDemo, loadCatalog, reserve } from './api.js';
import { storageKey } from './demo.js';
import { mountScrollReveal } from './motion.js';
import { mountMileageChart } from './mileage-chart.js';
import { tripMilestones, tripSummary } from './achievements.js';
import { mountAchievementNotices } from './achievement-notices.js';
import { mountAchievementSharing } from './achievement-sharing.js';
import { bikeScannerView, mountBikeScanner } from './bike-scanner.js';
import { bikeCheckoutView, mountBikeCheckout } from './bike-checkout.js';
import { mountRideTimer, rideView } from './ride.js';

const app = document.querySelector('#app');
const hashRoutes = document.querySelector('meta[name="velostation-routing"]')?.content === 'hash';
const pageViews = { '/': home, '/pricing': pricing, '/faq': faq };
const href = (path) => hashRoutes ? '#' + path : path;
const rideIntentKey = 'velostation-ride-intent';
const noStations = () => `<section class="container page narrow">${intro('Станции пока недоступны', 'Бронирование откроется, когда появятся работающие станции и тарифы.')}</section>`;
let renderId = 0;
let currentUser;
let disposePage = () => {};
function routeUrl() {
  if (!hashRoutes) return new URL(window.location.href);
  const hash = window.location.hash;
  return new URL(/^#\/(?![\/\\])/.test(hash) ? hash.slice(1) : '/', window.location.origin);
}
const accountPath = (user) => user.role === 'admin' ? '/staff' : '/account';
function authNext() {
  const next = routeUrl().searchParams.get('next') ?? '';
  return next === 'booking' || bookingPath.test(next) || /^\/(?:stations|booking\/new)(?:\?[^#]*)?$/.test(next) ? next : '';
}
function afterAuth(user, next) {
  return next === 'booking' ? '/booking/new?mode=schedule' : next || accountPath(user);
}
async function ridePath(selection) {
  const ride = await reserve(selection);
  clearDraft();
  return '/booking/' + encodeURIComponent(ride.id);
}
async function finishAuth(user, next) {
  const pending = JSON.parse(sessionStorage.getItem(rideIntentKey));
  if (!pending || pending.next !== next || authNext() !== next) return afterAuth(user, next);
  sessionStorage.removeItem(rideIntentKey);
  try {
    return await ridePath(pending.selection);
  } catch (error) {
    return { target: '/booking/new?' + new URLSearchParams({ bike: pending.selection.bikeId }), notice: error.message };
  }
}

async function render({ focus = false, notice = '' } = {}) {
  const attempt = ++renderId;
  const url = routeUrl();
  const path = url.pathname.replace(/\/$/, '') || '/';
  const bookingId = bookingPath.exec(path)?.[1];
  let content;
  let user;
  let account;
  try {
    await loadCatalog();
    if (attempt !== renderId) return;
    user = await api.currentUser();
    if (attempt !== renderId) return;
    if (path === '/auth/login' || path === '/auth/register') {
      const next = authNext();
      if (user) return navigate(afterAuth(user, next), true);
      content = authView(path, next, isDemo, notice);
    } else if (path === '/booking/new') {
      const params = url.searchParams;
      const bike = bikeById(params.get('bike'));
      const schedule = params.get('mode') === 'schedule' || ['station', 'type', 'repeat', 'start'].some((name) => params.has(name));
      if (params.has('bike') && !bike) content = bikeScannerView(href, true);
      else if (bike && params.get('later') === '1') return navigate('/booking/new?bike=' + bike.id, true);
      else if (bike && params.get('mode') !== 'schedule') content = bikeCheckoutView(bike, user, notice);
      else if (schedule) content = stations.length && Object.keys(types).length ? bookingForm(params, user) : noStations();
      else content = bikeScannerView(href);
    }
    else if (path === '/stations') content = stations.length && Object.keys(types).length ? stationsView(url.searchParams, user) : noStations();
    else if (path === '/routes') content = routesView(url.searchParams);
    else if (bookingId || ['/account', '/staff', '/profile'].includes(path)) {
      if (!user) return navigate('/auth/login' + (bookingId ? '?' + new URLSearchParams({ next: path }) : ''), true);
      if (bookingId) {
        const booking = await api.booking(bookingId);
        if (user.role === 'customer' && (activeQrRide(booking) || (booking.startsNow && booking.status === 'returned'))) {
          content = rideView(booking);
        } else {
          const scanUrl = new URL(href(path), window.location.origin + window.location.pathname).href;
          content = bookingDetail(booking, user, { url: scanUrl, demo: isDemo });
        }
      }
      else if (path === '/profile') content = profileView(user, notice);
      else if (path !== accountPath(user)) return navigate(accountPath(user), true);
      else if (path === '/staff') content = adminView(user, await api.staffBookings());
      else {
        const bookings = await api.bookings();
        const summary = tripSummary(bookings);
        account = { bookings, summary, milestones: tripMilestones(summary), notice, period: url.searchParams.get('period') };
        content = accountView(user, account);
      }
    } else content = Object.hasOwn(pageViews, path) ? pageViews[path]() : missing();
  } catch (error) {
    content = `<section class="container page narrow">${intro('Не удалось открыть страницу', escapeHtml(error.message))}
      <button class="button button-primary" data-retry>Повторить</button></section>`;
  }
  if (attempt !== renderId) return;
  const entering = app.querySelector('main')?.dataset.page !== path;
  currentUser = user;
  disposePage();
  app.innerHTML = layout(path, content, user);
  const main = app.querySelector('main');
  if (entering) main.classList.add('page-enter');
  for (const link of app.querySelectorAll('a[href^="/"]:not([href^="//"])')) link.setAttribute('href', href(link.getAttribute('href')));
  const disposeMap = path === '/routes' ? mountRoutesMap(app, href) : mountStationMap(app, href, user);
  const disposeScanner = mountBikeScanner(main, (target) => void navigate(target));
  const disposeRideTimer = mountRideTimer(main);
  const disposeScrollReveal = mountScrollReveal(main);
  const disposeAchievementNotices = account ? mountAchievementNotices(main, user.id, account, () => void render()) : () => {};
  disposePage = () => {
    disposeMap();
    disposeScanner();
    disposeRideTimer();
    disposeScrollReveal();
    disposeAchievementNotices();
  };
  mountBooking(app);
  mountBikeCheckout(main);
  if (path === '/account') {
    mountAchievementSharing(main);
    mountMileageChart(main, (period) => {
      const current = routeUrl();
      if (period === 'month') current.searchParams.set('period', period);
      else current.searchParams.delete('period');
      window.history.replaceState(null, '', href(current.pathname + current.search));
    });
  }
  document.title = path === '/' ? brand + ' — велопрокат в Астане' : app.querySelector('h1').textContent + ' · ' + brand;
  if (focus) main.focus({ preventScroll: true });
}

function navigate(path, replace = false, notice = '') {
  window.history[replace ? 'replaceState' : 'pushState'](null, '', href(path));
  window.scrollTo(0, 0);
  return render({ focus: true, notice });
}

app.addEventListener('click', (event) => {
  if (event.target.closest('[data-retry]')) return render();
  const link = event.target.closest('a');
  if (!link || link.origin !== window.location.origin || link.target ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (hashRoutes && !link.getAttribute('href')?.startsWith('#/')) return;
  event.preventDefault();
  navigate(hashRoutes ? link.hash.slice(1) : link.pathname + link.search + link.hash);
});

const actions = {
  async login(data) { const next = authNext(); return finishAuth(await api.login(data), next); },
  async register(data) {
    const next = authNext();
    const user = await api.register(data);
    if (user) return finishAuth(user, next);
    return {
      target: '/auth/login' + (next ? '?' + new URLSearchParams({ next }) : ''),
      notice: 'Проверьте почту и подтвердите email, затем войдите.',
    };
  },
  async logout() { await api.logout(); return '/'; },
  async profile(data) { await api.updateProfile(data); return { notice: 'Профиль сохранён.' }; },
  async removeFavorite(data) {
    await api.setFavoriteStation(data.stationId, false);
    return { notice: 'Станция удалена из избранного.', focus: true };
  },
  async reserve(_data, form) {
    const selection = readBookingForm(form);
    if (!currentUser) {
      const { stationId, type, bikeId, hours, startsAt } = selection;
      const query = new URLSearchParams({ mode: 'schedule', station: stationId, type, hours, start: startsAt });
      if (bikeId) query.set('bike', bikeId);
      if (routeUrl().searchParams.get('repeat') === '1') query.set('repeat', '1');
      return '/auth/login?' + new URLSearchParams({ next: '/booking/new?' + query });
    }
    const booking = await reserve(selection);
    clearDraft();
    return '/booking/' + encodeURIComponent(booking.id);
  },
  async startRide(data) {
    const bike = bikeById(data.bikeId);
    const hours = Number(data.hours);
    if (!bike || !rentalDurations.includes(hours)) throw Error('Выберите велосипед и тариф.');
    const selection = { stationId: bike.station.id, type: bike.type, bikeId: bike.id, hours, startsNow: true };
    if (currentUser) return ridePath(selection);
    const next = '/booking/new?' + new URLSearchParams({ bike: bike.id, intent: crypto.randomUUID() });
    sessionStorage.setItem(rideIntentKey, JSON.stringify({ next, selection }));
    return '/auth/login?' + new URLSearchParams({ next });
  },
  async finishRide(data) {
    const ride = await api.bookingAction(data.id, 'return', data.distanceKm);
    return { target: '/booking/' + encodeURIComponent(ride.id) };
  },
  async bookingAction(data) { await api.bookingAction(data.id, data.operation, data.distanceKm); },
};

app.addEventListener('submit', async (event) => {
  const form = event.target;
  if (!Object.hasOwn(actions, form.dataset.action)) return;
  event.preventDefault();
  if (form.dataset.busy) return;
  const button = event.submitter ?? form.querySelector('button[type=submit]');
  const message = form.querySelector('.form-message');
  const data = Object.fromEntries(new FormData(form, event.submitter ?? undefined));
  button.disabled = true;
  form.dataset.busy = 'true';
  if (message) message.textContent = '';
  const before = renderId;
  try {
    const result = await actions[form.dataset.action](data, form);
    if (before !== renderId) return;
    if (typeof result === 'string') await navigate(result);
    else if (result?.target) await navigate(result.target, true, result.notice);
    else await render(result);
  } catch (error) {
    if (message) message.textContent = error.message;
  } finally {
    delete form.dataset.busy;
    button.disabled = false;
    if (form.matches('#booking-form, #bike-checkout') && form.isConnected) form.dispatchEvent(new Event('velostation:refresh'));
  }
});
window.addEventListener(hashRoutes ? 'hashchange' : 'popstate', () => render());
if (isDemo) window.addEventListener('storage', (event) => {
  if (event.key !== storageKey || app.querySelector('form[data-busy]')) return;
  const path = routeUrl().pathname;
  if (path === '/staff' || path === '/account' || bookingPath.test(path)) void render();
  const stationFilters = app.querySelector('[data-station-filters]');
  if (stationFilters) {
    const detail = api.currentUser()?.favoriteStations;
    stationFilters.dispatchEvent(new CustomEvent('velostation:refresh', { detail }));
  } else app.querySelector('#booking-form, #bike-checkout')?.dispatchEvent(new Event('velostation:refresh'));
});
void render();
