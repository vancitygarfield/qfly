import { demoDispatcher, emailAddress, profileFields, validatePassword } from './credentials.js';
import { routeQuote } from './delivery.js';

const storageKey = 'qfly-demo-v1';
const dispatcher = {
  id: 'dispatcher', role: 'admin', name: 'Диспетчер QFly', ...demoDispatcher, phone: '', address: '',
};

function load() {
  return { users: [], orders: [], session: null, ...JSON.parse(localStorage.getItem(storageKey)) };
}

function save(state) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function publicUser(user) {
  if (!user) return null;
  const { id, role, name, email, phone, address } = user;
  return { id, role, name, email, phone, address };
}

function findUser(state) {
  if (state.session === dispatcher.id) return { ...dispatcher, ...state.dispatcherProfile };
  return state.users.find((user) => user.id === state.session);
}

function requireUser(state) {
  const user = findUser(state);
  if (!user) throw Error('Войдите в кабинет.');
  return user;
}

function ownedOrder(state, id) {
  const user = requireUser(state);
  const order = state.orders.find((entry) => entry.id === id && entry.userId === user.id);
  if (!order) throw Error('Доставка не найдена.');
  return order;
}

function visibleOrder(order) {
  const { pin, ...details } = order;
  return { ...details, pin: order.status === 'arrived' ? pin : null };
}

async function passwordDigest(password, id) {
  const key = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${id}:${password}`));
  return Array.from(new Uint8Array(key), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const demoApi = {
  isDemo: true,

  currentUser() {
    return publicUser(findUser(load()));
  },

  async register(data) {
    const id = crypto.randomUUID();
    const email = emailAddress(data.email);
    const profile = profileFields(data);
    const digest = await passwordDigest(validatePassword(data.password), id);
    const state = load();
    if (state.users.some((user) => user.email === email) || email === dispatcher.email) {
      throw Error('Этот email уже зарегистрирован. Войдите в кабинет.');
    }
    const user = { id, email, digest, role: 'customer', ...profile };
    state.users.push(user);
    state.session = id;
    save(state);
    return publicUser(findUser(state));
  },

  async login({ email: input, password }) {
    const email = emailAddress(input);
    const state = load();
    const user = email === dispatcher.email ? dispatcher : state.users.find((entry) => entry.email === email);
    const valid = user === dispatcher ? password === dispatcher.password :
      user && await passwordDigest(password, user.id) === user.digest;
    if (!valid) throw Error('Неверный email или пароль.');
    state.session = user.id;
    save(state);
    return publicUser(user);
  },

  logout() {
    const state = load();
    state.session = null;
    save(state);
  },

  updateProfile(data) {
    const state = load();
    const user = requireUser(state);
    const updated = profileFields(data);
    Object.assign(user, updated);
    if (user.id === dispatcher.id) state.dispatcherProfile = updated;
    save(state);
    return publicUser(user);
  },

  listOrders() {
    const state = load();
    const user = requireUser(state);
    return state.orders.filter((order) => order.userId === user.id).map(visibleOrder);
  },

  getOrder(id) {
    return visibleOrder(ownedOrder(load(), id));
  },

  createOrder(data) {
    const state = load();
    const user = requireUser(state);
    const quote = routeQuote(data);
    const timestamp = new Date().toISOString();
    const order = {
      ...quote, id: crypto.randomUUID(), userId: user.id, status: 'pending', droneId: null,
      pin: String(1000 + crypto.getRandomValues(new Uint16Array(1))[0] % 9000),
      createdAt: timestamp, updatedAt: timestamp,
    };
    state.orders.unshift(order);
    save(state);
    return visibleOrder(order);
  },

  cancelOrder(id) {
    const state = load();
    const order = ownedOrder(state, id);
    if (order.status !== 'pending') throw Error('Отменить можно только ожидающую доставку.');
    order.status = 'cancelled';
    order.updatedAt = new Date().toISOString();
    save(state);
  },

  confirmOrder(id, pin) {
    const state = load();
    const order = ownedOrder(state, id);
    if (order.status !== 'arrived') throw Error('Посылка ещё не готова к выдаче.');
    if (order.pin !== pin) throw Error('Неверный PIN. Проверьте код в карточке.');
    order.status = 'delivered';
    order.updatedAt = new Date().toISOString();
    save(state);
  },
};
