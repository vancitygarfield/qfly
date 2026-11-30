import { limits, tariff } from './delivery.js';

const navigation = [
  ['/about', 'О сервисе'],
  ['/pricing', 'Тарифы'],
];

const icons = {
  arrow: '<path d="m9 18 6-6-6-6"/>',
  crosshair: '<circle cx="12" cy="12" r="8"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v5m0-8h.01"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
  navigation: '<path d="m3 11 19-9-9 19-2-8-8-2z"/>',
  package: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zm0 0 9 4.5 9-4.5M12 12v9m-4.5-15.75 9 4.5"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  plane: '<path d="M2 22h20M6 16l-3-4 2-1 4 2 5-2-4-7 2-1 6 6 3-1c3-1 4 3 1 4l-13 5z"/>',
  route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h8c4 0 4-6 0-6H8c-4 0-4-6 0-6h8"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/>',
  wallet: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h3"/>',
  weight: '<path d="M6 8h12l3 12H3L6 8z"/><circle cx="12" cy="5" r="3"/>',
};

export function icon(name, className = '') {
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function layout(path, content, user) {
  const brand = '<a class="brand" href="/" aria-label="QFly, на главную"><span class="brand-mark">Q</span><span>Q\'FLY</span></a>';
  const links = navigation.map(([href, name], index) =>
    `<a href="${href}" ${path === href ? 'aria-current="page"' : ''}>${icon(index ? 'wallet' : 'info')}${name}</a>`).join('');
  const account = user
    ? `<a href="${user.role === 'admin' ? '/admin' : '/dashboard'}">${user.role === 'admin' ? 'Диспетчерская' : 'Мои заказы'}</a>
      <a class="header-profile" href="/profile">Профиль</a><a class="button button-primary" href="/order/new">Создать заказ</a>`
    : '<a href="/auth/login">Войти</a><a class="button button-light" href="/auth/register">Регистрация</a>';
  return `
    <header class="topbar${path === '/' ? ' is-home' : ''}">
      <div class="container header-inner">
        ${brand}
        <nav class="navigation" aria-label="Основная навигация">${links}</nav>
        <div class="header-account">${account}</div>
      </div>
    </header>
    <main id="main" class="main" data-page="${escapeHtml(path)}" tabindex="-1">${content}</main>
    <footer class="footer"><div class="container footer-row">${brand}<a href="/faq">Вопросы и ответы</a><span>© ${new Date().getFullYear()} Q'FLY LOGISTICS. Астана, Казахстан.</span></div></footer>`;
}

const metrics = [
  [`до ${limits.weight}`, 'кг', 'Вес посылки', 'weight'],
  [`до ${limits.distance}`, 'км', 'Длина маршрута', 'pin'],
  [tariff.base, '₸', 'Базовая ставка', 'wallet'],
];

const deliverySteps = [
  ['pin', 'Оформление', 'Укажите площадки и вес посылки.'],
  ['route', 'Назначение борта', 'Диспетчер подберёт дрон для вашего маршрута.'],
  ['plane', 'Полёт', 'Следите за перемещением борта в личном кабинете.'],
  ['package', 'Получение', 'Подтвердите выдачу посылки по PIN.'],
];

const heroImage = new URL('./astana-drone.webp', import.meta.url).href;

export function home() {
  return `
    <section class="hero">
      <div class="container hero-inner">
        <div class="hero-copy">
          <p class="eyebrow hero-location">${icon('pin')} Астана, Казахстан</p>
          <h1>Доставка<br><span>без пробок</span></h1>
          <p class="lead">Отправляйте посылки дроном между площадками Астаны и следите за полётом на карте.</p>
          <div class="action-row">
            <a class="button button-primary" href="/order/new">Оформить доставку ${icon('arrow')}</a>
            <a class="button button-outline" href="/about">${icon('map')} Карта флота</a>
          </div>
        </div>
        <div class="hero-visual">
          <img class="hero-image" src="${escapeHtml(heroImage)}" width="1448" height="1086" fetchpriority="high" alt="Дрон с посылкой над вечерней Астаной и Байтереком">
          <div class="radar" aria-hidden="true">
            <span class="radar-ring"></span>
            <span class="radar-ring radar-ring-middle"></span>
            <span class="radar-ring radar-ring-inner"></span>
            <span class="radar-axis"></span>
          </div>
        </div>
      </div>
    </section>
    <section class="container metric-strip home-metrics" aria-label="Условия доставки">
      ${metrics.map(([value, unit, label, glyph]) => `<div><span class="home-metric-icon">${icon(glyph)}</span><strong>${value} <small>${unit}</small></strong><span class="home-metric-label">${label}</span></div>`).join('')}
    </section>
    <section class="process">
      <div class="container">
        <h2>Как это работает</h2>
        <ol class="process-steps">
          ${deliverySteps.map(([glyph, title, text]) => `<li><span class="step-icon">${icon(glyph)}</span><h3>${title}</h3><p>${text}</p></li>`).join('')}
        </ol>
      </div>
    </section>
    <section class="container home-cta">
      <h2>Готовы отправить посылку?</h2>
      <a href="/order/new" class="button button-light">Рассчитать доставку ${icon('arrow')}</a>
    </section>`;
}

export function missing() {
  return `<section class="page-intro"><p class="eyebrow">404</p><h1>Страница не найдена</h1><p class="lead">Проверьте адрес или вернитесь на главную.</p><a class="button button-primary" href="/">На главную</a></section>`;
}
