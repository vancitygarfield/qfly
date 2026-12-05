import { emailAddress, passwordChangeFields, profileFields, validatePassword } from './credentials.js';
import { bookingGroupLimit, dateKey, fleetInventory, startSlots, stationBikes, stations } from './rentals.js';
import { readMileageCorrection } from './mileage-correction.js';
import { readBikeTransfer } from './bike-transfer-data.js';
import { readBikeRegistration } from './bike-registration-data.js';
import { readStationChange } from './station-management-data.js';
import { readStationPause } from './station-pause-data.js';
import { readSimulationCommand } from './ride-simulation.js';
import { rankedRentalOptions, readRentalOptions, rentalOptionStations, slotsPerStation } from './rental-options-data.js';
import { bookingGroupResult, readBookingGroup } from './booking-group-data.js';
import { readMonthlyGoalMeters } from './monthly-goal-data.js';
import { readBikeSwap } from './booking-bike-swap-data.js';

const bookingColumns = () => 'id,station_id,type_id,bike_id,starts_at,ends_at,hours,total,status,starts_now,picked_up_at,returned_at,distance_meters' +
  (bookingGroupLimit > 1 ? ',group_id' : '');

function bookingFromRow(row) {
  return {
    id: row.id, stationId: row.station_id, type: row.type_id, bikeId: row.bike_id,
    startsAt: Number(row.starts_at), endsAt: Number(row.ends_at), hours: row.hours,
    total: row.total, status: row.status, startsNow: row.starts_now,
    ...(row.group_id ? { groupId: row.group_id } : {}),
    pickedUpAt: row.picked_up_at === null ? null : Number(row.picked_up_at),
    returnedAt: row.returned_at === null ? null : Number(row.returned_at),
    distanceMeters: row.distance_meters === null ? null : Number(row.distance_meters),
  };
}

function groupFromRow(row) {
  if (!row?.id || !Array.isArray(row.bookings)) throw Error('Групповая бронь не найдена.');
  return bookingGroupResult({ ...row, startsAt: Number(row.startsAt) }, row.bookings.map(bookingFromRow));
}

const authErrors = {
  invalid_credentials: 'Неверный email или пароль.',
  email_not_confirmed: 'Подтвердите email по ссылке из письма.',
  user_already_exists: 'Аккаунт с таким email уже существует.',
  over_email_send_rate_limit: 'Достигнут лимит писем. Попробуйте позже.',
  email_address_not_authorized: 'Отправка писем на этот адрес пока недоступна.',
  same_password: 'Выберите пароль, который отличается от текущего.',
  weak_password: 'Выберите более надёжный пароль.',
};
const connectionLimit = 15_000;
const slowResponse = 'Сервис отвечает слишком долго. Попробуйте ещё раз.';

function dataOf({ data, error }) {
  if (error) {
    const timeout = error.name === 'TimeoutError' || error.message?.includes(slowResponse);
    const unavailable = error.name === 'AuthRetryableFetchError' || error.message?.includes('Failed to fetch');
    const message = timeout ? slowResponse : unavailable ? 'Не удалось связаться с сервисом. Попробуйте ещё раз.'
      : authErrors[error.code] ?? error.message ?? 'Не удалось выполнить запрос.';
    throw Object.assign(Error(message), { code: error.code });
  }
  return data;
}

function fetchWithDeadline(input, options) {
  const timeout = AbortSignal.timeout?.(connectionLimit);
  if (!timeout) return fetch(input, options);
  const caller = options?.signal ?? (input instanceof Request ? input.signal : null);
  const signal = caller ? (AbortSignal.any?.([caller, timeout]) ?? caller) : timeout;
  return fetch(input, { ...options, signal }).catch(error => {
    if (timeout.aborted && !caller?.aborted) throw new DOMException(slowResponse, 'TimeoutError');
    throw error;
  });
}

function emailRedirect() {
  const pages = document.querySelector('meta[name="velostation-routing"]')?.content === 'hash';
  return new URL(pages ? location.pathname : '/', location.origin).href;
}

