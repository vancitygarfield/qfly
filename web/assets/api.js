import { demoApi } from './demo.js';
import { configureCatalog } from './rentals.js';
import { supabaseApi } from './supabase-api.js';
import { reportHistoryQuery } from './bike-report-data.js';

async function request(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(8_000),
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw Error('Сервис недоступен. Повторите попытку.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw Error(data?.error || 'Не удалось выполнить запрос.');
  if (!data) throw Error('Сервис вернул неполный ответ.');
  return data;
}
const bookingUrl = (id) => '/api/bookings/' + encodeURIComponent(id);
const groupsUrl = '/api/booking-groups';
const serverApi = {
  catalog: () => request('/api/catalog'),
  currentUser: async () => (await request('/api/session')).user,
  login: async (data) => (await request('/api/login', 'POST', data)).user,
  register: async (data) => (await request('/api/register', 'POST', data)).user,
  logout: () => request('/api/logout', 'POST'),
  updateProfile: (data) => request('/api/profile', 'PATCH', data),
  changePassword: (data) => request('/api/profile/password', 'PATCH', data),
  setFavoriteStation: async (stationId, saved) =>
    (await request('/api/favorites', 'PATCH', { stationId, saved })).favoriteStations,
  monthlyGoal: async () => (await request('/api/monthly-goal')).meters,
  setMonthlyGoal: async meters => (await request('/api/monthly-goal', 'PATCH', { meters })).meters,
  availability: (startsAt, hours, bikeId) => request(startsAt === undefined ? '/api/availability' :
    '/api/availability?' + new URLSearchParams({ start: startsAt, hours, ...(bikeId ? { bike: bikeId } : {}) })),
  bikeTariffs: (bikeId) => request('/api/availability?' + new URLSearchParams({ bike: bikeId, now: '1' })),
  stationStockNow: hours => request('/api/availability?' + new URLSearchParams({ now: '1', hours })),
  rentalTimeOptions: ({ day, stationId, type, hours, bikeId, scope, quantity }) => request('/api/availability/options?' +
    new URLSearchParams({ day, station: stationId, type, hours, scope, ...(bikeId ? { bike: bikeId } : {}), ...(quantity > 1 ? { quantity } : {}) })),
  bikeReport: bike => request('/api/bike-reports?' + new URLSearchParams({ bike })),
  sendBikeReport: data => request('/api/bike-reports', 'POST', data),
  staffBikeReports: bike => request('/api/staff/bike-reports' + (bike ? '?' + new URLSearchParams({ bike }) : '')),
  bikeReportHistory: (filters, staff) => request('/api/' + (staff ? 'staff/' : '') + 'bike-reports/history?' + reportHistoryQuery(filters)),
  closeBikeReport: id => request('/api/staff/bike-reports', 'PATCH', { id }),
  updateReportAssignment: data => request('/api/staff/bike-reports', 'PATCH', { ...data, operation: 'assignment' }),
  repairReportedBike: async ({ id, note }) => (await request('/api/staff/bike-reports', 'PATCH', { id, note, operation: 'repair' })).report,
  bookings: async () => (await request('/api/bookings')).bookings,
  currentRentals: async () => (await request('/api/bookings?status=current')).bookings,
  async staffBookings({ bikeId, activeOnly = false, reportSince } = {}) {
    const query = new URLSearchParams();
    if (bikeId) query.set('bike', bikeId);
    if (activeOnly) query.set('active', '1');
    if (reportSince != null) query.set('reportSince', reportSince);
    const { bookings } = await request('/api/staff/bookings' + (query.size ? '?' + query : ''));
    // Older local servers ignore the bike parameter.
    return bikeId ? bookings.filter(booking => booking.bikeId === bikeId) : bookings;
  },
  staffFleet: () => request('/api/staff/bikes'),
  staffStations: () => request('/api/staff/stations'),
  saveStation: data => request('/api/staff/stations', 'POST', data),
  setStationPause: data => request('/api/staff/station-pause', 'POST', data),
  registerFleetBike: async data => (await request('/api/staff/bikes', 'POST', data)).bike,
  staffRiderContact: id => request('/api/staff/bookings/' + encodeURIComponent(id) + '/contact'),
  findStaffBookingsByEmail: async email => (await request('/api/staff/bookings/email-lookup', 'POST', { email })).bookings,
  bookingBikeSwaps: id => request('/api/staff/bookings/' + encodeURIComponent(id) + '/bike-swap'),
  swapBookedBike: async (id, data) => (await request('/api/staff/bookings/' + encodeURIComponent(id) + '/bike-swap', 'POST', data)).booking,
  bikeRepairHistory: async bike => (await request('/api/staff/bike-repairs?' + new URLSearchParams({ bike }))).repairs,
  bikeTransferHistory: async bike => (await request('/api/staff/bike-transfers?' + new URLSearchParams({ bike }))).transfers,
  moveBike: async data => (await request('/api/staff/bike-transfers', 'PATCH', data)).transfer,
  setBikeRepair: (data) => request('/api/staff/bikes', 'PATCH', data),
  booking: async (id) => (await request(bookingUrl(id))).booking,
  bookingGroup: async id => (await request(groupsUrl + '/' + encodeURIComponent(id))).group,
  bookingGroupByRequest: async key => (await request(groupsUrl + '?' + new URLSearchParams({ request: key }))).group,
  rideSimulation: (id, command) => request(bookingUrl(id) + '/tracking', command ? 'POST' : 'GET', command),
  mileageHistory: id => request('/api/staff/bookings/' + encodeURIComponent(id) + '/mileage'),
  correctMileage: (id, correction) => request('/api/staff/bookings/' + encodeURIComponent(id) + '/mileage', 'PATCH', correction),
  bookingReschedule: (id, selection) => request(bookingUrl(id) + '/reschedule', 'POST', selection),
  bookingExtension: (id, selection) => request(bookingUrl(id) + '/extend', 'POST', selection),
  createBooking: async (data) => (await request('/api/bookings', 'POST', data)).booking,
  createBookingGroup: async data => (await request(groupsUrl, 'POST', data)).group,
  bookingAction: async (id, action, distanceKm) =>
    (await request(bookingUrl(id) + '/' + action, 'POST', action === 'return' ? { distanceKm } : undefined)).booking,
};
const configuration = JSON.parse(document.querySelector('#velostation-supabase')?.textContent ?? 'null');
export const isDemo = !configuration && document.querySelector('meta[name="velostation-mode"]').content === 'demo';
export const api = configuration ? supabaseApi(configuration) : isDemo ? demoApi : serverApi;
export const remoteOffline = () => !isDemo && navigator.onLine === false;

export async function bookingAfterAction(id, action, targetStatus, { check, distanceKm, onCheck }) {
  let error;
  if (!check) {
    try {
      const booking = await api.bookingAction(id, action, distanceKm);
      if (booking?.id === id && booking.status === targetStatus) return { booking };
    } catch (issue) { error = issue; }
  }
  onCheck();
  try {
    const booking = await api.booking(id);
    return { booking: booking?.id === id ? booking : null, error };
  } catch { return { booking: null, error }; }
}
let catalogLoad;
let catalogReady = false;

export async function loadCatalog(refresh = false) {
  if (catalogLoad) return catalogLoad;
  if (catalogReady && !refresh) return;
  catalogReady = false;
  catalogLoad = Promise.resolve().then(() => api.catalog())
    .then(catalog => {
      configureCatalog(catalog);
      catalogReady = true;
    })
    .finally(() => { catalogLoad = undefined; });
  return catalogLoad;
}

const reservationKey = 'velostation-request';

export async function checkGroupReservation(data) {
  const previous = JSON.parse(sessionStorage.getItem(reservationKey));
  if (!(data.quantity > 1) || previous?.payload !== JSON.stringify(data)) return null;
  const group = await api.bookingGroupByRequest(previous.requestKey);
  if (group) sessionStorage.removeItem(reservationKey);
  return group;
}

export async function reserve(data) {
  const payload = JSON.stringify(data);
  const previous = JSON.parse(sessionStorage.getItem(reservationKey));
  const requestKey = previous?.payload === payload ? previous.requestKey : crypto.randomUUID();
  sessionStorage.setItem(reservationKey, JSON.stringify({ payload, requestKey }));
  try {
    const booking = await (data.quantity > 1 ? api.createBookingGroup({ ...data, requestKey }) : api.createBooking({ ...data, requestKey }));
    sessionStorage.removeItem(reservationKey);
    return booking;
  } catch (error) {
    if (!(data.quantity > 1)) throw error;
    let group;
    try { group = await checkGroupReservation(data); }
    catch { throw Object.assign(Error('Не удалось подтвердить, сохранилась ли групповая бронь.'), { groupUnconfirmed: true }); }
    if (group) return group;
    throw error;
  }
}
