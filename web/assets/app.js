import { layout, home, missing } from './views.js';
import { about, pricing, faq } from './information.js';
import { checkout, bindCheckout } from './checkout.js';

const app = document.querySelector('#app');
const pages = { '/': home, '/about': about, '/pricing': pricing, '/faq': faq, '/order/new': checkout };

function render() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  const page = Object.hasOwn(pages, path) ? pages[path] : missing;
  app.innerHTML = layout(path, page());
  document.title = `${app.querySelector('h1').textContent} · QFly`;
  if (path === '/order/new') bindCheckout(app);
}

function navigate(path) {
  window.history.pushState(null, '', path);
  render();
  window.scrollTo(0, 0);
}

app.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link || link.origin !== window.location.origin || link.target ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(link.pathname + link.search + link.hash);
  app.querySelector('main').focus({ preventScroll: true });
});

window.addEventListener('popstate', render);
render();
