import { demoStaff, emailAddress, passwordChangeFields, profileFields, validatePassword } from './credentials.js';
import { readBikeReport, readReportAssignment, readReportedRepair, reportAssignment, reportPageSize, requireReportWork,
  staffReportRecord } from './bike-report-data.js';
import { mileageCorrection, readMileageCorrection } from './mileage-correction.js';
import { allocateBooking, allocateBookingGroup, bikeTariffs, bookingChanges, configureCatalog, fleetInventory, publicBooking, rentalTimeOptions, repairChange, replacementBikes, rescheduleBooking, rideExtension, sameBooking, staffBooking, stationAvailability, stationById, stationStockNow, swapBookingBike, validateRequestKey } from './rentals.js';
import { demoCatalog } from './demo-catalog.js';
import { bikeTransfer, movedCatalog, readBikeTransfer } from './bike-transfer-data.js';
import { bikeRegistration, readBikeRegistration, registeredCatalog, registrationResult } from './bike-registration-data.js';
import { readStationChange, staffStationRecords, stationChange, updatedStationCatalog } from './station-management-data.js';
import { pausedCatalog, readStationPause, stationPauseChange } from './station-pause-data.js';
import { bookingGroupResult, readBookingGroup, sameBookingGroup } from './booking-group-data.js';
import { readMonthlyGoalMeters } from './monthly-goal-data.js';
import { readBikeSwap, sameBikeSwap } from './booking-bike-swap-data.js';

export const storageKey = 'velostation-demo-v1';
const sessionKey = 'velostation-session';
const sessionRevisionKey = 'velostation-session-revision';
const operator = { id: 'operator', role: 'admin', name: 'Оператор Велостанции', email: demoStaff.email, phone: '' };
const load = () => JSON.parse(localStorage.getItem(storageKey)) ?? { users: [], bookings: [] };
const repairMap = state => new Map(state.bikeRepairs ?? []);
const publicUser = ({ digest, passwordRevision, favoriteStations = [], ...user }) => ({ ...user, favoriteStations });
const publicReport = ({ userId, repairStartedAt = null, assignedAt = null, assignedTo, assignedName, assignmentRevision,
  assignmentActor, assignmentAction, ...report }) => ({ ...report, repairStartedAt, assignedAt });
