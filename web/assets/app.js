import { bikeById, bookingState, brand, formatDateTime, monthlyRideGoal, readTripDistance, rentalDurations, stations, types } from './rentals.js';
import { layout, home, missing, noStations, pageError, publicStatus } from './views.js';
import { mountBikeStudioLauncher } from './bike-studio-launcher.js';
import { staffBikePath } from './fleet-status.js';
import { homeRouteHighlights } from './route-highlights.js';
import { bookingPath, clearDraft } from './booking-session.js';
import { emailAddress, passwordChangeFields } from './credentials.js';
import { clearEmailConfirmation, emailConfirmationView, getEmailConfirmation, mountEmailConfirmation, resendDelay, saveEmailConfirmation } from './email-confirmation.js';
import { api, bookingAfterAction, checkGroupReservation, isDemo, loadCatalog, reserve } from './api.js';
import { storageKey } from './demo.js';
import { mountScrollReveal } from './motion.js';
import { mountBookingStatus } from './booking-status.js';
import { readBikeReport, readReportAssignment, readReportedRepair, readReportHistory, reportHistoryQuery } from './bike-report-data.js';
import { mountRideShortcut, rememberOwnRental } from './ride-shortcut.js';
import { mountHomeStock } from './home-stock.js';
import { bikeNumber, isBikeNumber } from './bike-registration-data.js';
import { mountStationNavigation } from './station-navigation.js';
import { readStationChange } from './station-management-data.js';
import { readStationPause } from './station-pause-data.js';
import { clearOfflineRide, mountOfflineRide, reconcileOfflineRide, registerSiteWorker, savedOfflineUrl } from './offline-ride.js';
import { mountAppInstall } from './app-install.js';
import { mountTheme } from './theme.js';
import { clearRideOdometer, clearRideReminder } from './ride-session.js';
import { bookingGroupPath, groupPath } from './booking-group-data.js';
import { readMonthlyGoalMeters } from './monthly-goal-data.js';
import { readBikeSwap } from './booking-bike-swap-data.js';
import { keepDialogAboveKeyboard } from './dialog-viewport.js';
import { trackNavigationViewport } from './navigation-viewport.js';

