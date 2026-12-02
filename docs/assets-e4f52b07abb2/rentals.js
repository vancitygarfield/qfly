export const brand = 'Велостанция';
export let openingHours = '';
export let bookingDays = 0;
export let rentalDurations = [];
export let types = {};
export let stations = [];
export let routeCatalog = [];
export let catalogDemo = false;
export let sampleBikeId;
let allStations = [];
let bikesById = new Map();
let opensHour, closesHour;
let dateFormat, dateTimeFormat, timeFormat, keyFormat;
const moneyFormat = new Intl.NumberFormat('ru-KZ');
const kilometersFormat = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 3 });
const halfHour = 30 * 60_000;
const horizon = () => bookingDays * 86_400_000;

export function configureCatalog(catalog) {
  const { settings } = catalog;
  const zone = { timeZone: settings.timeZone };
  dateFormat = new Intl.DateTimeFormat('ru-KZ', { ...zone, day: 'numeric', month: 'long' });
  dateTimeFormat = new Intl.DateTimeFormat('ru-KZ', { ...zone, dateStyle: 'long', timeStyle: 'short' });
  timeFormat = new Intl.DateTimeFormat('en-GB', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  keyFormat = new Intl.DateTimeFormat('sv-SE', { ...zone, dateStyle: 'short' });
  opensHour = settings.opensHour;
  closesHour = settings.closesHour;
  bookingDays = settings.bookingDays;
  openingHours = [opensHour, closesHour].map((hour) => String(hour).padStart(2, '0') + ':00').join('–');
  rentalDurations = [...new Set(settings.durations)].sort((a, b) => a - b);
  types = Object.fromEntries(catalog.types.map(({ id, ...type }) => [id, type]));
  allStations = catalog.stations;
  stations = allStations.filter((station) => station.active);
  bikesById = new Map(catalog.bikes.map((bike) => [bike.id, bike]));
  routeCatalog = catalog.routes;
  catalogDemo = settings.demo;
  sampleBikeId = catalogDemo ? catalog.bikes[0]?.id : undefined;
}

export const stationById = (id) => allStations.find((station) => station.id === id);
export function bikeById(id) {
  const bike = bikesById.get(id);
  if (!bike) return null;
  const station = stationById(bike.station_id);
  return station?.active && Object.hasOwn(types, bike.type_id) ? { id, station, type: bike.type_id } : null;
}
export const money = (value) => moneyFormat.format(value) + ' ₸';
export const hasTripDistance = (meters) => Number.isSafeInteger(meters) && meters >= 0;
export const formatTripDistance = (meters) => kilometersFormat.format(meters / 1000) + ' км';
export const formatDate = (time) => dateFormat.format(time);
export const formatDateTime = (time) => dateTimeFormat.format(time);
export const formatTime = (time) => timeFormat.format(time);
export const dateKey = (time) => keyFormat.format(time);
export const formatSlot = (start, end) => formatDate(start) + ' · ' + formatTime(start) + '–' + formatTime(end);
function fitsHours(startsAt, hours) {
  const [h, m] = formatTime(startsAt).split(':').map(Number);
  const endsInDay = (h * 60 + m + hours * 60) * 60_000 + startsAt % 60_000;
  return h >= opensHour && endsInDay <= closesHour * 60 * 60_000;
}
export function startSlots(hours, now = Date.now()) {
  const slots = [];
  for (let t = (Math.floor(now / halfHour) + 1) * halfHour; t <= now + horizon(); t += halfHour) {
    if (fitsHours(t, hours)) slots.push(t);
  }
  return slots;
}
function rentalWindow(startsAt, hours, now, startsNow = false) {
  if (!rentalDurations.includes(hours)) throw Error('Выберите доступный тариф.');
  if (startsNow) return { startsAt: now, hours, endsAt: now + hours * 2 * halfHour };
  if (!Number.isSafeInteger(startsAt) || startsAt <= now || startsAt > now + horizon() ||
      startsAt % halfHour !== 0 || !fitsHours(startsAt, hours)) {
    throw Error('Выберите время в пределах работы станции.');
  }
  return { startsAt, hours, endsAt: startsAt + hours * 2 * halfHour };
}
function freeBikes(station, type, window, bookings, now) {
  const busy = new Set();
  for (const booking of bookings) {
    if (booking.stationId !== station.id || booking.type !== type || !['booked', 'picked_up'].includes(booking.status)) continue;
    const overlaps = booking.startsAt < window.endsAt && window.startsAt < booking.endsAt;
    if (overlaps || (booking.status === 'picked_up' && booking.endsAt <= now)) busy.add(booking.bikeId);
  }
  return Array.from(bikesById.values())
    .filter((bike) => bike.station_id === station.id && bike.type_id === type && !busy.has(bike.id))
    .map(({ id }) => id);
}
export function stationAvailability(bookings, startsAt, hours = 1, now = Date.now(), bikeId) {
  const window = rentalWindow(startsAt ?? startSlots(hours, now)[0], hours, now);
  const counts = Object.fromEntries(stations.map((station) => [station.id, Object.fromEntries(
    Object.keys(types).map((type) => [type, freeBikes(station, type, window, bookings, now).length]),
  )]));
  if (bikeId === undefined) return { ...window, counts };
  const bike = bikeById(bikeId);
  if (!bike) throw Error('Велосипед с таким кодом не найден.');
  const bikeAvailable = freeBikes(bike.station, bike.type, window, bookings, now).includes(bike.id);
  return { ...window, counts, bikeAvailable };
}
export function bikeTariffs(bookings, bikeId, now = Date.now()) {
  const bike = bikeById(bikeId);
  if (!bike) throw Error('Велосипед с таким кодом не найден.');
  const slots = rentalDurations.map((hours) => {
    const endsAt = now + hours * 2 * halfHour;
    const available = freeBikes(bike.station, bike.type, { startsAt: now, endsAt }, bookings, now).includes(bike.id);
    return { hours, endsAt, available };
  });
  return { startsAt: now, slots };
}
export function allocateBooking(bookings, data, now = Date.now()) {
  const station = stationById(data.stationId);
  if (!station?.active || !Object.hasOwn(types, data.type)) throw Error('Выберите станцию и тип велосипеда.');
  const startsNow = data.startsNow === true;
  const selected = bikeById(data.bikeId);
  if ((startsNow || data.bikeId != null) && (!selected || selected.station !== station || selected.type !== data.type)) {
    throw Error('Этот велосипед не найден на выбранной станции.');
  }
  const window = rentalWindow(data.startsAt, data.hours, now, startsNow);
  const free = freeBikes(station, data.type, window, bookings, now);
  if (selected && !free.includes(selected.id)) throw Error('Этот велосипед занят. Выберите другой тариф, время или велосипед.');
  const bikeId = selected?.id ?? free[0];
  if (!bikeId) throw Error('На это время свободных велосипедов нет. Выберите другой слот или станцию.');
  return { ...window, stationId: station.id, type: data.type, bikeId, startsNow,
    status: startsNow ? 'picked_up' : 'booked', pickedUpAt: startsNow ? now : null, total: window.hours * types[data.type].price };
}
export const sameBooking = (booking, data) =>
  ['stationId', 'type', 'hours'].every((key) => booking[key] === data[key]) &&
  Boolean(booking.startsNow) === (data.startsNow === true) &&
  (data.startsNow === true || booking.startsAt === data.startsAt) &&
  (data.bikeId == null || booking.bikeId === data.bikeId);
export function validateRequestKey(key) {
  if (typeof key !== 'string' || !/^[0-9a-f-]{36}$/.test(key)) throw Error('Не удалось распознать запрос. Попробуйте снова.');
}
export const bookingState = (booking, now = Date.now()) =>
  booking.status === 'booked' && booking.endsAt <= now ? 'expired' : booking.status;
export const activeQrRide = (booking) => booking.startsNow && booking.status === 'picked_up';
export const bookingLabels = {
  booked: 'Забронирован', picked_up: 'В прокате', returned: 'Возвращён',
  cancelled: 'Отменён', expired: 'Время прошло',
};
function readTripDistance(kilometers) {
  if (kilometers == null) return null;
  if (typeof kilometers === 'string' || typeof kilometers === 'number') {
    const value = String(kilometers).trim();
    if (!value) return null;
    if (/^\d+(?:[,.]\d{1,3})?$/.test(value)) {
      const meters = Math.round(Number(value.replace(',', '.')) * 1000);
      if (Number.isSafeInteger(meters)) return meters;
    }
  }
  throw Error('Введите пробег в километрах, например 12,5, или оставьте поле пустым.');
}
export function bookingChanges(booking, action, bookings, { staff = false, now = Date.now(), distanceKm } = {}) {
  if (action === 'cancel' && bookingState(booking, now) === 'booked' && (staff || booking.startsNow || now < booking.startsAt)) {
    return { status: 'cancelled' };
  }
  if (staff && action === 'pickup' && booking.status === 'booked' &&
      booking.startsAt - 15 * 60_000 <= now && now < booking.endsAt) {
    if (bookings.some((other) => other.id !== booking.id && other.bikeId === booking.bikeId &&
        (other.status === 'picked_up' || (other.status === 'booked' && other.startsAt <= now && other.endsAt > now)))) {
      throw Error('Этот велосипед занят в предыдущей брони.');
    }
    return { status: 'picked_up', pickedUpAt: now };
  }
  if (action === 'return' && booking.startsNow && booking.status === 'returned') return {};
  if (action === 'return' && booking.status === 'picked_up' && (staff || booking.startsNow)) {
    return { status: 'returned', returnedAt: now, distanceMeters: readTripDistance(distanceKm) };
  }
  throw Error('Действие недоступно для этой брони.');
}
export function publicBooking({ userId, requestKey, pickedUpAt = null, returnedAt = null, distanceMeters = null, startsNow, ...booking }) {
  return { ...booking, pickedUpAt, returnedAt, distanceMeters, startsNow: Boolean(startsNow) };
}
