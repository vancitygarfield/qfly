import { brand, catalogDemo, money, openingHours, stations, types } from './rentals.js';

const icons = {
  heart: '<path d="M20.8 4.9a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8Z"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  route: '<circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="6" r="2.5"/><path d="M7.5 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8.5"/>',
  bike: '<circle cx="5.3" cy="17.5" r="3.5"/><circle cx="18.7" cy="17.5" r="3.5"/><path d="m5.3 17.5 4-8h4l5.4 8m-13.4 0h8l-4-8m4-3h3l2 3m-10 0-1-2h-2"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-11 5 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="7" r="3.5"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
const wordmark = `<a class="wordmark" href="/" aria-label="${brand}, главная"><span class="brand-icon">${icon('bike')}</span><span>${brand}</span></a>`;
const nav = [['/stations', 'Станции'], ['/routes', 'Маршруты'], ['/pricing', 'Тарифы'], ['/faq', 'Вопросы']];
const imageUrl = escapeHtml(new URL('./astana-cycling.webp', import.meta.url).href);

export function layout(path, content, user) {
  const cabinet = user?.role === 'admin' ? '/staff' : user ? '/account' : '/auth/login';
  return `
    <header class="topbar"><div class="container topbar-inner">
      ${wordmark}
      <nav class="topnav" aria-label="Основная навигация">${nav.map(([url, label]) =>
        `<a href="${url}" ${path === url ? 'aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
      <div class="nav-actions">
        <a class="cabinet-link" href="${cabinet}">${icon('user')} <span>${user ? 'Кабинет' : 'Войти'}</span></a>
        <a class="button button-dark nav-book" href="/booking/new" aria-label="Сканировать QR">
          <span class="nav-book-wide">Сканировать QR</span><span class="nav-book-compact" aria-hidden="true">QR</span>
        </a>
      </div>
    </div></header>
    <main id="main" data-page="${escapeHtml(path)}" tabindex="-1">${content}</main>
    <footer class="footer"><div class="container footer-inner">
      ${wordmark}<a href="/stations">Станции Астаны</a>${catalogDemo ? '<span>Демонстрационный парк</span>' : ''}
    </div></footer>`;
}

export function bikeCards() {
  return `<div class="bike-grid">${Object.entries(types).map(([id, type]) => `
    <article class="card bike-card" data-bike-type="${id}" data-scroll-reveal>
      <span class="feature-icon">${icon(type.icon)}</span>
      <div class="bike-card-copy"><h3>${escapeHtml(type.name)}</h3><p>${escapeHtml(type.description)}</p></div>
      <div class="bike-rate"><strong>${money(type.price)}</strong><span> за час</span></div>
      <a class="button button-outline" href="/booking/new?type=${id}">Выбрать</a>
    </article>`).join('')}</div>`;
}

export function home() {
  const rates = Object.values(types).map(({ price }) => price);
  return `
    <section class="container hero">
      <div class="hero-copy">
        <p class="eyebrow">${icon('pin')} Велопрокат в Астане</p>
        <h1>Город ближе <span>на велосипеде.</span></h1>
        <p class="lead">Выберите велосипед и станцию. Забронируйте время для поездки по паркам, набережной или по делам.</p>
        <div class="actions"><a class="button button-primary" href="/booking/new">Сканировать QR</a>
          <a class="button button-outline" href="/stations">${icon('map')} Карта станций</a></div>
      </div>
      <div class="hero-art">
        <img src="${imageUrl}" alt="Велосипедист на зелёной дорожке в Астане, вдалеке Байтерек" width="1448" height="1086" fetchpriority="high">
      </div>
    </section>
    <section class="container home-points" aria-label="Условия проката" data-scroll-reveal>
      <div>${icon('map')}<span><strong>${stations.length}</strong><small>Станций в Астане</small></span></div>
      <div>${icon('clock')}<span><strong>${openingHours}</strong><small>Ежедневно, по времени Астаны</small></span></div>
      ${rates.length ? `<div>${icon('bike')}<span><strong>От ${money(Math.min(...rates))}</strong><small>За час проката</small></span></div>` : ''}
    </section>
    ${rates.length ? `<section class="container section bike-section">
      <div class="section-title"><h2>Выберите велосипед</h2></div>
      ${bikeCards()}
    </section>` : ''}
    <section class="container home-stations" data-scroll-reveal>
      <div><h2>Начните поездку рядом</h2><p>Выберите станцию или найдите маршрут для прогулки.</p></div>
      <div class="actions">
        <a class="button button-primary" href="/routes">${icon('route')} Веломаршруты</a>
        <a class="button button-outline" href="/stations">${icon('map')} Станции</a>
      </div>
    </section>`;
}

export function intro(title, description) {
  return `<header class="page-intro"><h1>${title}</h1><p class="lead">${description}</p></header>`;
}
export function missing() {
  return `<section class="container page">${intro('Страница не найдена', 'Проверьте адрес или вернитесь на главную.')}
    <a class="button button-primary" href="/">На главную</a></section>`;
}
