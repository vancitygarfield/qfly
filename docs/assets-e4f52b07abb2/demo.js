import { demoStaff, emailAddress, profileFields, validatePassword } from './credentials.js';
import { allocateBooking, bikeTariffs, bookingChanges, publicBooking, sameBooking, stationAvailability, stationById, validateRequestKey } from './rentals.js';

export const storageKey = 'velostation-demo-v1';
const sessionKey = 'velostation-session';
const operator = { id: 'operator', role: 'admin', name: 'Оператор Велостанции', email: demoStaff.email, phone: '' };
const load = () => JSON.parse(localStorage.getItem(storageKey)) ?? { users: [], bookings: [] };
const publicUser = ({ digest, favoriteStations = [], ...user }) => ({ ...user, favoriteStations });
function current(state) {
  const id = sessionStorage.getItem(sessionKey);
  return id === operator.id ? { ...operator, ...state.operatorProfile } : state.users.find((user) => user.id === id);
}
function requireUser(state) {
  const user = current(state);
  if (!user) throw Error('Войдите в кабинет.');
  return user;
}
function change(work) {
  const write = () => {
    const state = load();
    const result = work(state);
    localStorage.setItem(storageKey, JSON.stringify(state));
    return result;
  };
  return navigator.locks ? navigator.locks.request(storageKey, write) : write();
}
function owned(state, user, id) {
  const result = state.bookings.find((booking) => booking.id === id && (booking.userId === user.id || user.role === 'admin'));
  if (!result) throw Error('Бронь не найдена.');
  return result;
}
async function digest(password, salt) {
  const value = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + password));
  return Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
export const demoApi = {
  currentUser() {
    const user = current(load());
    return user ? publicUser(user) : null;
  },
  async register(data) {
    const id = crypto.randomUUID();
    const email = emailAddress(data.email);
    const profile = profileFields(data);
    const hash = await digest(validatePassword(data.password), id);
    const user = await change((state) => {
      if (email === operator.email || state.users.some((entry) => entry.email === email)) {
        throw Error('Этот email уже зарегистрирован. Войдите в кабинет.');
      }
      const account = { id, email, ...profile, role: 'customer', digest: hash };
      state.users.push(account);
      return publicUser(account);
    });
    sessionStorage.setItem(sessionKey, id);
    return user;
  },
  async login(data) {
    const email = emailAddress(data.email);
    const state = load();
    const password = validatePassword(data.password);
    const user = email === operator.email ? { ...operator, ...state.operatorProfile } : state.users.find((entry) => entry.email === email);
    const valid = user && (user.id === operator.id ? password === demoStaff.password : await digest(password, user.id) === user.digest);
    if (!valid) throw Error('Неверный email или пароль.');
    sessionStorage.setItem(sessionKey, user.id);
    return publicUser(user);
  },
  logout() { sessionStorage.removeItem(sessionKey); },
  updateProfile(data) {
    return change((state) => {
      const user = requireUser(state);
      const profile = profileFields(data);
      if (user.id === operator.id) state.operatorProfile = profile;
      Object.assign(user, profile);
    });
  },
  setFavoriteStation(stationId, saved) {
    return change((state) => {
      const user = requireUser(state);
      if (user.role !== 'customer') throw Error('Избранное доступно в кабинете клиента.');
      if (!stationById(stationId) || typeof saved !== 'boolean') throw Error('Проверьте выбранную станцию.');
      const favorites = new Set(user.favoriteStations);
      if (saved) favorites.add(stationId);
      else favorites.delete(stationId);
      user.favoriteStations = [...favorites];
      return user.favoriteStations;
    });
  },
  availability(startsAt, hours, bikeId) { return stationAvailability(load().bookings, startsAt, hours, Date.now(), bikeId); },
  bikeTariffs(bikeId) { return bikeTariffs(load().bookings, bikeId); },
  bookings() {
    const state = load();
    const user = requireUser(state);
    return state.bookings.filter((item) => item.userId === user.id).map(publicBooking);
  },
  staffBookings() {
    const state = load();
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    return state.bookings.map(publicBooking);
  },
  booking(id) {
    const state = load();
    return publicBooking(owned(state, requireUser(state), id));
  },
  createBooking(data) {
    validateRequestKey(data.requestKey);
    return change((state) => {
      const user = requireUser(state);
      const previous = state.bookings.find((item) => item.userId === user.id && item.requestKey === data.requestKey);
      if (previous) {
        if (!sameBooking(previous, data)) throw Error('Этот запрос уже использован для другой брони.');
        return publicBooking(previous);
      }
      const booking = { ...allocateBooking(state.bookings, data), id: crypto.randomUUID(),
        userId: user.id, requestKey: data.requestKey };
      state.bookings.push(booking);
      return publicBooking(booking);
    });
  },
  bookingAction(id, action, distanceKm) {
    return change((state) => {
      const user = requireUser(state);
      const booking = owned(state, user, id);
      Object.assign(booking, bookingChanges(booking, action, state.bookings, { staff: user.role === 'admin', distanceKm }));
      return publicBooking(booking);
    });
  },
};