function latestMoves(state) {
  const moves = new Map();
  for (const row of state.bikeTransfers ?? []) if (!moves.has(row.bikeId)) moves.set(row.bikeId, row);
  return moves;
}
const stationUpdates = state => new Map((state.stationChanges ?? []).map(row => [row.id, row]));
const latestPauses = state => new Map((state.stationPauses ?? []).map(row => [row.id, row]));
const effectiveCatalog = state => {
  const catalog = pausedCatalog(updatedStationCatalog(
    movedCatalog(registeredCatalog(demoCatalog, state.bikeAdditions), latestMoves(state)), stationUpdates(state)), latestPauses(state));
  return { ...catalog, settings: { ...catalog.settings, monthlyRideGoal: true, bookingBikeSwap: true, staffEmailLookup: true } };
};
let inventoryRevision;
function loadInventory(state) {
  const revision = [state.bikeTransfers?.[0]?.id, state.bikeAdditions?.at(-1)?.requestId,
    state.stationChanges?.at(-1)?.requestId, state.stationPauses?.at(-1)?.requestId].join(':');
  if (revision !== inventoryRevision) {
    configureCatalog(effectiveCatalog(state));
    inventoryRevision = revision;
  }
  return state;
}
function current(state) {
  const id = sessionStorage.getItem(sessionKey);
  if (id === operator.id) return { ...operator, ...state.operatorProfile };
  const revision = Number(sessionStorage.getItem(sessionRevisionKey));
  return state.users.find(user => user.id === id && (user.passwordRevision ?? 0) === revision);
}
function setSession(user) {
  sessionStorage.setItem(sessionKey, user.id);
  sessionStorage.setItem(sessionRevisionKey, String(user.passwordRevision ?? 0));
}
function requireUser(state) {
  const user = current(state);
  if (!user) throw Error('Войдите в кабинет.');
  return user;
}
function change(work) {
  const write = () => {
    const state = loadInventory(load());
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
function demoGroup(state, record) {
  const bookings = state.bookings.filter(booking => booking.groupId === record.id && booking.userId === record.userId);
  return bookingGroupResult(record, bookings.map(publicBooking));
}
function changeBookingWindow(id, selection, evaluate, persist) {
  const update = state => {
    const user = requireUser(state);
    const booking = state.bookings.find(item => item.id === id && item.userId === user.id);
    if (!booking) throw Error('Бронь не найдена.');
    const result = evaluate(booking, state.bookings, selection, Date.now(), repairMap(state));
    if (!persist) return result;
    Object.assign(booking, result.booking);
    return { booking: publicBooking(booking) };
  };
  return persist ? change(update) : update(loadInventory(load()));
}
async function digest(password, salt) {
  const value = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + password));
  return Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
export const demoApi = {
  catalog: () => effectiveCatalog(load()),
  currentUser() {
    const user = current(load());
    return user ? publicUser(user) : null;
  },
  monthlyGoal() {
    const user = requireUser(load());
    if (user.role !== 'customer') throw Error('Цель доступна в кабинете клиента.');
    return user.monthlyGoalMeters ?? null;
  },
  setMonthlyGoal(value) {
    const meters = readMonthlyGoalMeters(value);
    return change(state => {
      const user = requireUser(state);
      if (user.role !== 'customer') throw Error('Цель доступна в кабинете клиента.');
      user.monthlyGoalMeters = meters;
      return meters;
    });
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
    setSession(user);
    return user;
  },
  async login(data) {
    const email = emailAddress(data.email);
    const state = load();
    const password = validatePassword(data.password);
    const user = email === operator.email ? { ...operator, ...state.operatorProfile } : state.users.find((entry) => entry.email === email);
    const valid = user && (user.id === operator.id ? password === demoStaff.password : await digest(password, user.id) === user.digest);
    if (!valid) throw Error('Неверный email или пароль.');
    setSession(user);
    return publicUser(user);
  },
  logout() {
    sessionStorage.removeItem(sessionKey);
    sessionStorage.removeItem(sessionRevisionKey);
  },
  updateProfile(data) {
    return change((state) => {
      const user = requireUser(state);
      const profile = profileFields(data, { partial: true });
      if (user.id === operator.id) state.operatorProfile = { ...state.operatorProfile, ...profile };
      Object.assign(user, profile);
    });
  },
  async changePassword(data) {
    const user = requireUser(load());
    if (user.id === operator.id) throw Error('Пароль демонстрационного сотрудника задан настройками.');
    const { currentPassword, newPassword } = passwordChangeFields(data);
    if (await digest(currentPassword, user.id) !== user.digest) throw Error('Текущий пароль неверный.');
    const replacement = await digest(newPassword, user.id);
    const updated = await change(state => {
      const record = requireUser(state);
      if (record.id !== user.id || record.digest !== user.digest) throw Error('Войдите в кабинет повторно.');
      record.digest = replacement;
      record.passwordRevision = (record.passwordRevision ?? 0) + 1;
      return record;
    });
    setSession(updated);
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
  availability(startsAt, hours, bikeId) {
    const state = loadInventory(load());
    return stationAvailability(state.bookings, startsAt, hours, Date.now(), bikeId, repairMap(state));
  },
  bikeTariffs(bikeId) {
    const state = loadInventory(load());
    return bikeTariffs(state.bookings, bikeId, Date.now(), repairMap(state));
  },
  stationStockNow(hours) {
    const state = loadInventory(load());
    return stationStockNow(state.bookings, hours, Date.now(), repairMap(state));
  },
  rentalTimeOptions(data) {
    const state = loadInventory(load());
    return rentalTimeOptions(state.bookings, data, Date.now(), repairMap(state));
  },
  bikeReport(bike) {
    const state = load();
    const user = requireUser(state);
    const report = state.bikeReports?.find(row => row.userId === user.id && row.bikeId === bike);
    return { supported: true, report: report ? publicReport(report) : null };
  },
  sendBikeReport(data) {
    const input = readBikeReport(data);
    return change(state => {
      const user = requireUser(state);
      if (input.bookingId && !state.bookings.some(row => row.id === input.bookingId && row.userId === user.id && row.bikeId === input.bikeId)) {
        throw Error('Бронь не найдена.');
      }
      const reports = state.bikeReports ??= [];
      const previous = reports.find(row => row.userId === user.id && row.bikeId === input.bikeId && row.closedAt == null);
      if (previous) return { report: publicReport(previous) };
      const report = { ...input, id: crypto.randomUUID(), userId: user.id, createdAt: Date.now(), closedAt: null };
      reports.unshift(report);
      return { report: publicReport(report) };
    });
  },
  staffBikeReports(bike) {
    const state = load();
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    const reports = (state.bikeReports ?? []).filter(row => bike ? row.bikeId === bike : row.closedAt == null)
      .toSorted((a,b) => Number(a.closedAt != null) - Number(b.closedAt != null) || b.createdAt - a.createdAt);
    return { supported: true, reports: reports.slice(0, 100).map(publicReport) };
  },
  bikeReportHistory({ bikeId, cursor, state: filter }, staff) {
    const state = load();
    const user = requireUser(state);
    if (staff && user.role !== 'admin') throw Error('Раздел для сотрудников.');
    const reports = (state.bikeReports ?? []).filter(report => (staff || report.userId === user.id) &&
      (!bikeId || report.bikeId === bikeId) && (filter === 'all' || (report.closedAt != null) === (filter === 'reviewed')) &&
      (!staff || filter !== 'unassigned' || !report.assignedTo) &&
      (!staff || filter !== 'mine' || report.assignedTo === user.id) &&
      (!cursor || report.createdAt < cursor.time || report.createdAt === cursor.time && report.id < cursor.id));
    return { supported: true, canAssign: staff, reports: reports.sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id))
      .slice(0, reportPageSize + 1).map(staff ? staffReportRecord : publicReport) };
  },
  updateReportAssignment(data) {
    const input = readReportAssignment(data);
    return change(state => {
      const actor = requireUser(state);
      if (actor.role !== 'admin') throw Error('Раздел для сотрудников.');
      const report = state.bikeReports?.find(row => row.id === input.id);
      if (!report) throw Error('Сообщение не найдено.');
      Object.assign(report, reportAssignment(report, input, actor));
      return staffReportRecord(report);
    });
  },
  closeBikeReport(id) {
    return change(state => {
      const actor = requireUser(state);
      if (actor.role !== 'admin') throw Error('Раздел для сотрудников.');
      const report = state.bikeReports?.find(row => row.id === id);
      if (!report) throw Error('Сообщение не найдено.');
      if (report.closedAt == null) requireReportWork(report, actor);
      report.closedAt ??= Math.max(Date.now(), report.createdAt);
    });
  },
  repairReportedBike(data) {
    const { id, note } = readReportedRepair(data);
    return change(state => {
      const user = requireUser(state);
      if (user.role !== 'admin') throw Error('Раздел для сотрудников.');
      const report = state.bikeReports?.find(row => row.id === id);
      if (!report) throw Error('Сообщение не найдено.');
      if (report.repairStartedAt != null) return publicReport(report);
      if (report.closedAt != null) throw Error('Сообщение уже отмечено проверенным.');
      requireReportWork(report, user);
      const repairs = repairMap(state);
      const current = repairs.get(report.bikeId);
      const now = Date.now();
      const repair = repairChange({ bikeId: report.bikeId, action: 'repair', note }, state.bookings, current, now);
      if (!current) repairs.set(report.bikeId, { ...repair, sentBy: { id: user.id, name: user.name } });
      state.bikeRepairs = [...repairs];
      report.repairStartedAt = repair.since;
      report.closedAt = Math.max(repair.since, report.createdAt, now);
      return publicReport(report);
    });
  },
  staffFleet() {
    const state = loadInventory(load());
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    const transfers = latestMoves(state);
    const registrations = new Map((state.bikeAdditions ?? []).map(row => [row.bikeId, row]));
    const bikes = fleetInventory(state.bookings, repairMap(state)).map(bike => ({ ...bike, transferId: transfers.get(bike.id)?.id ?? null,
      registeredAt: registrations.get(bike.id)?.registeredAt ?? null, registeredBy: registrations.get(bike.id)?.staffName ?? null }));
    return { bikes, canRepair: true, canTransfer: true, canRegister: true };
  },
  staffStations() {
    const state = load();
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    return { canManage: true, canPause: true, canDescribe: true, stations: staffStationRecords(effectiveCatalog(state), stationUpdates(state), latestPauses(state)) };
  },
  saveStation(data) {
    const input = readStationChange(data);
    return change(state => {
      const actor = requireUser(state);
      if (actor.role !== 'admin') throw Error('Раздел для сотрудников.');
      const changes = state.stationChanges ??= [];
      const previous = changes.find(row => row.requestId === input.requestId);
      const row = stationChange(input, stationById(input.id), stationUpdates(state).get(input.id), previous, actor);
      if (!previous) changes.push(row);
      return { stationId: row.id };
    });
  },
  setStationPause(data) {
    const input = readStationPause(data);
    return change(state => {
      const actor = requireUser(state);
      if (actor.role !== 'admin') throw Error('Раздел для сотрудников.');
      const history = state.stationPauses ??= [];
      const previous = history.find(row => row.requestId === input.requestId);
      const row = stationPauseChange(input, stationById(input.id), latestPauses(state).get(input.id), previous, actor);
      if (!previous) history.push(row);
      return { stationId: row.id, until: row.until };
    });
  },
  registerFleetBike(data) {
    const input = readBikeRegistration(data);
    return change(state => {
      const actor = requireUser(state);
      if (actor.role !== 'admin') throw Error('Раздел для сотрудников.');
      const additions = state.bikeAdditions ??= [];
      const previous = additions.find(row => row.requestId === input.requestId);
      const result = bikeRegistration(input, previous, effectiveCatalog(state), actor);
      if (!previous) additions.push(result);
      return registrationResult(result);
    });
  },
  bikeTransferHistory(bikeId) {
    const state = load();
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    return (state.bikeTransfers ?? []).filter(row => row.bikeId === bikeId).slice(0, 50);
  },
  moveBike(data) {
    const input = readBikeTransfer(data);
    return change(state => {
      const actor = requireUser(state);
      if (actor.role !== 'admin') throw Error('Раздел для сотрудников.');
      const now = Date.now();
      const moves = state.bikeTransfers ??= [];
      const latest = moves.find(row => row.bikeId === input.bikeId);
      const busy = state.bookings.some(item => item.bikeId === input.bikeId &&
        (item.status === 'picked_up' || item.status === 'booked' && item.endsAt > now));
      const moved = bikeTransfer(input, latest, busy, repairMap(state).has(input.bikeId), actor, now);
      if (moved === latest) return moved;
      if (moves.some(row => row.id === moved.id)) throw Error('Запрос переноса уже использован. Обновите парк.');
      moves.unshift(moved);
      return moved;
    });
  },
  bikeRepairHistory(bikeId) {
    const state = load();
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    const closed = (state.repairHistory ?? []).filter(row => row.bikeId === bikeId);
    const current = repairMap(state).get(bikeId);
    return current ? [{ ...current, returnedAt: null }, ...closed] : closed;
  },
  setBikeRepair(data) {
    return change(state => {
      const user = requireUser(state);
      if (user.role !== 'admin') throw Error('Раздел для сотрудников.');
      const staff = { id: user.id, name: user.name };
      const repairs = repairMap(state);
      const current = repairs.get(data.bikeId);
      const now = Date.now();
      const next = repairChange(data, state.bookings, current, now);
      if (next) repairs.set(data.bikeId, current ?? { ...next, sentBy: staff });
      else if (current) {
        (state.repairHistory ??= []).unshift({ bikeId: data.bikeId, ...current, returnedAt: Math.max(current.since, now), returnedBy: staff });
        repairs.delete(data.bikeId);
      }
      state.bikeRepairs = [...repairs];
    });
  },
  bookings() {
    const state = load();
    const user = requireUser(state);
    return state.bookings.filter((item) => item.userId === user.id).map(publicBooking);
  },
  currentRentals() {
    const state = load();
    const user = requireUser(state);
    const now = Date.now();
    return state.bookings.filter(item => item.userId === user.id &&
      (item.status === 'picked_up' || item.status === 'booked' && item.endsAt > now)).map(publicBooking);
  },
  staffBookings({ bikeId, activeOnly = false, reportSince } = {}) {
    const state = load();
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    const bookings = bikeId ? state.bookings.filter(booking => booking.bikeId === bikeId) : state.bookings;
    if (activeOnly) {
      const now = Date.now();
      return bookings.filter(b => b.status === 'picked_up' || b.status === 'booked' && b.endsAt > now).map(publicBooking);
    }
    if (reportSince != null) return bookings.filter(b => b.startsAt >= reportSince || b.returnedAt >= reportSince).map(publicBooking);
    const riders = new Map(state.users.map((user) => [user.id, user]));
    riders.set(operator.id, { ...operator, ...state.operatorProfile });
    return bookings.map((booking) => {
      const rider = riders.get(booking.userId);
      return { ...staffBooking(booking), riderName: rider?.name ?? null, riderEmail: rider?.email ?? null };
    });
  },
  booking(id) {
    const state = load();
    return publicBooking(owned(state, requireUser(state), id));
  },
  staffRiderContact(id) {
    const state = load();
    const staff = requireUser(state);
    if (staff.role !== 'admin') throw Error('Раздел для сотрудников.');
    const { userId } = owned(state, staff, id);
    const rider = userId === operator.id ? { ...operator, ...state.operatorProfile } : state.users.find(user => user.id === userId);
    return { riderName: rider?.name ?? null, riderEmail: rider?.email ?? null };
  },
  mileageHistory(id) {
    const state = load();
    const staff = requireUser(state);
    if (staff.role !== 'admin') throw Error('Раздел для сотрудников.');
    const booking = owned(state, staff, id);
    const corrections = (state.mileageCorrections ?? []).filter(item => item.bookingId === id).slice(0, 50);
    return { supported: true, distanceMeters: booking.distanceMeters ?? null, corrections };
  },
  correctMileage(id, correction) {
    const input = readMileageCorrection(correction);
    return change(state => {
      const staff = requireUser(state);
      if (staff.role !== 'admin') throw Error('Раздел для сотрудников.');
      const booking = owned(state, staff, id);
      const history = state.mileageCorrections ??= [];
      const row = mileageCorrection(booking, history.find(item => item.bookingId === id), input, staff);
      if (!row) return;
      if (history.some(item => item.id === row.id)) throw Error('Это исправление уже использовано. Обновите карточку.');
      booking.distanceMeters = row.meters;
      history.unshift({ ...row, bookingId: id });
    });
  },
  bookingReschedule(id, selection) {
    return changeBookingWindow(id, selection, rescheduleBooking, selection.save);
  },
  bookingExtension: (id, selection) => changeBookingWindow(id, selection, rideExtension, selection.hours != null),
  createBooking(data) {
    validateRequestKey(data.requestKey);
    return change((state) => {
      const user = requireUser(state);
      const previous = state.bookings.find((item) => item.userId === user.id && item.requestKey === data.requestKey);
      if (previous) {
        if (!sameBooking(previous, data)) throw Error('Этот запрос уже использован для другой брони.');
        return publicBooking(previous);
      }
      const booking = { ...allocateBooking(state.bookings, data, Date.now(), repairMap(state)), id: crypto.randomUUID(),
        userId: user.id, requestKey: data.requestKey };
      state.bookings.push(booking);
      return publicBooking(booking);
    });
  },
  bookingGroup(id) {
    const state = load();
    const user = requireUser(state);
    const record = (state.bookingGroups ?? []).find(group => group.id === id && group.userId === user.id);
    if (!record) throw Error('Групповая бронь не найдена.');
    return demoGroup(state, record);
  },
  bookingGroupByRequest(key) {
    const state = load();
    const user = requireUser(state);
    const record = (state.bookingGroups ?? []).find(group => group.requestKey === key && group.userId === user.id);
    return record ? demoGroup(state, record) : null;
  },
  bookingBikeSwaps(id) {
    const state = loadInventory(load());
    const staff = requireUser(state);
    if (staff.role !== 'admin') throw Error('Раздел для сотрудников.');
    const booking = owned(state, staff, id);
    const history = (state.bookingBikeSwaps ?? []).filter(item => item.bookingId === id).slice(0, 50)
      .map(({ from, to, reason, staffName, changedAt }) => ({ from, to, reason, staffName, changedAt }));
    return { currentBike: booking.bikeId, candidates: replacementBikes(booking, state.bookings, Date.now(), repairMap(state)), history };
  },
  findStaffBookingsByEmail(value) {
    const state = load();
    if (requireUser(state).role !== 'admin') throw Error('Раздел для сотрудников.');
    const email = emailAddress(value);
    const user = email === operator.email ? operator : state.users.find(item => item.email === email);
    if (!user) return [];
    const now = Date.now();
    return state.bookings.filter(item => item.userId === user.id && (item.status === 'picked_up' || item.status === 'booked' && item.endsAt > now))
      .sort((a, b) => Number(b.status === 'picked_up') - Number(a.status === 'picked_up') || a.startsAt - b.startsAt || a.id.localeCompare(b.id))
      .map(publicBooking);
  },
  swapBookedBike(id, data) {
    const input = readBikeSwap(data);
    return change(state => {
      const staff = requireUser(state);
      if (staff.role !== 'admin') throw Error('Раздел для сотрудников.');
      const booking = owned(state, staff, id);
      const history = state.bookingBikeSwaps ??= [];
      const previous = history.find(item => item.requestId === input.requestId);
      if (previous) {
        if (!sameBikeSwap(previous, id, input, staff.id)) throw Error('Этот запрос уже использован для другой замены.');
        return publicBooking(booking);
      }
      const now = Date.now();
      const candidates = replacementBikes(booking, state.bookings, now, repairMap(state));
      const row = swapBookingBike(booking, candidates, input, staff, now);
      booking.bikeId = row.to;
      history.unshift(row);
      return publicBooking(booking);
    });
  },
  createBookingGroup(data) {
    const input = readBookingGroup(data);
    return change(state => {
      const user = requireUser(state);
      const groups = state.bookingGroups ??= [];
      const previous = groups.find(group => group.userId === user.id && group.requestKey === input.requestKey);
      if (previous) {
        if (!sameBookingGroup(previous, input)) throw Error('Этот запрос уже использован для другой группы.');
        return demoGroup(state, previous);
      }
      const slots = allocateBookingGroup(state.bookings, input, Date.now(), repairMap(state));
      const record = { ...input, id: crypto.randomUUID(), userId: user.id };
      groups.push(record);
      for (const slot of slots) state.bookings.push({ ...slot, id: crypto.randomUUID(), userId: user.id,
        requestKey: crypto.randomUUID(), groupId: record.id });
      return demoGroup(state, record);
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
