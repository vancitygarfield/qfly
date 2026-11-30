import { demoApi } from './demo.js';

async function request(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(8_000),
      ...(body === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw Error('Не удалось связаться с сервером. Попробуйте ещё раз.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw Error(data?.error || 'Сервер не смог выполнить запрос. Попробуйте ещё раз.');
  if (!data) throw Error('Сервер вернул неполный ответ. Попробуйте ещё раз.');
  return data;
}

async function timedRequest(path) {
  const sent = Date.now();
  const data = await request(path);
  const clockOffset = Number.isFinite(data.time) ? data.time - (sent + Date.now()) / 2 : 0;
  return { ...data, clockOffset };
}

const orderUrl = (id) => `/api/orders/${encodeURIComponent(id)}`;
const adminOrderUrl = (id, action) => `/api/admin/orders/${encodeURIComponent(id)}/${action}`;
const retryKey = 'qfly-order-request';

function orderRequestKey(data) {
  const payload = JSON.stringify(data);
  const previous = JSON.parse(sessionStorage.getItem(retryKey));
  if (previous?.payload === payload) return previous.key;
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(retryKey, JSON.stringify({ payload, key }));
  return key;
}

const liveApi = {
  isDemo: false,
  currentUser: async () => (await request('/api/session')).user,
  login: async (data) => (await request('/api/login', 'POST', data)).user,
  register: async (data) => (await request('/api/register', 'POST', data)).user,
  logout: () => request('/api/logout', 'POST'),
  updateProfile: (data) => request('/api/profile', 'PATCH', data),
  listOrders: async () => (await request('/api/orders')).orders,
  async getOrder(id) {
    const { order, clockOffset } = await timedRequest(orderUrl(id));
    return { ...order, clockOffset };
  },
  async createOrder(data) {
    const result = await request('/api/orders', 'POST', { ...data, requestKey: orderRequestKey(data) });
    sessionStorage.removeItem(retryKey);
    return result.order;
  },
  cancelOrder: (id) => request(`${orderUrl(id)}/cancel`, 'POST'),
  confirmOrder: (id, pin) => request(`${orderUrl(id)}/confirm`, 'POST', { pin }),
  adminSnapshot: () => timedRequest('/api/admin'),
  publicFleet: () => timedRequest('/api/fleet'),
  assign: (id, droneId) => request(adminOrderUrl(id, 'assign'), 'POST', { droneId }),
  advance: (id, expectedStage) => request(adminOrderUrl(id, 'advance'), 'POST', { expectedStage }),
  adminCancel: (id) => request(adminOrderUrl(id, 'cancel'), 'POST'),
  updateDrone: (id, data) => request(`/api/admin/drones/${encodeURIComponent(id)}`, 'PATCH', data),
};

const mode = document.querySelector('meta[name="qfly-mode"]')?.content;
export const api = mode === 'server' ? liveApi : demoApi;
