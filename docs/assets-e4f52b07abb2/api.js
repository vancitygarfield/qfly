import { demoApi } from './demo.js';
import { configureCatalog } from './rentals.js';
import { supabaseApi } from './supabase-api.js';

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
const serverApi = {
  currentUser: async () => (await request('/api/session')).user,
  login: async (data) => (await request('/api/login', 'POST', data)).user,
  register: async (data) => (await request('/api/register', 'POST', data)).user,
  logout: () => request('/api/logout', 'POST'),
  updateProfile: (data) => request('/api/profile', 'PATCH', data),
  setFavoriteStation: async (stationId, saved) =>
    (await request('/api/favorites', 'PATCH', { stationId, saved })).favoriteStations,
  availability: (startsAt, hours, bikeId) => request(startsAt === undefined ? '/api/availability' :
    '/api/availability?' + new URLSearchParams({ start: startsAt, hours, ...(bikeId ? { bike: bikeId } : {}) })),
  bikeTariffs: (bikeId) => request('/api/availability?' + new URLSearchParams({ bike: bikeId, now: '1' })),
  bookings: async () => (await request('/api/bookings')).bookings,
  staffBookings: async () => (await request('/api/staff/bookings')).bookings,
  booking: async (id) => (await request(bookingUrl(id))).booking,
  createBooking: async (data) => (await request('/api/bookings', 'POST', data)).booking,
  bookingAction: async (id, action, distanceKm) =>
    (await request(bookingUrl(id) + '/' + action, 'POST', action === 'return' ? { distanceKm } : undefined)).booking,
};
const configuration = JSON.parse(document.querySelector('#velostation-supabase')?.textContent ?? 'null');
export const isDemo = !configuration && document.querySelector('meta[name="velostation-mode"]').content === 'demo';
export const api = configuration ? supabaseApi(configuration) : isDemo ? demoApi : serverApi;
let catalogLoad;

export function loadCatalog() {
  catalogLoad ??= (configuration ? api.catalog() : import('./demo-catalog.js').then(({ demoCatalog }) => demoCatalog))
    .then(configureCatalog)
    .catch((error) => {
      catalogLoad = undefined;
      throw error;
    });
  return catalogLoad;
}

export async function reserve(data) {
  const key = 'velostation-request';
  const payload = JSON.stringify(data);
  const previous = JSON.parse(sessionStorage.getItem(key));
  const requestKey = previous?.payload === payload ? previous.requestKey : crypto.randomUUID();
  sessionStorage.setItem(key, JSON.stringify({ payload, requestKey }));
  const booking = await api.createBooking({ ...data, requestKey });
  sessionStorage.removeItem(key);
  return booking;
}