const app = document.querySelector('#app');
keepDialogAboveKeyboard(app);
const navigationViewport = trackNavigationViewport(app);
const hashRoutes = document.querySelector('meta[name="velostation-routing"]')?.content === 'hash';
const href = (path) => hashRoutes ? '#' + path : path;
const rideIntentKey = 'velostation-ride-intent';
const publicPages = new Set(['/', '/stations', '/routes', '/routes/preview', '/pricing', '/faq']);
const activity = document.querySelector('.route-activity');
let renderId = 0;
let currentUser;
let disposePage = () => {};
function cleanUp(...disposers) { return () => disposers.forEach(dispose => dispose?.()); }
function routeUrl() {
  if (!hashRoutes) return new URL(window.location.href);
  const hash = window.location.hash;
  return new URL(/^#\/(?![\/\\])/.test(hash) ? hash.slice(1) : '/', window.location.origin);
}
const accountPath = (user) => user.role === 'admin' ? '/staff' : '/account';
const confirmationPath = next => '/auth/confirm-email' + (next ? '?' + new URLSearchParams({ next }) : '');
function authNext() {
  const next = routeUrl().searchParams.get('next') ?? '';
  return next === 'booking' || bookingGroupPath.test(next) || bookingPath.test(next.replace(/\?ticket=1$/, '')) || /^\/(?:profile|stations|booking\/new|bikes\/report|account(?:\/reports)?|staff(?:\/(?:history|stats|bikes|stations|scan|reports|plan))?)(?:\?[^#]*)?$/.test(next) ? next : '';
}
function afterAuth(user, next) {
  return next === 'booking' ? '/booking/new?mode=schedule' : next || accountPath(user);
}
async function ridePath(selection) {
  const ride = await reserve(selection);
  clearDraft();
  return '/booking/' + encodeURIComponent(ride.id);
}
const movedBikeNotice = 'Велосипед теперь на другой станции. Проверьте станцию перед подтверждением.';
async function confirmLocationAfterError(selection, error) {
  if (!selection.bikeId) throw error;
  await loadCatalog(true).catch(() => {});
  const bike = bikeById(selection.bikeId);
  if (!bike || bike.station.id === selection.stationId) throw error;
  return { notice: movedBikeNotice, focus: true };
}
function pendingRide(next) {
  let pending;
  try {
    pending = JSON.parse(sessionStorage.getItem(rideIntentKey));
  } catch {
    return null;
  }
  if (!next || pending?.next !== next) return null;
  const selection = pending.selection;
  const bike = bikeById(selection?.bikeId);
  if (!bike || selection.startsNow !== true || !rentalDurations.includes(selection.hours) ||
      selection.stationId !== bike.station.id || selection.type !== bike.type) return null;
  return { selection, bike };
}
async function finishAuth(user, next) {
  const pending = pendingRide(next);
  if (!pending || authNext() !== next) return afterAuth(user, next);
  sessionStorage.removeItem(rideIntentKey);
  try {
    return await ridePath(pending.selection);
  } catch (error) {
    return { target: '/booking/new?' + new URLSearchParams({ bike: pending.selection.bikeId }), notice: error.message };
  }
}

async function render({ focus = false, notice = '', goalNotice, passwordNotice, focusBike, refreshCatalog = false, returnBooking, updatedBooking } = {}) {
  const attempt = ++renderId;
  const url = routeUrl();
  const path = url.pathname.replace(/\/$/, '') || '/';
  const bookingId = bookingPath.exec(path)?.[1];
  const groupId = bookingGroupPath.exec(path)?.[1];
  const routeKey = path + url.search;
  const previousMain = app.querySelector('main[data-page]');
  const changingRoute = previousMain?.dataset.route !== routeKey;
  if (previousMain) previousMain.inert = changingRoute;
  const activityTimer = previousMain && setTimeout(() => {
    if (attempt === renderId && activity) activity.textContent = changingRoute ? 'Открываем страницу…' : 'Обновляем данные…';
  }, 350);
  let content;
  let user;
  let userResolved = false;
  let catalogUnavailable = false;
  let sessionUnavailable = false;
  let account;
  let dashboard;
  let mountPage;
  let staffOrigin;
  let watchedBooking;
  try {
    const passwordPage = (path === '/auth/recover' || path === '/auth/set-password') && api.requestPasswordReset;
    const refresh = refreshCatalog || Boolean(bookingId && !updatedBooking) || ['/stations', '/staff/bikes', '/staff/stations'].includes(path) ||
      path === '/booking/new' && url.searchParams.has('bike');
    const catalog = passwordPage ? null : loadCatalog(refresh).catch(error => {
      if (path !== '/' && path !== '/faq' && (path !== '/stations' || !stations.length)) throw error;
      catalogUnavailable = true;
    });
    const identity = Promise.resolve().then(() => api.currentUser()).then(value => ({ value, resolved: true }), error => {
      if (!publicPages.has(path)) throw error;
      return { value: null, resolved: false };
    });
    const [session] = await Promise.all([identity, catalog]);
    user = session.value;
    userResolved = session.resolved;
    sessionUnavailable = !session.resolved;
    if (attempt !== renderId) return;
    const resetting = api.validPasswordRecovery?.(user?.id);
    if (resetting && path !== '/auth/set-password') return navigate('/auth/set-password', true);
    if (passwordPage) {
      const { passwordRecoveryView } = await import('./password-recovery.js');
      content = passwordRecoveryView({ setting: path === '/auth/set-password', email: resetting ? user.email : '', next: authNext(), notice });
    } else if (['/auth/login', '/auth/register', '/auth/confirm-email'].includes(path)) {
      const next = authNext();
      if (user) {
        clearEmailConfirmation();
        return navigate(afterAuth(user, next), true);
      }
      const pending = getEmailConfirmation();
      if (path === '/auth/confirm-email') {
        content = emailConfirmationView({ next, pending: api.resendSignup ? pending : null, notice });
        mountPage = mountEmailConfirmation;
      } else {
        const { authView, mountAuth } = await import('./account.js');
        content = authView(path, next, isDemo, notice, pendingRide(next), path === '/auth/login' ? pending?.email : '', Boolean(api.requestPasswordReset));
        mountPage = mountAuth;
      }
    } else if (path === '/booking/new') {
      const params = url.searchParams;
      const bike = bikeById(params.get('bike'));
      const mode = params.get('mode');
      const repeat = params.get('repeat') === '1';
      const schedule = mode === 'schedule' || !['scan', 'number'].includes(mode) && ['station', 'type', 'repeat', 'start'].some((name) => params.has(name));
      const invalid = params.has('bike') && !bike && !repeat;
      if (bike && params.get('later') === '1') return navigate('/booking/new?bike=' + bike.id, true);
      if (bike && mode !== 'schedule' && !repeat) {
        const { bikeCheckoutView, mountBikeCheckout } = await import('./bike-checkout.js');
        content = bikeCheckoutView(bike, user, notice, Number(params.get('hours')));
        mountPage = main => mountBikeCheckout(main, href, user);
      } else if (!invalid && schedule) {
        if (!stations.length || !Object.keys(types).length) content = noStations(user);
        else {
          const { bookingForm, mountBooking } = await import('./booking.js');
          content = bookingForm(params, user, notice);
          mountPage = main => mountBooking(main, href);
        }
      } else {
        const { bikeNumberView, bikeScannerView, mountBikeScanner } = await import('./bike-scanner.js');
        content = !invalid && mode === 'number' ? bikeNumberView(params)
          : bikeScannerView(href, invalid, invalid || mode === 'scan' ? params : undefined);
        mountPage = main => mountBikeScanner(main, target => void navigate(target), () => loadCatalog(true));
      }
    }
    else if (path === '/stations') {
      if (!stations.length || !Object.keys(types).length) content = noStations(user);
      else {
        const { stationsView, mountStationMap } = await import('./station-map.js');
        content = stationsView(url.searchParams, user);
        mountPage = main => mountStationMap(main, href, user);
      }
    }
    else if (path === '/routes' || path === '/routes/preview') {
      const { routesView, routePreviewView, mountRoutesMap } = await import('./cycling-routes.js');
      content = (path === '/routes' ? routesView : routePreviewView)(url.searchParams);
      mountPage = main => mountRoutesMap(main, href);
    }
    else if (bookingId || groupId || ['/account', '/account/reports', '/staff', '/staff/history', '/staff/stats', '/staff/bikes', '/staff/stations', '/staff/scan', '/staff/reports', '/staff/plan', '/bikes/report', '/profile'].includes(path)) {
      if (!user) {
        const next = bookingId || groupId || path.startsWith('/staff') || ['/profile', '/bikes/report', '/account/reports'].includes(path) || path === '/account' && url.search;
        return navigate('/auth/login' + (next ? '?' + new URLSearchParams({ next: path + url.search }) : ''), true);
      }
      if (groupId) {
        const [{ bookingGroupView, mountBookingGroup }, group] = await Promise.all([import('./booking-group.js'), api.bookingGroup(groupId)]);
        content = bookingGroupView(group);
        mountPage = main => mountBookingGroup(main, group, href);
      }
      else if (bookingId) {
        const booking = updatedBooking?.owner === user.id && updatedBooking.booking.id === bookingId
          ? updatedBooking.booking : await api.booking(bookingId);
        const returnPath = window.history.state?.accountOrigin;
        const accountOrigin = user.role === 'customer' && typeof returnPath === 'string' &&
          /^\/account(?:\?[^#]*)?$/.test(returnPath) ? returnPath : '';
        watchedBooking = booking;
        const scanUrl = new URL(href(path), window.location.origin + window.location.pathname).href;
        if (user.role === 'customer' && booking.status === 'returned') {
          clearRideOdometer(booking.id);
          clearRideReminder(booking.id);
          const [{ completedRideView }, { mountTripSharing }] = await Promise.all([import('./ride.js'), import('./trip-sharing.js')]);
          content = completedRideView(booking, accountOrigin, window.history.state?.accountSource ?? (accountOrigin ? 'archive' : undefined));
          mountPage = mountTripSharing;
        } else if (user.role === 'customer' && booking.status === 'picked_up') {
          const [{ rideView, mountRideTimer }, { mountRideOdometer }, { mountRideTracking }] = await Promise.all([
            import('./ride.js'), import('./ride-odometer.js'), import('./ride-tracking.js'),
          ]);
          content = rideView(booking, notice, { url: scanUrl, demo: isDemo });
          mountPage = main => cleanUp(mountRideTimer(main, booking), mountRideOdometer(main, booking, user.id), mountRideTracking(main));
        } else {
          const origin = window.history.state?.staffOrigin;
          const staff = user.role === 'admin';
          if (staff && typeof origin === 'string' && /^\/staff(?:\/(?:history|scan|plan|stats))?(?:\?[^#]*)?$/.test(origin)) staffOrigin = origin;
          const [{ bookingDetail, mountStaffBooking, mountPickupPass }, { mountBookingCancellation }] = await Promise.all([
            import('./booking.js'), import('./booking-cancellation.js'),
          ]);
          let mileageHistory;
          if (staff && booking.status === 'returned') {
            try { mileageHistory = await api.mileageHistory(booking.id); }
            catch { mileageHistory = { error: true }; }
          }
          content = bookingDetail(booking, user, { url: scanUrl, demo: isDemo, staffOrigin, notice, accountOrigin, mileageHistory });
          if (staff) {
            const [{ mountBookingBikeSwap }, { mountStaffRenterContacts }, { mountRideTracking }] = await Promise.all([
              import('./booking-bike-swap.js'), import('./staff-renter-contact.js'), import('./ride-tracking.js'),
            ]);
            mountPage = main => {
              const close = cleanUp(mountStaffBooking(main, booking), mountBookingCancellation(main), mountRideTracking(main));
              mountBookingBikeSwap(main, booking, href);
              mountStaffRenterContacts(main);
              return close;
            };
          } else mountPage = main => cleanUp(mountPickupPass(main, booking), mountBookingCancellation(main));
        }
      }
      else if (path === '/profile') {
        const [{ profileView }, { mountProfilePassword }] = await Promise.all([import('./account.js'), import('./profile-password.js')]);
        content = profileView(user, notice, { canChangePassword: !isDemo || user.role !== 'admin', passwordNotice });
        mountPage = mountProfilePassword;
      }
      else if (path === '/bikes/report') {
        const bike = bikeById(url.searchParams.get('bike'));
        const linkedBooking = bookingPath.exec('/booking/' + url.searchParams.get('booking'))?.[1];
        const [{ bikeReportView }, report] = await Promise.all([import('./bike-report.js'), bike && api.bikeReport(bike.id)]);
        content = bikeReportView(bike, linkedBooking, report, user.role === 'admin');
      }
      else if (path === '/staff/scan' && user.role === 'admin') {
        const { mountTicketScanner, ticketScannerView } = await import('./ticket-scanner.js');
        content = ticketScannerView();
        mountPage = main => mountTicketScanner(main, href, target =>
          void navigate(target, false, '', bookingPath.test(target) ? { staffOrigin: '/staff/scan' } : null));
      }
      else if (path === (user.role === 'admin' ? '/staff/reports' : '/account/reports')) {
        const staff = user.role === 'admin';
        const filters = readReportHistory(url.searchParams, staff);
        const [{ bikeReportHistoryView }, history] = await Promise.all([import('./bike-report.js'), api.bikeReportHistory(filters, staff)]);
        content = bikeReportHistoryView(filters, history, { staff, staffId: user.id, notice });
      }
      else if (path === '/staff/bikes' && user.role === 'admin') {
        const [{ staffBikesView, mountStaffBikes }, fleet] = await Promise.all([import('./staff-bikes.js'), api.staffFleet()]);
        content = staffBikesView(fleet, url.searchParams, notice);
        mountPage = main => mountStaffBikes(main, fleet, href, focusBike);
      }
      else if (path === '/staff/stations' && user.role === 'admin') {
        const [{ mountStaffStations, staffStationsView }, directory] = await Promise.all([import('./staff-stations.js'), api.staffStations()]);
        content = staffStationsView(directory, url.searchParams, notice);
        mountPage = main => mountStaffStations(main, href);
      }
      else if (path === '/staff/history' && user.role === 'admin') {
        const [{ rentalHistoryView, mountRentalHistory }, staffHistory] = await Promise.all([import('./rental-history.js'),
          api.staffBookings({ withContacts: true, bikeId: url.searchParams.get('bike') })]);
        content = rentalHistoryView(staffHistory, url.searchParams);
        mountPage = main => mountRentalHistory(main, staffHistory, href, returnBooking);
      }
      else if (path === '/staff/plan' && user.role === 'admin') {
        const [{ staffPlanView, mountStaffPlan }, staffData] = await Promise.all([import('./staff-plan.js'), api.staffBookings({ activeOnly: true })]);
        content = staffPlanView();
        mountPage = main => mountStaffPlan(main, staffData, url.searchParams, href);
      }
      else if (path === '/staff' && user.role === 'admin') {
        const [{ adminView, mountAdmin }, { mountBookingCancellation }, { mountStaffRenterContacts }, staffData] = await Promise.all([
          import('./admin.js'), import('./booking-cancellation.js'), import('./staff-renter-contact.js'), api.staffBookings({ activeOnly: true }),
        ]);
        content = adminView(notice);
        mountPage = main => {
          const close = cleanUp(mountAdmin(main, staffData, url.searchParams, href, returnBooking), mountBookingCancellation(main));
          mountStaffRenterContacts(main);
          return close;
        };
      }
      else if (path === '/staff/stats' && user.role === 'admin') {
        const { staffStatsView, mountStaffStats, staffReportSince } = await import('./staff-stats.js');
        const staffData = await api.staffBookings({ reportSince: staffReportSince() });
        content = staffStatsView(staffData, url.searchParams);
        mountPage = main => mountStaffStats(main, staffData, url.searchParams, href);
      }
      else if (path !== accountPath(user)) return navigate(accountPath(user), true);
      else {
        const goalRequest = monthlyRideGoal ? Promise.resolve().then(() => api.monthlyGoal())
          .then(meters => ({ meters: readMonthlyGoalMeters(meters) })).catch(() => ({ unavailable: true })) : null;
        const [ui, bookings, goal] = await Promise.all([import('./account-dashboard.js'), api.bookings(), goalRequest]);
        dashboard = ui;
        const summary = ui.tripSummary(bookings);
        const groups = ui.groupAccountBookings(bookings);
        const month = url.searchParams.get('archive');
        const status = url.searchParams.get('archiveState');
        const saved = window.history.state ?? {};
        const archive = {
          month: month === 'all' || groups.months.has(month) ? month : '',
          status: ['returned', 'cancelled', 'expired'].includes(status) ? status : '',
          query: typeof saved.archiveSearch === 'string' ? saved.archiveSearch : '',
          opened: typeof saved.archiveOpen === 'boolean' ? saved.archiveOpen : undefined,
          returnId: returnBooking,
        };
        account = { bookings, ...groups, summary, milestones: ui.tripMilestones(summary),
          notice, chart: ui.prepareMileageChart(bookings, url.searchParams), archive, goal, goalNotice,
          chartTrip: saved.chartTrip, returnLatest: saved.returnLatest };
        content = ui.accountView(user, account);
      }
    } else if (path === '/') content = home(homeRouteHighlights(), { catalogUnavailable });
    else if (path === '/pricing') {
      const { pricing, mountPricing } = await import('./information.js');
      content = pricing(url.searchParams);
      mountPage = main => mountPricing(main, href);
    } else if (path === '/faq') {
      const { faq, mountFaq } = await import('./help.js');
      content = faq(url.searchParams, { catalogUnavailable });
      mountPage = mountFaq;
    } else content = missing(path, user);
    const catalogNotice = path === '/stations' ? 'Показаны станции из последней загрузки.'
      : path === '/faq' ? 'Не удалось загрузить часы работы и тарифы.' : 'Наличие и тарифы временно недоступны.';
    const status = [sessionUnavailable ? 'Не удалось проверить вход в аккаунт.' : '', catalogUnavailable ? catalogNotice : ''].filter(Boolean);
    if (status.length) content = publicStatus(status.join(' '), catalogUnavailable) + content;
  } catch (error) {
    account = undefined;
    mountPage = undefined;
    const importFailure = error instanceof TypeError && /dynamically imported module|module script|loading a module/i.test(error.message);
    const issue = importFailure ? { reload: true, message: 'Не удалось загрузить часть страницы. Проверьте связь и перезагрузите страницу.' } : error;
    content = pageError(issue, bookingId, user, !userResolved || user?.role === 'customer' ? savedOfflineUrl(bookingId, user) : '');
  } finally {
    clearTimeout(activityTimer);
    if (attempt === renderId && activity) activity.textContent = '';
  }
  if (attempt !== renderId) return;
  if (userResolved) reconcileOfflineRide(user, watchedBooking, account?.bookings);
  const entering = app.querySelector('main')?.dataset.page !== path;
  currentUser = user;
  disposePage();
  const staffSection = staffOrigin?.split('?')[0];
  const activeStaffTab = ['/staff/reports', '/staff/stations'].includes(path) ? '/staff/bikes'
    : ['/staff/scan', '/staff/plan'].some(view => path === view || staffSection === view) ? '/staff' : staffSection;
  const onCurrentRental = watchedBooking && ['booked', 'picked_up'].includes(bookingState(watchedBooking));
  const rideShortcut = user?.role === 'customer' && path !== '/account' && !onCurrentRental && !groupId;
  if (user?.role === 'customer' && watchedBooking) rememberOwnRental(user, watchedBooking);
  app.innerHTML = layout(path, content, user, activeStaffTab, rideShortcut);
  const main = app.querySelector('main');
  const disposeInstall = mountAppInstall(app);
  const disposeTheme = mountTheme(app);
  main.dataset.route = routeKey;
  if (entering) main.classList.add('page-enter');
  for (const link of app.querySelectorAll('a[href^="/"]:not([href^="//"])')) link.setAttribute('href', href(link.getAttribute('href')));
  const disposePageFeature = mountPage?.(main);
  const disposeStationNavigation = mountStationNavigation(main);
  const disposeBikeStudio = mountBikeStudioLauncher(main);
  mountOfflineRide(main, user, watchedBooking);
  const disposeRideShortcut = mountRideShortcut(app, user, href);
  const disposeBookingStatus = watchedBooking && mountBookingStatus(main, watchedBooking, booking => {
    if (attempt !== renderId) return;
    const notice = user.role === 'customer' && watchedBooking.bikeId !== booking.bikeId
      ? 'В вашей брони теперь велосипед ' + booking.bikeId.toUpperCase() + '. QR-билет сохранился.' : '';
    void render({ updatedBooking: { owner: user.id, booking }, notice });
  });
  const disposeDeadlines = account && dashboard.mountRentalDeadlines(main);
  const disposeScrollReveal = mountScrollReveal(main);
  const disposeHomeStock = mountHomeStock(main, href);
  const disposeFavoriteStock = account && dashboard.mountFavoriteStock(main, href);
  const disposeAchievementNotices = account && dashboard.mountAchievementNotices(main, user.id, account, () => void render());
  disposePage = cleanUp(disposeInstall, disposeTheme, disposePageFeature, disposeStationNavigation, disposeBikeStudio,
    disposeRideShortcut, disposeBookingStatus, disposeDeadlines, disposeScrollReveal, disposeHomeStock, disposeFavoriteStock, disposeAchievementNotices);
  if (returnBooking && !account) {
    const id = CSS.escape(returnBooking);
    const record = main.querySelector(`details[data-id="${id}"]`);
    const candidates = main.querySelectorAll(`[data-plan-booking="${id}"]`);
    const planned = [...candidates].find(link => link.dataset.eventKind === window.history.state?.returnPlanKind) ?? candidates[0];
    const reported = main.querySelector(`[data-report-booking="${id}"]`);
    if (record) {
      record.open = true;
      record.querySelector('summary').focus();
    } else if (planned || reported) (planned ?? reported).focus();
    else {
      const count = main.querySelector('[data-queue-count], [data-history-count], #shift-timeline-title, [data-return-time][aria-pressed="true"]');
      if (count) {
        if (count.tagName !== 'BUTTON') count.tabIndex = -1;
        count.focus();
      }
    }
  }
  if (account) {
    function setAccountParams(params, state = {}) {
      const current = routeUrl();
      for (const [key, value] of Object.entries(params)) {
        if (value) current.searchParams.set(key, value);
        else current.searchParams.delete(key);
      }
      const path = current.pathname + current.search;
      window.history.replaceState({ ...window.history.state, ...state }, '', href(path));
      main.dataset.route = path;
    }
    dashboard.mountAccountShortcuts(main);
    dashboard.mountMonthlyGoal(main);
    dashboard.mountAchievementSharing(main);
    dashboard.mountBookingArchive(main, account.months, href, account.archive, ({ month, status, query, opened }) =>
      setAccountParams({ archive: month, archiveState: status }, { archiveSearch: query, archiveOpen: opened, returnBooking: null }));
    const disposeChart = dashboard.mountMileageChart(main, account.chart, href, ({ period, metric, bucket }) => setAccountParams({
      period: period === 'month' ? period : null, metric: metric === 'distance' ? null : metric, bucket,
    }, { chartTrip: null }), account.chartTrip);
    disposePage = cleanUp(disposePage, disposeChart);
    if (account.chartTrip) window.history.replaceState({ ...window.history.state, chartTrip: null }, '');
    if (account.returnLatest) {
      main.querySelector('[data-latest-trip]')?.focus();
      window.history.replaceState({ ...window.history.state, returnLatest: false }, '');
    }
  }
  document.title = path === '/' ? brand + ' — велопрокат в Астане' : app.querySelector('h1').textContent + ' · ' + brand;
  const savedProfile = main.querySelector('.profile-fields .profile-saved');
  if (savedProfile) savedProfile.closest('form').addEventListener('input', () => savedProfile.remove(), { once: true });
  if (updatedBooking) {
    main.querySelector('h1[tabindex]')?.focus({ preventScroll: false });
  } else if (focus) {
    const sectionTarget = main.querySelector('[data-public-status], [data-help-target] > summary, [data-station-pause-focus], [data-email-confirm-notice], [data-recovery-notice]')
      ?? main.querySelector('.email-confirm-card h1');
    const feedback = main.querySelector('.account-favorites .favorites-feedback:not(:empty), [data-handover-notice], [data-bike-report-confirm], [data-report-notice], [data-reschedule-notice], [data-extension-notice], [data-fleet-notice], [data-station-admin-notice], [data-shift-notice], [data-monthly-goal-notice]');
    (savedProfile ?? feedback ?? sectionTarget ?? main.querySelector('[data-password-notice], [data-number-entry] input, [data-station-editor-title]') ?? main)
      .focus({ preventScroll: !feedback && !passwordNotice && !sectionTarget });
  }
  if (watchedBooking && url.searchParams.get('ticket') === '1') {
    url.searchParams.delete('ticket');
    const pathWithoutTicket = path + url.search;
    window.history.replaceState(window.history.state, '', href(pathWithoutTicket));
    main.dataset.route = pathWithoutTicket;
    const showPass = main.querySelector('[data-enlarge-pass], [data-show-return-pass]');
    if (showPass) {
      showPass.focus({ preventScroll: true });
      showPass.click();
    }
  }
  navigationViewport.complete(main);
}

function navigate(path, replace = false, notice = '', state = null) {
  navigationViewport.remember();
  window.history[replace ? 'replaceState' : 'pushState'](state, '', href(path));
  navigationViewport.start();
  window.scrollTo(0, 0);
  return render({ focus: true, notice });
}

app.addEventListener('click', (event) => {
  if (event.target.closest('[data-skip-main]')) {
    event.preventDefault();
    const main = app.querySelector('main');
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start', behavior: 'instant' });
    return;
  }
  if (event.target.closest('[data-print-trip]')) {
    window.print();
    return;
  }
  if (event.target.closest('[data-reload-page]')) {
    window.location.reload();
    return;
  }
  const retry = event.target.closest('[data-retry], [data-refresh-stations]');
  if (retry) {
    retry.disabled = true;
    retry.textContent = 'Обновляем…';
    return render({ focus: true, refreshCatalog: retry.hasAttribute('data-refresh-stations') });
  }
  const link = event.target.closest('a');
  if (!link || link.origin !== window.location.origin || link.target || link.hasAttribute('download') || link.hasAttribute('data-full-navigation') ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (hashRoutes && !link.getAttribute('href')?.startsWith('#/')) return;
  event.preventDefault();
  if ((link.hasAttribute('data-staff-back') && window.history.state?.staffOrigin) ||
      (link.hasAttribute('data-account-back') && window.history.state?.accountOrigin)) {
    window.history.back();
    return;
  }
  navigationViewport.remember(link);
  const target = hashRoutes ? link.hash.slice(1) : link.pathname + link.search + link.hash;
  const origin = routeUrl();
  const ticket = bookingPath.exec(target);
  if (ticket && currentUser?.role === 'admin' && ['/staff','/staff/history','/staff/plan','/staff/stats'].includes(origin.pathname)) {
    window.history.replaceState({ ...window.history.state, returnBooking: ticket[1], returnPlanKind: link.dataset.eventKind }, '');
    return navigate(target, false, '', { staffOrigin: origin.pathname + origin.search });
  }
  if (ticket && origin.pathname === '/account' && link.closest('.booking-archive')) {
    window.history.replaceState({ ...window.history.state, returnBooking: ticket[1], archiveOpen: true }, '');
    return navigate(target, false, '', { accountOrigin: origin.pathname + origin.search });
  }
  if (ticket && origin.pathname === '/account' && link.hasAttribute('data-chart-trip')) {
    const bucket = app.querySelector('[data-mileage-panel]:not([hidden]) [data-bucket-start][aria-pressed="true"]');
    if (bucket) origin.searchParams.set('bucket', bucket.dataset.bucketStart);
    const accountOrigin = origin.pathname + origin.search;
    window.history.replaceState({ ...window.history.state, chartTrip: ticket[1], returnBooking: null }, '', href(accountOrigin));
    return navigate(target, false, '', { accountOrigin, accountSource: 'chart' });
  }
  if (ticket && origin.pathname === '/account' && link.hasAttribute('data-latest-trip')) {
    window.history.replaceState({ ...window.history.state, returnLatest: true, returnBooking: null }, '');
    return navigate(target, false, '', { accountOrigin: origin.pathname + origin.search, accountSource: 'latest' });
  }
  navigate(target);
});

const actions = {
  async login(data) {
    const next = authNext();
    let user;
    try { user = await api.login(data); }
    catch (error) {
      if (error.code !== 'email_not_confirmed' || !api.resendSignup) throw error;
      const email = emailAddress(data.email);
      if (getEmailConfirmation()?.email !== email) saveEmailConfirmation(email);
      return confirmationPath(next);
    }
    clearEmailConfirmation();
    return finishAuth(user, next);
  },
  async register(data) {
    const next = authNext();
    const user = await api.register(data);
    if (user) return finishAuth(user, next);
    saveEmailConfirmation(emailAddress(data.email), { sent: true });
    return confirmationPath(next);
  },
  async resendSignup() {
    const pending = getEmailConfirmation();
    if (!pending || !api.resendSignup) throw Error('Запрос устарел. Вернитесь ко входу или укажите адрес при регистрации.');
    if (pending.lastSent && Date.now() - pending.lastSent < resendDelay) throw Error('Подождите перед повторной отправкой.');
    await api.resendSignup(pending.email);
    saveEmailConfirmation(pending.email, { sent: true, previous: pending });
    return { notice: 'Запрос на повторную отправку принят. Проверьте почту.', focus: true };
  },
  async requestPasswordRecovery({ email }) {
    if (!api.requestPasswordReset) throw Error('Восстановление пароля здесь недоступно.');
    await api.requestPasswordReset(email);
    return { notice: 'Если адрес зарегистрирован, вы получите письмо со ссылкой для восстановления.', focus: true };
  },
  async saveRecoveredPassword({ password, repeat }) {
    if (!currentUser || !api.validPasswordRecovery?.(currentUser.id)) throw Error('Ссылка для восстановления устарела. Запросите новую.');
    if (password !== repeat) throw Error('Пароли не совпадают.');
    await api.saveRecoveredPassword(password);
    return { target: accountPath(currentUser), notice: 'Пароль обновлён.' };
  },
  async cancelPasswordRecovery() {
    await actions.logout();
    return { target: '/auth/login' };
  },
  async logout() {
    await api.logout();
    clearEmailConfirmation();
    clearOfflineRide();
    clearRideOdometer();
    clearRideReminder();
    return '/';
  },
  async profile(data) { await api.updateProfile(data); return { notice: 'Контактные данные сохранены.', focus: true }; },
  async changePassword(data, form) {
    if (data.newPassword !== data.confirmPassword) throw Error('Новые пароли не совпадают.');
    await api.changePassword(passwordChangeFields(data));
    form.reset();
    form.closest('dialog').close();
    return { passwordNotice: 'Пароль обновлён.', focus: true };
  },
  async saveMonthlyGoal(data) {
    const meters = readMonthlyGoalMeters(data.intent === 'remove' ? null : Number(data.kilometers) * 1000);
    await api.setMonthlyGoal(meters);
    return { goalNotice: meters == null ? 'Цель удалена.' : 'Цель сохранена.', focus: true };
  },
  async removeFavorite(data, form) {
    const choices = form.querySelector('fieldset');
    choices.disabled = true;
    form.closest('.account-favorites').querySelector('.favorites-feedback').textContent = '';
    try {
      await api.setFavoriteStation(data.stationId, false);
    } finally {
      choices.disabled = false;
    }
    const name = stations.find(station => station.id === data.stationId)?.name;
    return { notice: (name ? 'Станция «' + name + '»' : 'Станция') + ' удалена из избранного.', focus: true };
  },
  async reserve(data, form) {
    const { readBookingForm } = await import('./booking.js');
    const selection = readBookingForm(form);
    if (!currentUser) {
      const { stationId, type, bikeId, hours, startsAt, quantity } = selection;
      const query = new URLSearchParams({ mode: 'schedule', station: stationId, type, hours, start: startsAt });
      if (bikeId) query.set('bike', bikeId);
      if (quantity > 1) query.set('quantity', quantity);
      if (routeUrl().searchParams.get('repeat') === '1') query.set('repeat', '1');
      return '/auth/login?' + new URLSearchParams({ next: '/booking/new?' + query });
    }
    const groupRetry = form.querySelector('[data-group-retry]');
    if (data.intent === 'checkgroup') {
      const group = await checkGroupReservation(selection);
      if (group) {
        clearDraft();
        return groupPath(group.id);
      }
      groupRetry.hidden = true;
      throw Error('Групповая бронь пока не сохранена. Проверьте наличие и подтвердите снова.');
    }
    try {
      const booking = await reserve(selection);
      clearDraft();
      return selection.quantity > 1 ? groupPath(booking.id) : '/booking/' + encodeURIComponent(booking.id);
    } catch (error) {
      groupRetry.hidden = !error.groupUnconfirmed;
      return confirmLocationAfterError(selection, error);
    }
  },
  async startRide(data) {
    const bike = bikeById(data.bikeId);
    const hours = Number(data.hours);
    if (!bike || !rentalDurations.includes(hours)) throw Error('Выберите велосипед и тариф.');
    if (bike.station.id !== data.stationId) return { notice: movedBikeNotice, focus: true };
    const selection = { stationId: bike.station.id, type: bike.type, bikeId: bike.id, hours, startsNow: true };
    if (currentUser) {
      try { return await ridePath(selection); }
      catch (error) { return confirmLocationAfterError(selection, error); }
    }
    const next = '/booking/new?' + new URLSearchParams({ bike: bike.id, intent: crypto.randomUUID() });
    sessionStorage.setItem(rideIntentKey, JSON.stringify({ next, selection }));
    return '/auth/login?' + new URLSearchParams({ next });
  },
  async finishRide(data, form) {
    const owner = currentUser?.id;
    const checking = data.intent === 'check';
    const distance = form.elements.distanceKm;
    const back = form.querySelector('[data-keep-riding]');
    const label = form.querySelector('[data-return-submit]');
    const confirm = form.querySelector('[data-return-confirm]');
    const check = form.querySelector('[data-check-return]');
    const message = form.querySelector('.form-message');
    if (!checking) {
      try { readTripDistance(data.distanceKm); }
      catch (error) {
        distance.setAttribute('aria-invalid', 'true');
        throw error;
      }
    }
    const controls = [distance, back, confirm, check];
    controls.forEach(control => { control.disabled = true; });
    if (!checking) label.textContent = 'Сохраняем возврат…';
    try {
      const { booking, error } = await bookingAfterAction(data.id, 'return', 'returned', { check: checking,
        distanceKm: data.distanceKm, onCheck: () => { message.textContent = 'Проверяем, сохранился ли возврат…'; } });
      if (booking?.status === 'returned') return { updatedBooking: { owner, booking } };
      check.hidden = Boolean(booking);
      if (!check.hidden) throw Error('Не удалось подтвердить возврат. Проверьте статус поездки.');
      if (error) throw error;
      throw Error('Возврат ещё не сохранён. Подтвердите его после парковки.');
    } finally {
      controls.forEach(control => { control.disabled = false; });
      label.textContent = 'Подтвердить возврат';
    }
  },
  async extendRide(data, form) {
    const options = form.querySelector('[data-extension-options]');
    const close = form.querySelector('[data-extension-close]');
    const button = form.querySelector('button[type=submit]');
    options.disabled = close.disabled = true;
    button.textContent = 'Сохраняем продление…';
    try {
      const { booking } = await api.bookingExtension(data.id, {
        previousEnd: Number(data.previousEnd), hours: Number(data.hours), total: Number(data.total),
      });
      if (!booking?.id) throw Error('Не удалось подтвердить продление.');
      return { notice: 'Тариф продлён до ' + formatDateTime(booking.endsAt) + ' по Астане.', focus: true };
    } finally {
      options.disabled = close.disabled = false;
      button.textContent = 'Подтвердить продление';
    }
  },
  async bookingAction(data) {
    await api.bookingAction(data.id, data.operation, data.distanceKm);
    if (currentUser?.role === 'admin') {
      const result = { pickup: 'Велосипед выдан', return: 'Возврат принят' };
      return { notice: result[data.operation] + ' · Бронь № ' + data.id.slice(0, 8).toUpperCase(),
        focus: bookingPath.test(routeUrl().pathname) };
    }
  },
  async swapBookedBike(data, form) {
    const owner = currentUser.id;
    const request = form.dataset.bikeSwapRequest ?? crypto.randomUUID();
    const { requestId, ...input } = readBikeSwap({ ...data, startsAt: Number(data.startsAt), endsAt: Number(data.endsAt), requestId: request });
    const key = JSON.stringify(input);
    if (form.dataset.bikeSwapInput !== key) {
      form.dataset.bikeSwapInput = key;
      form.dataset.bikeSwapRequest = form.dataset.bikeSwapRequest ? crypto.randomUUID() : requestId;
    }
    const booking = await api.swapBookedBike(data.id, { ...input, requestId: form.dataset.bikeSwapRequest });
    return { updatedBooking: { owner, booking }, notice: 'Велосипед заменён на ' + booking.bikeId.toUpperCase() + '.' };
  },
  async cancelBooking(data, form) {
    const owner = currentUser.id;
    const staff = currentUser.role === 'admin';
    const checking = data.intent === 'check' || Date.now() >= Number(form.dataset.deadline);
    const confirm = form.querySelector('[data-cancel-confirm]');
    const check = form.querySelector('[data-cancel-check]');
    const close = form.querySelector('[data-cancel-close]');
    const message = form.querySelector('.form-message');
    const controls = [confirm, check, close];
    controls.forEach(button => { button.disabled = true; });
    if (!checking) confirm.textContent = 'Отменяем бронь…';
    try {
      const { booking, error } = await bookingAfterAction(data.id, 'cancel', 'cancelled', { check: checking,
        onCheck: () => { message.textContent = 'Проверяем статус брони…'; } });
      if (booking?.status === 'cancelled') {
        const notice = staff ? 'Бронь отменена · № ' + data.id.slice(0, 8).toUpperCase() : 'QR-билет больше не действует.';
        return bookingPath.test(routeUrl().pathname) ? { updatedBooking: { owner, booking }, notice } : { notice, focus: true };
      }
      const stillAvailable = booking && bookingState(booking) === 'booked' &&
        Date.now() < (staff || booking.startsNow ? booking.endsAt : booking.startsAt);
      check.hidden = Boolean(booking);
      confirm.hidden = !stillAvailable;
      close.textContent = stillAvailable ? 'Сохранить бронь' : 'Закрыть';
      if (!booking) throw Error('Не удалось узнать результат. Проверьте статус перед повторной отменой.');
      if (!stillAvailable) throw Error('Статус или время брони изменились. Отменить её уже нельзя.');
      throw error ?? Error('Бронь ещё активна. Можно повторить отмену.');
    } finally {
      controls.forEach(button => { button.disabled = false; });
      confirm.textContent = 'Подтвердить отмену';
    }
  },
  async reschedule(data, form) {
    const controls = [form.elements.date, form.elements.startsAt, form.querySelector('[data-reschedule-close]')];
    const button = form.querySelector('button[type=submit]');
    controls.forEach(control => { control.disabled = true; });
    button.textContent = 'Сохраняем время…';
    try {
      await api.bookingReschedule(data.id, { previousStart: Number(data.previousStart), startsAt: Number(data.startsAt), save: true });
      return { notice: 'Время брони обновлено. QR-билет и событие для календаря можно скачать заново.', focus: true };
    } finally {
      controls.forEach(control => { control.disabled = false; });
      button.textContent = 'Сохранить время';
    }
  },
  async correctMileage({ id, expected, distanceKm, reason }, form) {
    const draft = JSON.stringify([distanceKm, reason]);
    if (form.dataset.mileageDraft !== draft) {
      form.dataset.mileageDraft = draft;
      form.dataset.mileageRequest = crypto.randomUUID();
    }
    await api.correctMileage(id, { expected, distanceKm, reason, requestId: form.dataset.mileageRequest });
    return { notice: 'Пробег обновлён и записан в историю исправлений.', focus: true };
  },
  async bikeRepair(data) {
    const action = data.operation;
    await api.setBikeRepair({ bikeId: data.bikeId, action, note: data.note, since: data.since ? Number(data.since) : null });
    return { notice: data.bikeId.toUpperCase() + (action === 'repair' ? ' отправлен в ремонт.' : ' возвращён в парк.'), focusBike: data.bikeId };
  },
  async moveBike({ bikeId, from, to, expected }, form) {
    if (form.dataset.moveTo !== to) {
      form.dataset.moveTo = to;
      form.dataset.moveRequest = crypto.randomUUID();
    }
    const moved = await api.moveBike({ bikeId, from, to, expected, requestId: form.dataset.moveRequest });
    const station = stations.find(item => item.id === moved.to);
    return { target: staffBikePath(bikeId, { station: moved.to }),
      notice: bikeId.toUpperCase() + ' теперь на станции «' + (station?.name ?? moved.to) + '».' };
  },
  async registerFleetBike({ bikeId, stationId, typeId }, form) {
    const input = { bikeId: bikeNumber(bikeId), stationId, typeId };
    const key = JSON.stringify(input);
    if (form.dataset.registerInput !== key) {
      form.dataset.registerInput = key;
      form.dataset.registerRequest = crypto.randomUUID();
    }
    const added = await api.registerFleetBike({ ...input, requestId: form.dataset.registerRequest });
    return { target: staffBikePath(added.bikeId),
      notice: 'Велосипед ' + added.bikeId.toUpperCase() + ' добавлен. QR-наклейка доступна в карточке.' };
  },
  async saveStation(data, form) {
    const request = form.dataset.stationRequest ?? crypto.randomUUID();
    const { requestId, ...input } = readStationChange({ ...data, expected: data.expected || null, requestId: request });
    const key = JSON.stringify(input);
    if (form.dataset.stationInput !== key) {
      form.dataset.stationInput = key;
      form.dataset.stationRequest = form.dataset.stationRequest ? crypto.randomUUID() : requestId;
    }
    const reload = form.querySelector('[data-station-reload]');
    if (reload) reload.hidden = true;
    try {
      const { stationId } = await api.saveStation({ ...input, requestId: form.dataset.stationRequest });
      return { target: '/staff/stations?' + new URLSearchParams({ station: stationId }),
        notice: 'Станция «' + input.name + '» сохранена.' };
    } catch (error) {
      if (reload) reload.hidden = false;
      throw error;
    }
  },
  async stationPause(data, form) {
    const request = form.dataset.pauseRequest ?? crypto.randomUUID();
    const { requestId, ...input } = readStationPause({ ...data, expected: data.expected || null, requestId: request });
    const key = JSON.stringify(input);
    if (form.dataset.pauseInput !== key) {
      form.dataset.pauseInput = key;
      form.dataset.pauseRequest = form.dataset.pauseRequest ? crypto.randomUUID() : requestId;
    }
    const reload = form.querySelector('[data-pause-reload]');
    reload.hidden = true;
    try {
      const { stationId, until } = await api.setStationPause({ ...input, requestId: form.dataset.pauseRequest });
      return { target: '/staff/stations?' + new URLSearchParams({ station: stationId, pause: '1' }),
        notice: until == null ? 'Прокат на станции возобновлён.' : 'Прокат на станции приостановлен до ' + formatDateTime(until) + '.' };
    } catch (error) {
      reload.hidden = false;
      throw error;
    }
  },
  async sendBikeReport(data) {
    await api.sendBikeReport(readBikeReport(data));
    return { focus: true };
  },
  async closeBikeReport({ id }) {
    await api.closeBikeReport(id);
    return { notice: 'Сообщение отмечено проверенным.', focus: true };
  },
  filterBikeReports({ bike, state }) {
    const id = bikeNumber(bike);
    if (id && !isBikeNumber(id)) throw Error('Введите номер с рамы. Используйте латинские буквы, цифры и дефис.');
    return '/staff/reports?' + reportHistoryQuery({ bikeId: id, state });
  },
  async updateReportAssignment(data, form) {
    form.dataset.assignmentRequest ??= crypto.randomUUID();
    const command = readReportAssignment({ ...data, expected: data.expected || null, requestId: form.dataset.assignmentRequest });
    await api.updateReportAssignment(command);
    const notices = { claim: 'Обращение взято в работу.', transfer: 'Обращение передано вам.', release: 'Обращение возвращено в очередь.' };
    return { notice: notices[command.action], focus: true };
  },
  async repairReportedBike(data) {
    await api.repairReportedBike(readReportedRepair(data));
    return { notice: 'Обращение связано с ремонтом велосипеда.', focus: true };
  },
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
  button.setAttribute('aria-busy', 'true');
  form.dataset.busy = 'true';
  if (message) message.textContent = '';
  let pending;
  const indicator = setTimeout(() => {
    if (!form.isConnected || message?.textContent) return;
    pending = document.createElement('p');
    pending.className = 'action-pending';
    pending.setAttribute('role', 'status');
    pending.textContent = 'Отправляем запрос…';
    if (message) message.before(pending);
    else form.append(pending);
  }, 400);
  const before = renderId;
  try {
    const result = await actions[form.dataset.action](data, form);
    if (before !== renderId) return;
    if (typeof result === 'string') await navigate(result);
    else if (result?.target) await navigate(result.target, true, result.notice);
    else await render(result);
  } catch (error) {
    if (message) {
      message.textContent = error.message;
      if (message.hasAttribute('tabindex')) message.focus();
    }
  } finally {
    clearTimeout(indicator);
    pending?.remove();
    delete form.dataset.busy;
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (form.matches('#booking-form, #bike-checkout, #booking-reschedule, #ride-extension, [data-action=swapBookedBike]') && form.isConnected) form.dispatchEvent(new Event('velostation:refresh'));
  }
});
window.addEventListener(hashRoutes ? 'hashchange' : 'popstate', () => {
  navigationViewport.start(true);
  return render({ returnBooking: window.history.state?.returnBooking });
});
window.addEventListener('velostation:password-recovery', () => {
  if (routeUrl().pathname === '/auth/set-password') void render({ focus: true });
  else void navigate('/auth/set-password', true);
});
if (isDemo) window.addEventListener('storage', (event) => {
  if (event.key !== storageKey || app.querySelector('form[data-busy], .mileage-edit[open]')) return;
  app.dispatchEvent(new Event('velostation:current-rentals'));
  const path = routeUrl().pathname;
  if (path === '/') app.querySelector('main')?.dispatchEvent(new Event('velostation:home-stock'));
  if (bookingPath.test(path) && app.querySelector('[data-booking-sync]')) {
    app.querySelector('main').dispatchEvent(new Event('velostation:status-refresh'));
  } else if (['/staff','/staff/plan'].includes(path) && app.querySelector('[data-shift-refresh]')) {
    app.querySelector('main').dispatchEvent(new Event('velostation:shift-refresh'));
  } else if (bookingGroupPath.test(path) && app.querySelector('[data-rental-group]')) {
    app.querySelector('main').dispatchEvent(new Event('velostation:group-refresh'));
  } else if (['/staff/history', '/staff/stats', '/staff/bikes', '/staff/reports', '/account', '/account/reports'].includes(path) || bookingPath.test(path) || bookingGroupPath.test(path)) void render();
  const stationFilters = app.querySelector('[data-station-filters]');
  if (stationFilters) {
    const detail = api.currentUser()?.favoriteStations;
    stationFilters.dispatchEvent(new CustomEvent('velostation:refresh', { detail }));
  } else app.querySelector('#booking-form, #bike-checkout')?.dispatchEvent(new Event('velostation:refresh'));
});
function prepareOfflineFallback() { void registerSiteWorker().catch(() => {}); }
if (document.readyState === 'complete') prepareOfflineFallback();
else window.addEventListener('load', prepareOfflineFallback, { once: true });
void render();
