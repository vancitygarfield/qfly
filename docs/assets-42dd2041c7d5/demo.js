import { demoDispatcher, emailAddress, profileFields, validatePassword } from './credentials.js';
import { routeQuote } from './delivery.js';
import { advanceFlight, assignDrone, canAssign, cancelDelivery, configureDrone, confirmDelivery, initialFleet, openOrder, sharedFleet } from './flight.js';

export const demoStorageKey = 'qfly-demo-v1';
const tabSessionKey = 'qfly-demo-session';
const dispatcher = {
  id: 'dispatcher', role: 'admin', name: 'Диспетчер QFly', ...demoDispatcher, phone: '', address: '',
};

function load() {
  const state = { users: [], orders: [], ...JSON.parse(localStorage.getItem(demoStorageKey)) };
  if (sessionStorage.getItem(tabSessionKey) === null) sessionStorage.setItem(tabSessionKey, state.session ?? '');
  delete state.session;
  state.drones ??= initialFleet();
  return state;
}

function save(state) {
  localStorage.setItem(demoStorageKey, JSON.stringify(state));
}

function publicUser(user) {
  if (!user) return null;
  const { id, role, name, email, phone, address } = user;
  return { id, role, name, email, phone, address };
}

function findUser(state) {
  const session = sessionStorage.getItem(tabSessionKey);
  if (session === dispatcher.id) return { ...dispatcher, ...state.dispatcherProfile };
  return state.users.find((user) => user.id === session);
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

function findDrone(state, id) {
  return state.drones.find((drone) => drone.id === id);
}

function adminState() {
  const state = load();
  if (requireUser(state).role !== 'admin') throw Error('Доступно только диспетчеру.');
  return state;
}

function dispatchOrder(state, id) {
  const order = state.orders.find((entry) => entry.id === id);
  if (!order) throw Error('Доставка не найдена.');
  return order;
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
    save(state);
    sessionStorage.setItem(tabSessionKey, id);
    return publicUser(findUser(state));
  },

  async login({ email: input, password }) {
    const email = emailAddress(input);
    const state = load();
    const user = email === dispatcher.email ? dispatcher : state.users.find((entry) => entry.email === email);
    const valid = user === dispatcher ? password === dispatcher.password :
      user && await passwordDigest(password, user.id) === user.digest;
    if (!valid) throw Error('Неверный email или пароль.');
    sessionStorage.setItem(tabSessionKey, user.id);
    return publicUser(user);
  },

  logout() {
    sessionStorage.setItem(tabSessionKey, '');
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
    return state.orders.filter((order) => order.userId === user.id).map((order) => openOrder(order));
  },

  getOrder(id) {
    const state = load();
    const order = ownedOrder(state, id);
    return openOrder(order, findDrone(state, order.droneId));
  },

  createOrder(data) {
    const state = load();
    const user = requireUser(state);
    const quote = routeQuote(data);
    if (!state.drones.some((drone) => canAssign(drone, quote))) throw Error('Нет свободного борта. Попробуйте позже.');
    const timestamp = new Date().toISOString();
    const order = {
      ...quote, id: crypto.randomUUID(), userId: user.id, status: 'pending', droneId: null,
      pin: String(1000 + crypto.getRandomValues(new Uint16Array(1))[0] % 9000),
      createdAt: timestamp, updatedAt: timestamp,
    };
    state.orders.unshift(order);
    save(state);
    return openOrder(order);
  },

  cancelOrder(id) {
    const state = load();
    const order = ownedOrder(state, id);
    cancelDelivery(order, findDrone(state, order.droneId));
    save(state);
  },

  confirmOrder(id, pin) {
    const state = load();
    const order = ownedOrder(state, id);
    confirmDelivery(order, findDrone(state, order.droneId), pin);
    save(state);
  },

  adminSnapshot() {
    const { orders, drones } = adminState();
    return { orders: orders.map((order) => ({ ...order, pin: undefined })), drones };
  },

  publicFleet() {
    const { orders, drones } = load();
    return { time: Date.now(), flights: sharedFleet(orders, drones) };
  },

  assign(orderId, droneId) {
    const state = adminState();
    const order = dispatchOrder(state, orderId);
    assignDrone(order, findDrone(state, order.droneId), findDrone(state, droneId));
    save(state);
  },

  advance(orderId, expectedStage) {
    const state = adminState();
    const order = dispatchOrder(state, orderId);
    advanceFlight(order, findDrone(state, order.droneId), expectedStage);
    save(state);
  },

  adminCancel(orderId) {
    const state = adminState();
    const order = dispatchOrder(state, orderId);
    cancelDelivery(order, findDrone(state, order.droneId));
    save(state);
  },

  updateDrone(droneId, data) {
    const state = adminState();
    configureDrone(findDrone(state, droneId), data);
    save(state);
  },
};
