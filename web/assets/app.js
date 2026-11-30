import { layout, home, missing, escapeHtml } from './views.js';
import { about, pricing, faq } from './information.js';
import { checkout, bindCheckout, readOrderForm, clearDraft } from './checkout.js';
import { accountNavigation, authPage, dashboard, profile } from './account.js';
import { tracking } from './orders.js';
import { adminView, droneView } from './admin.js';
import { api } from './api.js';
import { mountCityMaps } from './city-map.js';
import { demoStorageKey } from './demo.js';

const app = document.querySelector('#app');
const pages = { '/': home, '/about': about, '/pricing': pricing, '/faq': faq };
const hashRoutes = document.querySelector('meta[name="qfly-routing"]')?.content === 'hash';
let renderId = 0;
let trackedOrder = null;
let cleanupMaps = () => {};

function routeUrl() {
  if (!hashRoutes) return new URL(window.location.href);
  const hash = window.location.hash;
  const path = /^#\/(?![\/\\])/.test(hash) ? hash.slice(1) : '/';
  return new URL(path, window.location.origin);
}

function nextPage() {
  return routeUrl().searchParams.get('next') === '/order/new' ? '/order/new' : '';
}

async function render({ focus = false, notice = '', orderSnapshot } = {}) {
  const pending = ++renderId;
  const path = routeUrl().pathname.replace(/\/$/, '') || '/';
  const orderId = /^\/order\/([a-z0-9-]{1,64})$/i.exec(path)?.[1];
  const droneId = /^\/admin\/drones\/([a-z0-9-]{1,64})$/i.exec(path)?.[1];
  let content;
  let user;
  let order;
  try {
    user = await api.currentUser();
    if (pending !== renderId) return;
    if (path === '/auth/login' || path === '/auth/register') {
      if (user) return navigate(nextPage() || (user.role === 'admin' ? '/admin' : '/dashboard'), { replace: true });
      content = authPage(path.endsWith('/register'), nextPage(), api.isDemo, notice);
    } else if (path === '/admin' || droneId) {
      if (!user) return navigate('/auth/login', { replace: true });
      if (user.role !== 'admin') return navigate('/dashboard', { replace: true });
      const snapshot = await api.adminSnapshot();
      content = droneId
        ? droneView(snapshot.drones.find((drone) => drone.id === droneId), snapshot.orders, notice, snapshot.clockOffset)
        : adminView(snapshot, accountNavigation(user, '/admin'));
    } else if (path === '/dashboard' || path === '/profile' || (orderId && orderId !== 'new')) {
      if (!user) return navigate('/auth/login', { replace: true });
      if (path === '/profile') content = profile(user, notice);
      else if (orderId) {
        order = orderSnapshot?.id === orderId && orderSnapshot.userId === user.id
          ? orderSnapshot : await api.getOrder(orderId);
        content = tracking(order);
      }
      else content = dashboard(user, await api.listOrders());
    } else if (path === '/order/new') {
      content = checkout(user);
    } else {
      content = Object.hasOwn(pages, path) ? pages[path]() : missing();
    }
  } catch (error) {
    content = `<section class="panel"><h1>Не удалось открыть страницу</h1><p class="form-message">${escapeHtml(error.message)}</p><button class="button button-primary" data-retry>Повторить</button></section>`;
  }
  if (pending !== renderId) return;
  trackedOrder = order && !['arrived', 'delivered', 'cancelled'].includes(order.status) ? order : null;
  cleanupMaps();
  app.innerHTML = layout(path, content, user);
  if (hashRoutes) {
    for (const link of app.querySelectorAll('a[href^="/"]:not([href^="//"])')) {
      link.setAttribute('href', `#${link.getAttribute('href')}`);
    }
  }
  cleanupMaps = mountCityMaps(app);
  document.title = `${app.querySelector('h1').textContent} · QFly`;
  if (path === '/order/new') bindCheckout(app);
  if (focus) app.querySelector('main').focus({ preventScroll: true });
}

