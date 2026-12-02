import { emailAddress, profileFields, validatePassword } from './credentials.js';
import { startSlots } from './rentals.js';

const bookingColumns = 'id,station_id,type_id,bike_id,starts_at,ends_at,hours,total,status,starts_now,picked_up_at,returned_at,distance_meters';

function bookingFromRow(row) {
  return {
    id: row.id, stationId: row.station_id, type: row.type_id, bikeId: row.bike_id,
    startsAt: Number(row.starts_at), endsAt: Number(row.ends_at), hours: row.hours,
    total: row.total, status: row.status, startsNow: row.starts_now,
    pickedUpAt: row.picked_up_at === null ? null : Number(row.picked_up_at),
    returnedAt: row.returned_at === null ? null : Number(row.returned_at),
    distanceMeters: row.distance_meters === null ? null : Number(row.distance_meters),
  };
}

const authErrors = {
  invalid_credentials: 'Неверный email или пароль.',
  email_not_confirmed: 'Подтвердите email по ссылке из письма.',
  user_already_exists: 'Аккаунт с таким email уже существует.',
  over_email_send_rate_limit: 'Достигнут лимит писем. Попробуйте позже.',
  email_address_not_authorized: 'Отправка писем на этот адрес пока недоступна.',
};

function dataOf({ data, error }) {
  if (error) throw Error(authErrors[error.code] ?? error.message ?? 'Не удалось выполнить запрос.');
  return data;
}

export function supabaseApi(config) {
  let connection;
  function connect() {
    connection ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('./supabase-sdk.js', import.meta.url).href;
      script.onload = () => window.supabase?.createClient
        ? resolve(window.supabase.createClient(config.url, config.key))
        : reject(Error('Не удалось загрузить Supabase.'));
      script.onerror = () => { script.remove(); reject(Error('Не удалось загрузить Supabase.')); };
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
  async function bookingRpc(name, params) {
    const result = await rpc(name, params);
    const row = Array.isArray(result) ? result[0] : result;
    if (!row?.id) throw Error('Не удалось получить бронь.');
    return bookingFromRow(row);
  }
  async function bookingList(forStaff) {
    const client = await connect();
    const user = await signedIn(client);
    const bookings = [];
    const pageSize = 200;
    for (let offset = 0; ; offset += pageSize) {
      let query = client.from('velo_bookings').select(bookingColumns);
      if (!forStaff) query = query.eq('user_id', user.id);
      const rows = dataOf(await query.order('starts_at', { ascending: false }).order('id')
        .range(offset, offset + pageSize - 1));
      bookings.push(...rows.map(bookingFromRow));
      if (rows.length < pageSize) return bookings;
    }
  }
  return {
    catalog: () => rpc('velo_catalog'),
    async currentUser() {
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
      const pages = document.querySelector('meta[name="velostation-routing"]')?.content === 'hash';
      const emailRedirectTo = new URL(pages ? location.pathname : '/', location.origin).href;
      const { session, user } = dataOf(await client.auth.signUp({
        email: emailAddress(input.email), password: validatePassword(input.password),
        options: { data: { name }, emailRedirectTo },
      }));
      return session ? account(client, user) : null;
    },
    async logout() {
      dataOf(await (await connect()).auth.signOut({ scope: 'local' }));
    },
    async updateProfile(input) {
      const client = await connect();
      const user = await signedIn(client);
      dataOf(await client.from('velo_profiles').upsert({ user_id: user.id, ...profileFields(input) }));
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
    availability: (start, hours = 1, bikeId) => rpc('velo_availability', {
      p_start: start ?? startSlots(hours)[0] ?? null, p_hours: hours, p_bike: bikeId ?? null, p_immediate: false,
    }),
    bikeTariffs: (bikeId) => rpc('velo_availability', { p_start: null, p_hours: null, p_bike: bikeId, p_immediate: true }),
    bookings: () => bookingList(false),
    staffBookings: () => bookingList(true),
    async booking(id) {
      const client = await connect();
      const row = dataOf(await client.from('velo_bookings').select(bookingColumns).eq('id', id).maybeSingle());
      if (!row) throw Error('Бронь не найдена.');
      return bookingFromRow(row);
    },
    createBooking: (data) => bookingRpc('velo_create_booking', {
      p_station: data.stationId, p_type: data.type, p_hours: data.hours, p_request: data.requestKey,
      p_start: data.startsAt ?? null, p_bike: data.bikeId ?? null, p_immediate: data.startsNow === true,
    }),
    bookingAction: (id, action, distanceKm) => bookingRpc('velo_booking_action', {
      p_id: id, p_action: action, p_distance: action === 'return' && distanceKm != null ? String(distanceKm) : null,
    }),
  };
}
