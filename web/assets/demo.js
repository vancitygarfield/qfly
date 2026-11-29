import { demoDispatcher, emailAddress, profileFields, validatePassword } from './credentials.js';

const storageKey = 'qfly-demo-v1';
const dispatcher = {
  id: 'dispatcher', role: 'admin', name: 'Диспетчер QFly', ...demoDispatcher, phone: '', address: '',
};

function load() {
  return JSON.parse(localStorage.getItem(storageKey)) ?? { users: [], session: null };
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
    const user = findUser(state);
    if (!user) throw Error('Войдите в кабинет.');
    const updated = profileFields(data);
    Object.assign(user, updated);
    if (user.id === dispatcher.id) state.dispatcherProfile = updated;
    save(state);
    return publicUser(user);
  },
};
