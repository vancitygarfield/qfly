import { layout, home, missing, escapeHtml } from './views.js';
import { about, pricing, faq } from './information.js';
import { checkout, bindCheckout } from './checkout.js';
import { authPage, dashboard, profile } from './account.js';
import { demoApi as api } from './demo.js';

const app = document.querySelector('#app');
const pages = { '/': home, '/about': about, '/pricing': pricing, '/faq': faq };
let renderId = 0;

function nextPage() {
  return new URLSearchParams(window.location.search).get('next') === '/order/new' ? '/order/new' : '';
}

async function render({ focus = false, notice = '' } = {}) {
  const pending = ++renderId;
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  let content;
  let user;
  try {
    user = await api.currentUser();
    if (pending !== renderId) return;
    if (path === '/auth/login' || path === '/auth/register') {
      if (user) return navigate(nextPage() || (user.role === 'admin' ? '/admin' : '/dashboard'), { replace: true });
      content = authPage(path.endsWith('/register'), nextPage(), api.isDemo, notice);
    } else if (path === '/dashboard' || path === '/profile' || path === '/admin') {
      if (!user) return navigate('/auth/login', { replace: true });
      content = path === '/profile' ? profile(user, notice) : dashboard(user);
    } else if (path === '/order/new') {
      content = checkout();
    } else {
      content = Object.hasOwn(pages, path) ? pages[path]() : missing();
    }
  } catch (error) {
    content = `<section class="panel"><h1>Не удалось открыть страницу</h1><p class="form-message">${escapeHtml(error.message)}</p><button class="button button-primary" data-retry>Повторить</button></section>`;
  }
  if (pending !== renderId) return;
  app.innerHTML = layout(path, content, user);
  document.title = `${app.querySelector('h1').textContent} · QFly`;
  if (path === '/order/new') bindCheckout(app);
  if (focus) app.querySelector('main').focus({ preventScroll: true });
}

function navigate(path, { replace = false, notice } = {}) {
  window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
  window.scrollTo(0, 0);
  return render({ focus: true, notice });
}

app.addEventListener('click', (event) => {
  if (event.target.closest('[data-retry]')) return render();
  const link = event.target.closest('a');
  if (!link || link.origin !== window.location.origin || link.target ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.pathname + link.search + link.hash);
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
    return render({ notice: 'Профиль сохранён.' });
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
    const next = await actions[action](data, form);
    if (next && before === renderId) await navigate(next);
  } catch (error) {
    if (message) {
      message.classList.remove('success');
      message.textContent = error.message;
    }
  } finally {
    delete form.dataset.busy;
    if (button) button.disabled = false;
  }
});

window.addEventListener('popstate', () => render());
render();
