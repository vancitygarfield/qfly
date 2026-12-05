import { stationPause, stationPauses } from './station-pause-data.js';
import { rankedRentalOptions, readRentalOptions, rentalOptionStations, slotsPerStation } from './rental-options-data.js';
import { quantityOf } from './booking-group-data.js';

export const brand = 'Велостанция';
export let openingHours = '';
export let bookingDays = 0;
export let rentalDurations = [];
export let types = {};
export let stations = [];
export let routeCatalog = [];
export let catalogDemo = false;
export let bookingGroupLimit = 1;
export let monthlyRideGoal = false;
export let bookingBikeSwap = false;
export let staffEmailLookup = false;
export let sampleBikeId;
let allStations = [];
let bikesById = new Map();
let opensHour, closesHour;
let dateFormat, dateTimeFormat, timeFormat, timeSecondsFormat, keyFormat, monthFormat, fullDateFormat;
const moneyFormat = new Intl.NumberFormat('ru-KZ');
const kilometersFormat = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 3 });
const halfHour = 30 * 60_000;
const horizon = () => bookingDays * 86_400_000;

export function configureCatalog(catalog) {
  const { settings } = catalog;
  const zone = { timeZone: settings.timeZone };
  dateFormat = new Intl.DateTimeFormat('ru-KZ', { ...zone, day: 'numeric', month: 'long' });
  fullDateFormat = new Intl.DateTimeFormat('ru-KZ', { ...zone, dateStyle: 'long' });
  dateTimeFormat = new Intl.DateTimeFormat('ru-KZ', { ...zone, dateStyle: 'long', timeStyle: 'short' });
  timeFormat = new Intl.DateTimeFormat('en-GB', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  timeSecondsFormat = new Intl.DateTimeFormat('en-GB', { ...zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  keyFormat = new Intl.DateTimeFormat('sv-SE', { ...zone, dateStyle: 'short' });
  monthFormat = new Intl.DateTimeFormat('ru-KZ', { ...zone, month: 'long', year: 'numeric' });
  opensHour = settings.opensHour;
  closesHour = settings.closesHour;
  bookingDays = settings.bookingDays;
  bookingGroupLimit = quantityOf(settings.bookingGroupLimit);
  monthlyRideGoal = settings.monthlyRideGoal === true;
  bookingBikeSwap = settings.bookingBikeSwap === true;
  staffEmailLookup = settings.staffEmailLookup === true;
  openingHours = [opensHour, closesHour].map((hour) => String(hour).padStart(2, '0') + ':00').join('–');
  rentalDurations = [...new Set(settings.durations)].sort((a, b) => a - b);
  types = Object.fromEntries(catalog.types.map(({ id, ...type }) => [id, type]));
  allStations = catalog.stations;
  stations = allStations.filter((station) => station.active);
  bikesById = new Map(catalog.bikes.map((bike) => [bike.id, bike]));
  routeCatalog = Array.isArray(catalog.routes) ? catalog.routes : [];
  catalogDemo = settings.demo;
  sampleBikeId = catalogDemo ? catalog.bikes[0]?.id : undefined;
}

export const stationById = (id) => allStations.find((station) => station.id === id);
export const bikePath = id => '/booking/new?' + new URLSearchParams({ bike: id });
export const stationBikes = (stationId, type) => Array.from(bikesById.values())
  .filter(bike => bike.station_id === stationId && (!type || bike.type_id === type));
export function otherStationBikes(bike) {
  return stationBikes(bike.station.id).filter(row => row.id !== bike.id)
    .sort((a,b) => Number(b.type_id === bike.type) - Number(a.type_id === bike.type));
}
export function bikeById(id) {
  const bike = bikesById.get(id);
  if (!bike) return null;
  const station = stationById(bike.station_id);
  return station?.active && Object.hasOwn(types, bike.type_id) ? { id, station, type: bike.type_id } : null;
}
export const money = (value) => moneyFormat.format(value) + ' ₸';
export const hasTripDistance = (meters) => Number.isSafeInteger(meters) && meters >= 0;
export const formatTripDistance = (meters) => kilometersFormat.format(meters / 1000) + ' км';
export function formatTripHours(elapsed) {
  const minutes = Math.floor(elapsed / 60_000);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours) return hours.toLocaleString('ru-KZ') + ' ч' + (remainder ? ' ' + remainder + ' мин' : '');
  return remainder ? remainder + ' мин' : elapsed ? '< 1 мин' : '0 ч';
}
export const formatDate = (time) => dateFormat.format(time);
export const formatDateTime = (time) => dateTimeFormat.format(time);
export const formatFullDate = (time) => fullDateFormat.format(time);
export const formatDateRange = (start, end) => fullDateFormat.formatRange(start, end);
export const formatTime = (time) => timeFormat.format(time);
export const formatTimeWithSeconds = time => timeSecondsFormat.format(time);
export const dateKey = (time) => keyFormat.format(time);
export const formatMonth = (time) => monthFormat.format(time);
export function formatSlot(start, end, { includeYear = false } = {}) {
  const day = includeYear ? formatFullDate : formatDate;
  if (dateKey(start) !== dateKey(end)) {
    const dateAndTime = time => includeYear ? formatDateTime(time) : day(time) + ', ' + formatTime(time);
    return dateAndTime(start) + ' — ' + dateAndTime(end);
  }
  return day(start) + ' · ' + formatTime(start) + '–' + formatTime(end);
}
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
function freeBikes(station, type, window, bookings, now, repairs) {
  const busy = new Set();
  for (const booking of bookings) {
    if (booking.stationId !== station.id || booking.type !== type || !['booked', 'picked_up'].includes(booking.status)) continue;
    const overlaps = booking.startsAt < window.endsAt && window.startsAt < booking.endsAt;
    if (overlaps || (booking.status === 'picked_up' && booking.endsAt <= now)) busy.add(booking.bikeId);
  }
  return Array.from(bikesById.values())
    .filter((bike) => bike.station_id === station.id && bike.type_id === type && !busy.has(bike.id) && !repairs?.has(bike.id))
    .map(({ id }) => id);
}
function stationCounts(window, bookings, now, repairs) {
  return Object.fromEntries(stations.map(station => {
    const paused = stationPause(station, null, window.startsAt);
    return [station.id, Object.fromEntries(Object.keys(types).map(type => [type,
      paused ? 0 : freeBikes(station, type, window, bookings, now, repairs).length]))];
  }));
}
export function stationStockNow(bookings, hours, now = Date.now(), repairs) {
  const window = rentalWindow(now, hours, now, true);
  return { ...window, counts: stationCounts(window, bookings, now, repairs), pauses: stationPauses(stations, now) };
}
export function stationAvailability(bookings, startsAt, hours = 1, now = Date.now(), bikeId, repairs) {
  const window = rentalWindow(startsAt ?? startSlots(hours, now)[0], hours, now);
  const counts = stationCounts(window, bookings, now, repairs);
  const pauses = stationPauses(stations, now);
  if (bikeId === undefined) return { ...window, counts, pauses };
  const bike = bikeById(bikeId);
  if (!bike) throw Error('Велосипед с таким кодом не найден.');
  const bikeAvailable = !stationPause(bike.station, pauses, window.startsAt) &&
    freeBikes(bike.station, bike.type, window, bookings, now, repairs).includes(bike.id);
  return { ...window, counts, bikeAvailable, pauses };
}
export function bikeTariffs(bookings, bikeId, now = Date.now(), repairs) {
  const bike = bikeById(bikeId);
  if (!bike) throw Error('Велосипед с таким кодом не найден.');
  const pause = stationPause(bike.station, null, now);
  const slots = rentalDurations.map((hours) => {
    const endsAt = now + hours * 2 * halfHour;
    const available = !pause && freeBikes(bike.station, bike.type, { startsAt: now, endsAt }, bookings, now, repairs).includes(bike.id);
    return { hours, endsAt, available };
  });
  return { startsAt: now, slots, pauses: pause ? { [bike.station.id]: pause } : {} };
}
export function rentalTimeOptions(bookings, data, now = Date.now(), repairs) {
  const query = readRentalOptions(data);
  const candidates = rentalOptionStations(stations, query.stationId, query.scope);
  const bike = query.bikeId && bikeById(query.bikeId);
  if (!candidates.length || !Object.hasOwn(types, query.type) ||
      query.bikeId && (!bike || bike.station.id !== query.stationId || bike.type !== query.type)) {
    throw Error('Проверьте станцию и велосипед.');
  }
  if (!rentalDurations.includes(query.hours)) throw Error('Выберите доступный тариф.');
  const times = startSlots(query.hours, now).filter(time => dateKey(time) === query.day);
  const limit = slotsPerStation(query.scope);
  const rows = candidates.flatMap(station => {
    const slots = [];
    const exactBike = bike && station.id === query.stationId;
    for (const startsAt of times) {
      if (stationPause(station, null, startsAt)) continue;
      const endsAt = startsAt + query.hours * 3_600_000;
      const free = freeBikes(station, query.type, { startsAt, endsAt }, bookings, now, repairs);
      const count = exactBike ? Number(free.includes(bike.id)) : free.length;
      if (count >= query.quantity) slots.push({ stationId: station.id, startsAt, endsAt, count });
      if (slots.length === limit) break;
    }
    return slots;
  });
  return { options: rankedRentalOptions(rows, candidates) };
}
export function allocateBooking(bookings, data, now = Date.now(), repairs) {
  const station = stationById(data.stationId);
  if (!station?.active || !Object.hasOwn(types, data.type)) throw Error('Выберите станцию и тип велосипеда.');
  const startsNow = data.startsNow === true;
  const selected = bikeById(data.bikeId);
  if ((startsNow || data.bikeId != null) && (!selected || selected.station !== station || selected.type !== data.type)) {
    throw Error('Этот велосипед не найден на выбранной станции.');
  }
  const window = rentalWindow(data.startsAt, data.hours, now, startsNow);
  if (stationPause(station, null, window.startsAt)) throw Error('Новый прокат на этой станции временно приостановлен.');
  if (selected && repairs?.has(selected.id)) throw Error('Велосипед в ремонте. Выберите другой велосипед.');
  const free = freeBikes(station, data.type, window, bookings, now, repairs);
  if (selected && !free.includes(selected.id)) throw Error('Этот велосипед занят. Выберите другой тариф, время или велосипед.');
  const bikeId = selected?.id ?? free[0];
  if (!bikeId) throw Error('На это время свободных велосипедов нет. Выберите другой слот или станцию.');
  return { ...window, stationId: station.id, type: data.type, bikeId, startsNow,
    status: startsNow ? 'picked_up' : 'booked', pickedUpAt: startsNow ? now : null, total: window.hours * types[data.type].price };
}

export function allocateBookingGroup(bookings, data, now = Date.now(), repairs) {
  const reservation = allocateBooking(bookings, data, now, repairs);
  const free = freeBikes(stationById(reservation.stationId), reservation.type, reservation, bookings, now, repairs);
  if (free.length < data.quantity) throw Error('На выбранное время свободных велосипедов меньше, чем нужно для группы.');
  return free.slice(0, data.quantity).map(bikeId => ({ ...reservation, bikeId }));
}

export function replacementBikes(booking, bookings, now, repairs) {
  const station = stationById(booking.stationId);
  if (!station?.active || bookingState(booking, now) !== 'booked') return [];
  const startsAt = now >= pickupOpensAt(booking) ? Math.min(now, booking.startsAt) : booking.startsAt;
  return freeBikes(station, booking.type, { startsAt, endsAt: booking.endsAt }, bookings, now, repairs)
    .filter(id => id !== booking.bikeId).sort();
}

export function swapBookingBike(booking, replacements, input, actor, now) {
  if (bookingState(booking, now) !== 'booked') throw Error('Заменить велосипед можно только до выдачи.');
  if (booking.bikeId !== input.from || booking.startsAt !== input.startsAt || booking.endsAt !== input.endsAt) {
    throw Error('Бронь изменилась. Обновите карточку и проверьте назначение.');
  }
  if (!replacements.includes(input.to)) throw Error('Этот велосипед уже недоступен. Обновите список.');
  return { ...input, bookingId: booking.id, staffId: actor.id, staffName: actor.name ?? '', changedAt: now };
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
export const pickupOpensAt = (booking) => booking.startsAt - 15 * 60_000;
export const pickupTicketPath = id => '/booking/' + encodeURIComponent(id) + '?ticket=1';

export const canReschedule = (booking, now = Date.now()) =>
  booking.status === 'booked' && !booking.startsNow && booking.startsAt > now;

export function rescheduleBooking(booking, bookings, { previousStart, startsAt, save }, now, repairs) {
  if (!canReschedule(booking, now)) throw Error('Эту бронь уже нельзя перенести.');
  if (!Number.isSafeInteger(previousStart) || !Number.isSafeInteger(startsAt)) throw Error('Выберите новое время.');
  // A retry can arrive after a previous save succeeded but its response was lost.
  if (save && booking.startsAt === startsAt) return { booking };
  if (booking.startsAt !== previousStart) throw Error('Время брони изменилось. Обновите билет.');
  const bike = bikeById(booking.bikeId);
  if (!bike || bike.station.id !== booking.stationId || bike.type !== booking.type) throw Error('Велосипед недоступен.');
  const window = rentalWindow(startsAt, booking.hours, now);
  const otherBookings = bookings.filter(item => item.id !== booking.id);
  const paused = stationPause(bike.station, null, startsAt);
  const available = !paused && freeBikes(bike.station, bike.type, window, otherBookings, now, repairs).includes(bike.id);
  if (!save) return { available };
  if (paused) throw Error('Новый прокат на этой станции временно приостановлен.');
  if (!available) throw Error('Это время уже занято. Выберите другой интервал.');
  return { booking: { ...booking, ...window } };
}

export function fleetInventory(bookings, repairs, now = Date.now()) {
  const nextByBike = new Map();
  for (const item of bookings) {
    if (!['picked_up', 'booked'].includes(bookingState(item, now))) continue;
    const previous = nextByBike.get(item.bikeId);
    if (!previous || (previous.status === 'booked' && item.status === 'picked_up') ||
        (previous.status === item.status && item.startsAt < previous.startsAt)) nextByBike.set(item.bikeId, item);
  }
  return Array.from(bikesById.values()).filter(bike => bikeById(bike.id)).map(bike => {
    const reservation = nextByBike.get(bike.id);
    const repair = repairs.get(bike.id);
    return { id: bike.id, stationId: bike.station_id, type: bike.type_id,
      bookingStatus: reservation?.status ?? null, startsAt: reservation?.startsAt ?? null, endsAt: reservation?.endsAt ?? null,
      repairSince: repair?.since ?? null, repairNote: repair?.note ?? '' };
  });
}

export function repairChange(data, bookings, current, now = Date.now()) {
  if (!bikeById(data.bikeId)) throw Error('Велосипед не найден.');
  if (data.action === 'release') {
    if (current && current.since !== data.since) throw Error('Запись о ремонте изменилась. Обновите парк.');
    return null;
  }
  if (data.action !== 'repair') throw Error('Неизвестное действие с велосипедом.');
  if (current) return current;
  if (bookings.some(b => b.bikeId === data.bikeId && ['picked_up', 'booked'].includes(bookingState(b, now))))
    throw Error('На велосипед есть поездка или бронь. Сначала завершите её.');
  const note = data.note ?? '';
  if (typeof note !== 'string' || note.trim().length > 240) throw Error('Описание неисправности должно быть не длиннее 240 символов.');
  return { since: now, note: note.trim() };
}
export const activeQrRide = (booking) => booking.startsNow && booking.status === 'picked_up';
export function tariffClock(end, at) {
  const remaining = end - at;
  if (remaining <= 0) return { phase: 'overdue', seconds: Math.floor(-remaining / 1000), remaining: 0 };
  return { phase: remaining <= 5 * 60_000 ? 'ending' : 'running', seconds: Math.ceil(remaining / 1000), remaining };
}
export const canExtendRide = (booking, now = Date.now()) =>
  activeQrRide(booking) && now < booking.endsAt && rentalDurations.some(hours => hours > booking.hours);

export function rideExtension(booking, bookings, { previousEnd, hours, total }, now, repairs) {
  if (!activeQrRide(booking) || now >= booking.endsAt) throw Error('Тариф этой поездки уже нельзя продлить.');
  if (!Number.isSafeInteger(previousEnd) || hours != null && !Number.isSafeInteger(hours)) throw Error('Проверьте время продления.');
  if (hours === booking.hours && total === booking.total) return { booking };
  if (booking.endsAt !== previousEnd) throw Error('Тариф изменился. Обновите экран поездки.');
  const bike = bikeById(booking.bikeId);
  if (!bike || bike.station.id !== booking.stationId || bike.type !== booking.type) throw Error('Велосипед недоступен.');
  const otherBookings = bookings.filter(item => item.id !== booking.id);
  const options = rentalDurations.filter(duration => duration > booking.hours).map(duration => {
    const additional = duration - booking.hours;
    const endsAt = booking.endsAt + additional * 3_600_000;
    const free = freeBikes(bike.station, bike.type, { startsAt: booking.endsAt, endsAt }, otherBookings, now, repairs);
    return { hours: duration, endsAt, total: booking.total + additional * types[bike.type].price, available: free.includes(bike.id) };
  });
  if (hours == null) return { options };
  const option = options.find(item => item.hours === hours);
  if (!option?.available) throw Error('Это время уже недоступно для продления.');
  if (option.total !== total) throw Error('Стоимость изменилась. Проверьте тариф ещё раз.');
  return { booking: { ...booking, hours, total, endsAt: option.endsAt } };
}

export const bookingLabels = {
  booked: 'Забронирован', picked_up: 'В прокате', returned: 'Возвращён',
  cancelled: 'Отменён', expired: 'Время прошло',
};
export function readTripDistance(kilometers) {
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
      pickupOpensAt(booking) <= now && now < booking.endsAt) {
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
export function publicBooking({ userId, requestKey, pickedUpAt = null, returnedAt = null, distanceMeters = null, startsNow, groupId, ...booking }) {
  return { ...booking, ...(groupId ? { groupId } : {}), pickedUpAt, returnedAt, distanceMeters, startsNow: Boolean(startsNow) };
}

export function staffBooking(record) {
  return { ...publicBooking(record), riderId: record.userId };
}