function navigate(path, { replace = false, notice } = {}) {
  window.history[replace ? 'replaceState' : 'pushState'](null, '', hashRoutes ? `#${path}` : path);
  window.scrollTo(0, 0);
  return render({ focus: true, notice });
}

app.addEventListener('click', (event) => {
  if (event.target.closest('[data-retry]')) return render();
  const link = event.target.closest('a');
  if (!link || link.origin !== window.location.origin || link.target ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (hashRoutes && !link.getAttribute('href')?.startsWith('#/')) return;
  event.preventDefault();
  navigate(hashRoutes ? link.hash.slice(1) : link.pathname + link.search + link.hash);
});

const actions = {
  async login(data) {
    const user = await api.login(data);
    return nextPage() || (user.role === 'admin' ? '/admin' : '/dashboard');
  },
  async register(data) {
    await api.register(data);
    return nextPage() || '/dashboard';
  },
  async logout() {
    await api.logout();
    return '/';
  },
  async profile(data) {
    await api.updateProfile(data);
    return { notice: 'Профиль сохранён.' };
  },
  async createOrder(_data, form) {
    const order = await api.createOrder(readOrderForm(form));
    clearDraft();
    return `/order/${encodeURIComponent(order.id)}`;
  },
  async cancelOrder(data) {
    await api.cancelOrder(data.orderId);
  },
  async confirmOrder(data) {
    await api.confirmOrder(data.orderId, data.pin);
  },
  async assign(data) {
    await api.assign(data.orderId, data.droneId);
  },
  async advance(data) {
    await api.advance(data.orderId, data.expectedStage);
  },
  async adminCancel(data) {
    await api.adminCancel(data.orderId);
  },
  async updateDrone(data) {
    await api.updateDrone(data.droneId, data);
    return { notice: 'Параметры сохранены.' };
  },
};

app.addEventListener('submit', async (event) => {
  const form = event.target;
  const action = form.dataset.action;
  if (!action) return;
  event.preventDefault();
  if (!Object.hasOwn(actions, action) || form.dataset.busy) return;
  const button = form.querySelector('button[type=submit]');
  const message = form.querySelector('.form-message');
  const data = Object.fromEntries(new FormData(form));
  form.dataset.busy = 'true';
  if (button) button.disabled = true;
  if (message) message.textContent = '';
  const before = renderId;
  try {
    const result = await actions[action](data, form);
    if (before === renderId) {
      if (typeof result === 'string') await navigate(result);
      else await render(result);
    }
  } catch (error) {
    if (message) {
      message.classList.remove('success');
      message.textContent = error.message;
    }
  } finally {
    delete form.dataset.busy;
    if (button) button.disabled = false;
    if (form.id === 'checkout' && form.isConnected) form.dispatchEvent(new Event('input'));
  }
});

window.addEventListener(hashRoutes ? 'hashchange' : 'popstate', () => render());
render();

let polling = false;
async function refreshTracking() {
  const order = trackedOrder;
  if (!order || polling || routeUrl().pathname.replace(/\/$/, '') !== `/order/${order.id}` ||
      app.querySelector('form[data-busy]')) return;
  polling = true;
  const before = renderId;
  const status = app.querySelector('[data-tracking-status]');
  try {
    const updated = await api.getOrder(order.id);
    if (before !== renderId || app.querySelector('form[data-busy]')) return;
    if (updated.updatedAt !== order.updatedAt || updated.status !== order.status || updated.droneId !== order.droneId) {
      await render({ orderSnapshot: updated });
    } else if (status) status.textContent = '';
  } catch {
    if (status && before === renderId) status.textContent = 'Не удалось обновить статус. Повторяем запрос.';
  } finally {
    polling = false;
  }
}

if (api.isDemo) {
  window.addEventListener('storage', (event) => {
    if (event.key === demoStorageKey) void refreshTracking();
  });
} else {
  window.setInterval(() => { if (!document.hidden) void refreshTracking(); }, 1_400);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshTracking(); });