export function supabaseApi(config) {
  let connection;
  let passwordClient;
  const endpoint = new URL(config.url);
  const storageKey = 'sb-' + endpoint.hostname.split('.')[0] + '-auth-token';
  const recoveryKey = storageKey + '-password-recovery';
  const recoveryLinkKey = storageKey + '-recovery-link';
  const global = { fetch: fetchWithDeadline };
  const recoveryCode = new URLSearchParams(location.search).has('code');
  let recovery;

  // Recovery uses its own PKCE verifiers. Keep signup links and the existing session store compatible.
  function recoveryStorage() {
    const mapKey = key => key.endsWith('-code-verifier') ? recoveryLinkKey + key.slice(storageKey.length) : key;
    return {
      getItem: key => localStorage.getItem(mapKey(key)),
      setItem: (key, value) => localStorage.setItem(mapKey(key), value),
      removeItem: key => localStorage.removeItem(mapKey(key)),
    };
  }

  function failedRecoveryLink() {
    const url = new URL(location.href);
    url.searchParams.delete('code');
    url.searchParams.delete('sb_flow_id');
    history.replaceState(history.state, '', url);
    setTimeout(() => window.dispatchEvent(new Event('velostation:password-recovery')), 0);
  }

  function clearPasswordRecovery() {
    recovery = undefined;
    try { sessionStorage.removeItem(recoveryKey); } catch { /* The in-memory recovery is already cleared. */ }
  }

  function validPasswordRecovery(userId) {
    if (!userId) return false;
    try { recovery ??= JSON.parse(sessionStorage.getItem(recoveryKey)) || undefined; } catch { /* Use the current page's state. */ }
    return recovery?.owner === userId && Number.isFinite(recovery.expiresAt) && recovery.expiresAt > Date.now();
  }

  function hasSessionHint() {
    if (connection) return true;
    const query = new URLSearchParams(location.search);
    const hash = new URLSearchParams(location.hash.slice(1));
    const callback = ['code', 'access_token', 'error_description'].some(key => query.has(key) || hash.has(key));
    if (callback) return true;
    try { return localStorage.getItem(storageKey) != null; }
    catch { return true; }
  }

  async function publicRead(name, parameters = {}) {
    try {
      const response = await fetchWithDeadline(new URL('/rest/v1/rpc/' + name, endpoint), {
        method: 'POST', credentials: 'omit', headers: { apikey: config.key, 'Content-Type': 'application/json' },
        body: JSON.stringify(parameters),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) return { error: result ?? { message: 'Не удалось получить данные проката.' } };
      return { data: result };
    } catch (error) { return { error }; }
  }

  function connect() {
    connection ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('./supabase-sdk.js', import.meta.url).href;
      const timer = setTimeout(() => fail(slowResponse), connectionLimit);
      function fail(message) {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        script.remove();
        reject(Error(message));
      }
      script.onload = () => {
        clearTimeout(timer);
        try {
          const hash = new URLSearchParams(location.hash.slice(1));
          let exchangedRecovery = false;
          const auth = recoveryCode
            ? { storageKey, flowType: 'pkce', storage: recoveryStorage() }
            : { storageKey, detectSessionInUrl: hash.get('type') !== 'recovery' };
          const client = window.supabase.createClient(config.url, config.key, { global, auth });
          client.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT') clearPasswordRecovery();
            if (event !== 'PASSWORD_RECOVERY' || !recoveryCode || exchangedRecovery || !session?.user?.id) return;
            exchangedRecovery = true;
            const browserLimit = Date.now() + 15 * 60_000;
            recovery = { owner: session.user.id, expiresAt: Math.min(browserLimit, session.expires_at ? session.expires_at * 1000 : browserLimit) };
            try { sessionStorage.setItem(recoveryKey, JSON.stringify(recovery)); } catch { /* The current page can still change the password. */ }
            setTimeout(() => window.dispatchEvent(new Event('velostation:password-recovery')), 0);
          });
          if (recoveryCode) void client.auth.initialize().then(() => {
            if (!exchangedRecovery && new URLSearchParams(location.search).has('code')) failedRecoveryLink();
          }).catch(failedRecoveryLink);
          resolve(client);
        } catch { fail('Не удалось загрузить сервис аккаунтов.'); }
      };
      script.onerror = () => fail('Не удалось загрузить сервис аккаунтов.');
      document.head.append(script);
    })
      .catch((error) => {
        connection = undefined;
        throw error;
      });
    return connection;
  }
  async function sessionUser(client) {
    return dataOf(await client.auth.getSession()).session?.user ?? null;
  }
  async function signedIn(client) {
    const user = await sessionUser(client);
    if (!user) throw Error('Войдите в кабинет.');
    return user;
  }
  async function favorites(client, userId) {
    return dataOf(await client.from('velo_favorites').select('station_id').eq('user_id', userId))
      .map((row) => row.station_id);
  }
  async function account(client, user) {
    if (!user) return null;
    const [profile, staff, favoriteStations] = await Promise.all([
      client.from('velo_profiles').select('name,phone,address').eq('user_id', user.id).maybeSingle().then(dataOf),
      client.from('velo_staff').select('user_id').eq('user_id', user.id).maybeSingle().then(dataOf),
      favorites(client, user.id),
    ]);
    // User metadata is editable. Only membership in velo_staff grants staff permissions.
    const name = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name : user.email;
    return {
      id: user.id, email: user.email, role: staff ? 'admin' : 'customer', favoriteStations,
      name: profile?.name ?? name, phone: profile?.phone ?? '', address: profile?.address ?? '',
    };
  }
  async function rpc(name, params) {
    return dataOf(await (await connect()).rpc(name, params));
  }
  async function optionalReportRpc(name, params, key) {
    const result = await (await connect()).rpc(name, params);
    if (result.error?.code === 'PGRST202') return { supported: false };
    return { supported: true, [key]: dataOf(result) };
  }
  const bikeTariffs = bikeId => publicRead('velo_availability', {
    p_start: null, p_hours: null, p_bike: bikeId, p_immediate: true,
  }).then(dataOf);
  async function legacyRentalTimeOptions(query) {
    const candidates = rentalOptionStations(stations, query.stationId, query.scope);
    const times = startSlots(query.hours).filter(time => dateKey(time) === query.day);
    const matches = new Map(candidates.map(station => [station.id, []]));
    const limit = slotsPerStation(query.scope);
    let partial = false;
    for (let i = 0; i < times.length && [...matches.values()].some(rows => rows.length < limit); i += 4) {
      const batch = times.slice(i, i + 4);
      const results = await Promise.allSettled(batch.map(startsAt => publicRead('velo_availability',
        { p_start: startsAt, p_hours: query.hours, p_bike: query.bikeId, p_immediate: false }).then(dataOf)));
      results.forEach((result, index) => {
        if (result.status !== 'fulfilled' || !result.value?.counts) { partial = true; return; }
        const startsAt = batch[index];
        for (const [stationId, rows] of matches) {
          if (rows.length >= limit) continue;
          const exact = query.bikeId && stationId === query.stationId;
          const { bikeAvailable, counts } = result.value;
          const count = exact ? (typeof bikeAvailable === 'boolean' ? Number(bikeAvailable) : null) : counts[stationId]?.[query.type];
          if (Number.isSafeInteger(count) && count >= query.quantity) rows.push({ stationId, startsAt, endsAt: startsAt + query.hours * 3_600_000, count });
          else if (!Number.isSafeInteger(count) || count < 0) partial = true;
        }
      });
    }
    return { options: rankedRentalOptions([...matches.values()].flat(), candidates), partial };
  }
  const legacyStock = new Map();
  let hasStockFunction = true;
  function legacyChecks(type, selectedStations) {
    const scope = JSON.stringify([type, selectedStations.map(station => station.id)]);
    if (legacyStock.has(scope)) return legacyStock.get(scope);
    const bicycles = selectedStations.flatMap(station => stationBikes(station.id, type));
    const request = (async () => {
      const startsAt = Date.now();
      const checks = [];
      for (let i = 0; i < bicycles.length; i += 5) {
        const results = await Promise.all(bicycles.slice(i, i + 5).map(async bike => ({
          station: bike.station_id,
          slots: (await bikeTariffs(bike.id)).slots,
        })));
        checks.push(...results);
      }
      return { checks, startsAt };
    })().finally(() => legacyStock.delete(scope));
    legacyStock.set(scope, request);
    return request;
  }
  async function stationStockNow(hours, type, stationIds) {
    if (hasStockFunction) {
      const result = await publicRead('velo_station_stock_now', { p_hours: hours });
      if (result.error?.code !== 'PGRST202') return dataOf(result);
      hasStockFunction = false;
    }
    const selectedStations = stationIds ? stations.filter(station => stationIds.includes(station.id)) : stations;
    const { checks, startsAt } = await legacyChecks(type, selectedStations);
    const counts = Object.fromEntries(selectedStations.map(({ id }) => [id, { [type]: 0 }]));
    for (const { station, slots } of checks) {
      const match = Array.isArray(slots) && slots.find(slot => slot?.hours === hours);
      if (typeof match?.available !== 'boolean') throw Error('Не удалось проверить наличие велосипедов.');
      if (match.available) counts[station][type]++;
    }
    return { startsAt, endsAt: startsAt + hours * 3600000, hours, counts, legacy: true };
  }
  async function bookingRpc(name, params) {
    const result = await rpc(name, params);
    const row = Array.isArray(result) ? result[0] : result;
    if (!row?.id) throw Error('Не удалось получить бронь.');
    return bookingFromRow(row);
  }
  async function bookingList(forStaff, { bikeId, activeOnly = false, reportSince } = {}) {
    const client = await connect();
    const user = await signedIn(client);
    const bookings = [];
    const pageSize = 200;
    const includeRiders = forStaff && !activeOnly && reportSince == null;
    const now = Date.now();
    for (let offset = 0; ; offset += pageSize) {
      let query = client.from('velo_bookings').select(bookingColumns() + (includeRiders ? ',user_id' : ''));
      if (!forStaff) query = query.eq('user_id', user.id);
      if (bikeId) query = query.eq('bike_id', bikeId);
      if (activeOnly) query = query.or('status.eq.picked_up,and(status.eq.booked,ends_at.gt.' + now + ')');
      if (Number.isSafeInteger(reportSince)) query = query.or('starts_at.gte.' + reportSince + ',returned_at.gte.' + reportSince);
      const rows = dataOf(await query.order('starts_at', { ascending: false }).order('id')
        .range(offset, offset + pageSize - 1));
      for (const row of rows) {
        const booking = bookingFromRow(row);
        if (includeRiders) booking.riderId = row.user_id;
        bookings.push(booking);
      }
      if (rows.length < pageSize) return bookings;
    }
  }
  async function riderContacts(client, ids) {
    const response = await client.rpc('velo_staff_rider_contacts', { p_rider_ids: ids });
    return response.error?.code === 'PGRST202' ? null : dataOf(response);
  }
  async function staffBookings({ withContacts = false, bikeId, activeOnly = false, reportSince } = {}) {
    const bookings = await bookingList(true, { bikeId, activeOnly, reportSince });
    if (activeOnly || reportSince != null || !withContacts || !bookings.length) return bookings;
    const client = await connect();
    const riderIds = [...new Set(bookings.map((booking) => booking.riderId))];
    const contacts = new Map();
    const batchSize = 200;
    for (let i = 0; i < riderIds.length; i += batchSize) {
      // An older project can still serve rental history before the contact migration is applied.
      const names = await riderContacts(client, riderIds.slice(i, i + batchSize));
      if (!names) return bookings;
      for (const contact of names) contacts.set(contact.rider_id, contact);
    }
    return bookings.map((booking) => {
      const contact = contacts.get(booking.riderId);
      return { ...booking, riderName: contact?.rider_name ?? null, riderEmail: contact?.rider_email ?? null };
    });
  }
  return {
    catalog: () => publicRead('velo_catalog').then(dataOf),
    async currentUser() {
      if (!hasSessionHint()) return null;
      const client = await connect();
      return account(client, await sessionUser(client));
    },
    async login(input) {
      const client = await connect();
      const { user } = dataOf(await client.auth.signInWithPassword({
        email: emailAddress(input.email), password: validatePassword(input.password),
      }));
      return account(client, user);
    },
    async register(input) {
      const client = await connect();
      const { name } = profileFields(input);
      const { session, user } = dataOf(await client.auth.signUp({
        email: emailAddress(input.email), password: validatePassword(input.password),
        options: { data: { name }, emailRedirectTo: emailRedirect() },
      }));
      return session ? account(client, user) : null;
    },
    async resendSignup(email) {
      const client = await connect();
      dataOf(await client.auth.resend({ type: 'signup', email: emailAddress(email), options: { emailRedirectTo: emailRedirect() } }));
    },
    async requestPasswordReset(email) {
      const address = emailAddress(email);
      if (!crypto.subtle) throw Error('Откройте защищённый адрес сайта, чтобы восстановить пароль.');
      try { localStorage.setItem(recoveryLinkKey, ''); localStorage.removeItem(recoveryLinkKey); }
      catch { throw Error('Разрешите этому сайту сохранять данные браузера и попробуйте ещё раз.'); }
      await connect();
      const client = window.supabase.createClient(config.url, config.key, {
        global, auth: { storageKey: recoveryLinkKey, flowType: 'pkce', autoRefreshToken: false, detectSessionInUrl: false },
      });
      try {
        const result = await client.auth.resetPasswordForEmail(address, { redirectTo: emailRedirect() });
        if (result.error?.code !== 'user_not_found') dataOf(result);
      } finally { await client.auth.dispose(); }
    },
    validPasswordRecovery,
    async saveRecoveredPassword(password) {
      const client = await connect();
      const user = await signedIn(client);
      if (!validPasswordRecovery(user.id)) throw Error('Ссылка для восстановления устарела. Запросите новую.');
      dataOf(await client.auth.updateUser({ password: validatePassword(password) }));
      clearPasswordRecovery();
    },
    async logout() {
      dataOf(await (await connect()).auth.signOut({ scope: 'local' }));
      clearPasswordRecovery();
    },
    async updateProfile(input) {
      const client = await connect();
      const user = await signedIn(client);
      dataOf(await client.from('velo_profiles').upsert({ user_id: user.id, ...profileFields(input, { partial: true }) }));
    },
    async changePassword(input) {
      const { currentPassword, newPassword } = passwordChangeFields(input);
      const client = await connect();
      const user = await signedIn(client);
      passwordClient ??= window.supabase.createClient(config.url, config.key, {
        global,
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'velostation-password-check' },
      });
      // Supabase can be configured to ignore current_password. Authenticate with it before changing anything.
      const verified = await passwordClient.auth.signInWithPassword({ email: user.email, password: currentPassword });
      if (verified.error?.code === 'invalid_credentials') throw Error('Текущий пароль неверный.');
      const { session, user: verifiedUser } = dataOf(verified);
      if (!session || verifiedUser?.id !== user.id || (await signedIn(client)).id !== user.id) throw Error('Войдите в кабинет повторно.');
      // Keep the fresh session as Supabase revokes the older sessions on a successful password change.
      dataOf(await client.auth.setSession(session));
      const result = await passwordClient.auth.updateUser({ password: newPassword, current_password: currentPassword });
      if (result.error?.code === 'current_password_mismatch') throw Error('Текущий пароль неверный.');
      dataOf(result);
    },
    async setFavoriteStation(stationId, saved) {
      const client = await connect();
      const { id } = await signedIn(client);
      const table = client.from('velo_favorites');
      dataOf(await (saved
        ? table.upsert({ user_id: id, station_id: stationId }, { ignoreDuplicates: true })
        : table.delete().eq('user_id', id).eq('station_id', stationId)));
      return favorites(client, id);
    },
    availability: (start, hours = 1, bikeId) => publicRead('velo_availability', {
      p_start: start ?? startSlots(hours)[0] ?? null, p_hours: hours, p_bike: bikeId ?? null, p_immediate: false,
    }).then(dataOf),
    bikeTariffs,
    stationStockNow,
    async rentalTimeOptions(data) {
      const query = readRentalOptions(data);
      const fields = {
        p_day: query.day, p_station: query.stationId, p_type: query.type, p_hours: query.hours, p_bike: query.bikeId, p_scope: query.scope,
      };
      const client = await connect();
      const result = query.quantity > 1 ? await client.rpc('velo_group_rental_time_options', { ...fields, p_quantity: query.quantity })
        : await client.rpc('velo_rental_time_options', fields);
      return result.error?.code === 'PGRST202' ? legacyRentalTimeOptions(query) : dataOf(result);
    },
    bikeReport: bike => optionalReportRpc('velo_my_bike_report', { p_bike: bike }, 'report'),
    async sendBikeReport({ bikeId, bookingId, reason, note }) {
      const report = await rpc('velo_send_bike_report', { p_bike: bikeId, p_booking: bookingId, p_reason: reason, p_note: note });
      return { report };
    },
    staffBikeReports: bike => optionalReportRpc('velo_staff_bike_reports', { p_bike: bike ?? null }, 'reports'),
    async bikeReportHistory({ bikeId, state, cursor }, staff) {
      const filters = { p_bike: bikeId, p_before: cursor?.time ?? null, p_before_id: cursor?.id ?? null };
      if (staff) {
        const queue = await (await connect()).rpc('velo_staff_report_queue', { ...filters, p_state: state });
        if (queue.error?.code !== 'PGRST202') return { supported: true, canAssign: true, reports: dataOf(queue) };
      }
      const visibleState = ['unassigned', 'mine'].includes(state) ? 'open' : state;
      const result = await optionalReportRpc('velo_bike_report_history', { p_scope: staff ? 'staff' : 'mine',
        ...filters, p_state: visibleState }, 'reports');
      if (result.supported || !staff || cursor || !bikeId && visibleState !== 'open') return { ...result, visibleState };
      const legacy = await optionalReportRpc('velo_staff_bike_reports', { p_bike: bikeId }, 'reports');
      if (!legacy.supported) return legacy;
      const reports = legacy.reports.filter(report => visibleState === 'all' || (report.closedAt != null) === (visibleState === 'reviewed'));
      return { supported: true, reports, legacy: true, visibleState };
    },
    updateReportAssignment: ({ id, action, expected, requestId }) => rpc('velo_update_report_assignment',
      { p_id: id, p_action: action, p_expected: expected, p_request: requestId }),
    closeBikeReport: id => rpc('velo_close_bike_report', { p_id: id }),
    repairReportedBike: ({ id, note }) => rpc('velo_repair_reported_bike', { p_id: id, p_note: note }),
    bookings: () => bookingList(false),
    currentRentals: () => bookingList(false, { activeOnly: true }),
    staffBookings,
    async staffRiderContact(id) {
      const client = await connect();
      const row = dataOf(await client.from('velo_bookings').select('user_id').eq('id', id).maybeSingle());
      if (!row) throw Error('Бронь не найдена.');
      const contacts = await riderContacts(client, [row.user_id]);
      const contact = contacts?.find(item => item.rider_id === row.user_id);
      return contact ? { riderName: contact.rider_name, riderEmail: contact.rider_email } : {};
    },
    async staffFleet() {
      const result = await (await connect()).rpc('velo_staff_fleet');
      if (result.error?.code === 'PGRST202') {
        // Projects awaiting the repair migration can still display their real inventory.
        return { bikes: fleetInventory(await bookingList(true), new Map()), canRepair: false };
      }
      return dataOf(result);
    },
    async staffStations() {
      const result = await (await connect()).rpc('velo_staff_stations');
      if (result.error?.code === 'PGRST202') return { canManage: false, stations };
      return dataOf(result);
    },
    saveStation(data) {
      const change = readStationChange(data);
      const fields = { p_action: change.action, p_id: change.id, p_name: change.name, p_area: change.area,
        p_lat: change.lat, p_lon: change.lon, p_request: change.requestId, p_expected: change.expected };
      return change.meetingNote == null ? rpc('velo_save_station', fields)
        : rpc('velo_save_station_with_instructions', { ...fields, p_meeting_note: change.meetingNote });
    },
    setStationPause(data) {
      const pause = readStationPause(data);
      return rpc('velo_set_station_pause', { p_action: pause.action, p_station: pause.id, p_minutes: pause.minutes,
        p_reason: pause.reason, p_request: pause.requestId, p_expected: pause.expected });
    },
    registerFleetBike(data) {
      const { bikeId, stationId, typeId, requestId } = readBikeRegistration(data);
      return rpc('velo_register_fleet_bike', { p_bike: bikeId, p_station: stationId, p_type: typeId, p_request: requestId });
    },
    async bikeRepairHistory(bikeId) {
      const result = await (await connect()).rpc('velo_bike_repair_history', { p_bike: bikeId });
      if (result.error?.code === 'PGRST202') throw Error('Для просмотра истории ремонтов требуется обновление базы Supabase.');
      return dataOf(result);
    },
    setBikeRepair: ({ bikeId, action, note, since }) => rpc('velo_set_bike_repair', {
      p_bike: bikeId, p_action: action, p_note: note ?? '', p_since: since ?? null,
    }),
    bikeTransferHistory: bikeId => rpc('velo_bike_transfer_history', { p_bike: bikeId }),
    moveBike(data) {
      const { bikeId, from, to, requestId, expected } = readBikeTransfer(data);
      return rpc('velo_move_bike', { p_bike: bikeId, p_from: from, p_to: to, p_request: requestId, p_expected: expected });
    },
    async booking(id) {
      const client = await connect();
      const row = dataOf(await client.from('velo_bookings').select(bookingColumns()).eq('id', id).maybeSingle());
      if (!row) throw Error('Бронь не найдена.');
      return bookingFromRow(row);
    },
    async bookingGroup(id) { return groupFromRow(await rpc('velo_booking_group', { p_group: id })); },
    async bookingGroupByRequest(key) {
      const group = await rpc('velo_booking_group_by_request', { p_request: key });
      return group ? groupFromRow(group) : null;
    },
    async monthlyGoal() { return (await rpc('velo_monthly_ride_goal')).meters; },
    async setMonthlyGoal(value) {
      return (await rpc('velo_set_monthly_ride_goal', { p_meters: readMonthlyGoalMeters(value) })).meters;
    },
    bookingBikeSwaps: id => rpc('velo_staff_booking_bike_swaps', { p_booking: id }),
    async findStaffBookingsByEmail(value) {
      return (await rpc('velo_staff_booking_email_lookup', { p_email: emailAddress(value) })).map(bookingFromRow);
    },
    swapBookedBike(id, data) {
      const swap = readBikeSwap(data);
      return bookingRpc('velo_swap_booked_bike', { p_booking: id, p_from: swap.from, p_to: swap.to,
        p_start: swap.startsAt, p_end: swap.endsAt, p_request: swap.requestId, p_reason: swap.reason });
    },
    async rideSimulation(id, command) {
      const input = command && readSimulationCommand(command);
      const result = await (await connect()).rpc('velo_ride_simulation', {
        p_booking: id, p_action: input?.action ?? null, p_request: input?.requestId ?? null, p_expected: input?.expected ?? null,
      });
      if (!command && result.error?.code === 'PGRST202') return { supported: false };
      return dataOf(result);
    },
    async mileageHistory(id) {
      const result = await (await connect()).rpc('velo_staff_mileage_history', { p_booking: id });
      if (result.error?.code === 'PGRST202') return { supported: false };
      return { supported: true, ...dataOf(result) };
    },
    correctMileage(id, correction) {
      const { requestId, expected, meters, reason } = readMileageCorrection(correction);
      return rpc('velo_correct_mileage', { p_booking: id, p_request: requestId, p_expected: expected, p_meters: meters, p_reason: reason });
    },
    async bookingReschedule(id, { previousStart, startsAt, save = false }) {
      const result = await (await connect()).rpc('velo_reschedule_booking', {
        p_id: id, p_previous: previousStart, p_start: startsAt, p_save: save,
      });
      if (result.error?.code === 'PGRST202') throw Error('Перенос пока недоступен. Текущая бронь сохранена.');
      const data = dataOf(result);
      return save ? { booking: bookingFromRow(data.booking) } : data;
    },
    async bookingExtension(id, { previousEnd, hours = null, total = null }) {
      const result = await (await connect()).rpc('velo_extend_booking', {
        p_id: id, p_previous: previousEnd, p_hours: hours, p_total: total,
      });
      if (result.error?.code === 'PGRST202') throw Error('Продление пока недоступно. Ваш тариф действует до указанного времени.');
      const data = dataOf(result);
      return hours == null ? data : { booking: bookingFromRow(data.booking) };
    },
    createBooking: (data) => bookingRpc('velo_create_booking', {
      p_station: data.stationId, p_type: data.type, p_hours: data.hours, p_request: data.requestKey,
      p_start: data.startsAt ?? null, p_bike: data.bikeId ?? null, p_immediate: data.startsNow === true,
    }),
    async createBookingGroup(data) {
      const { stationId, type, hours, startsAt, quantity, requestKey } = readBookingGroup(data);
      return groupFromRow(await rpc('velo_create_booking_group', { p_station: stationId, p_type: type, p_hours: hours,
        p_start: startsAt, p_quantity: quantity, p_request: requestKey }));
    },
    bookingAction: (id, action, distanceKm) => bookingRpc('velo_booking_action', {
      p_id: id, p_action: action, p_distance: action === 'return' && distanceKm != null ? String(distanceKm) : null,
    }),
  };
}
