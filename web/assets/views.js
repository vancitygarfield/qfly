import { brand, catalogDemo, money, openingHours, rentalDurations, stations, types } from './rentals.js';
import { heroPhotoFile, heroPhotoSizes, heroPhotoSources } from './hero-photo.js';

const icons = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M5 16v4h14v-4"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M5 15v5h14v-5"/>',
  filters: '<path d="M3 6h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="17" r="2"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
  scan: '<path d="M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4"/><path d="M7 7h3v3H7zm7 0h3v3h-3zM7 14h3v3H7zm7 0h3v3m-3 0v-1"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  tool: '<path d="M14.7 6.8a5.2 5.2 0 0 0-6.4 6.5l-5 5a2.2 2.2 0 0 0 3.1 3.1l5-5a5.2 5.2 0 0 0 6.5-6.4l-3 2.9-2.9-2.9z" transform="translate(1 -2)"/>',
  overview: '<rect x="3" y="3" width="8" height="10" rx="2"/><rect x="15" y="3" width="6" height="6" rx="2"/><rect x="3" y="17" width="8" height="4" rx="1"/><rect x="15" y="13" width="6" height="8" rx="2"/>',
  cube: '<path d="m12 2 8.7 5v10L12 22l-8.7-5V7zM12 12l8.7-5M12 12 3.3 7M12 12v10"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  screen: '<rect x="4" y="4" width="16" height="12" rx="2"/><path d="M12 16v4m-4 0h8"/>',
  moon: '<path d="M20.8 14.5A8.9 8.9 0 0 1 9.5 3.2a9 9 0 1 0 11.3 11.3Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 6-2 7-2 9h16c0-2-2-3-2-9m-8 12a2 2 0 0 0 4 0"/>',
  print: '<path d="M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7zM16.5 11h1"/>',
  chart: '<path d="M3 3v17h18M7 16v-4m5 4V7m5 9V9"/>',
  refresh: '<path d="M20 10a8 8 0 1 0-1 7M20 4v6h-6"/>',
  history: '<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2"/>',
  alert: '<path d="m10.4 4.7-8 13.7A1.7 1.7 0 0 0 4 21h16a1.7 1.7 0 0 0 1.5-2.6l-8-13.7a1.8 1.8 0 0 0-3.1 0ZM12 9v4m0 3.6v.4"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
  exit: '<path d="M9 4H4v16h5m5-13 5 5-5 5m-6-5h11"/>',
  heart: '<path d="M20.8 4.9a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8Z"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  route: '<circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="6" r="2.5"/><path d="M7.5 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8.5"/>',
  bike: '<circle cx="5.3" cy="17.5" r="3.5"/><circle cx="18.7" cy="17.5" r="3.5"/><path d="m5.3 17.5 4-8h4l5.4 8m-13.4 0h8l-4-8m4-3h3l2 3m-10 0-1-2h-2"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-11 5 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  wallet: '<path d="M20 8V5H6a2 2 0 0 0 0 4h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7m17 5h-5a2 2 0 0 0 0 4h5"/><path d="M17 14h.01"/>',
  user: '<circle cx="12" cy="7" r="3.5"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}
const wordmark = `<a class="wordmark" href="/" aria-label="${brand}, главная"><span class="brand-icon">${icon('bike')}</span><span>${brand}</span></a>`;
const skipToMain = '<a class="skip-to-main" href="#main" data-skip-main>К содержимому</a>';
const themeToggle = () => `<button class="theme-toggle" type="button" data-theme-toggle aria-label="Тёмная тема" title="Тёмная тема" aria-pressed="false">${icon('moon')}</button>`;
const nav = [['/stations', 'Станции'], ['/routes', 'Маршруты'], ['/pricing', 'Тарифы'], ['/faq', 'Вопросы']];
const imageUrl = escapeHtml(new URL(heroPhotoFile, import.meta.url).href);
const heroSourceSet = escapeHtml(heroPhotoSources(new URL('./', import.meta.url).href));
const bikeImages = new Map([
  ['city', new URL('./bicycle-city.webp', import.meta.url).href],
  ['electric', new URL('./bicycle-electric.webp', import.meta.url).href],
]);

export const bikePhotoUrl = id => bikeImages.get(id);

export function bikeIllustration(id, loading = 'lazy') {
  const src = bikePhotoUrl(id);
  return src ? `<img src="${escapeHtml(src)}" alt="" width="960" height="640" loading="${loading}" decoding="async">` : '';
}

export function bikeInspectButton(id) {
  return bikeImages.has(id) ? `<button class="bike-3d-trigger" type="button" data-bike-inspect="${id}" aria-haspopup="dialog"
    aria-label="Осмотреть в 3D · ${escapeHtml(types[id]?.name)}">${icon('cube')} 3D</button>` : '';
}

export function bikeCompareButton() {
  return types.city && types.electric ? `<button class="button button-outline bike-compare-trigger" type="button" data-bike-compare aria-haspopup="dialog">${icon('overview')} Сравнить модели</button>` : '';
}

export function bikeStudioPoster(id) {
  const src = new URL('./studio-bike-' + id + '.webp', import.meta.url).href;
  return bikeImages.has(id) ? `<img src="${escapeHtml(src)}" alt="" width="880" height="560" fetchpriority="low" decoding="async">` : '';
}

export function layout(path, content, user, staffSection, rideShortcut) {
  if (user?.role === 'admin' && (path.startsWith('/staff') || path === '/profile' || /^\/booking\/[a-f0-9-]{36}$/.test(path))) {
    const tabs = [['/staff', 'overview', 'Обзор смены', 'Обзор'], ['/staff/bikes', 'bike', 'Велосипеды'], ['/staff/history', 'history', 'История аренды', 'История'], ['/staff/stats', 'chart', 'Статистика']];
    return `${skipToMain}<header class="ops-header"><div class="container ops-header-inner">
      ${wordmark}<nav class="ops-nav" aria-label="Панель сотрудника">${tabs.map(([url, symbol, title, compact]) =>
        `<a href="${url}" aria-label="${title}" ${url === path ? 'aria-current="page"' : url === staffSection ? 'aria-current="location"' : ''}>${icon(symbol)}${compact ? `<span class="ops-tab-full">${title}</span><span class="ops-tab-short">${compact}</span>` : title}</a>`).join('')}</nav>
      <div class="ops-user">${themeToggle()}<a href="/profile" aria-label="${user.name ? escapeHtml(user.name) + ', профиль сотрудника' : 'Профиль сотрудника'}" ${path === '/profile' ? 'aria-current="page"' : ''}>${icon('user')}<span>${escapeHtml(user.name || 'Профиль')}</span></a>
      <form data-action="logout"><button type="submit" aria-label="Выйти из аккаунта" title="Выйти">${icon('exit')}</button><p class="form-message" role="status"></p></form></div>
    </div></header><main class="ops-main" id="main" data-page="${escapeHtml(path)}" tabindex="-1">${content}</main>`;
  }
  const cabinet = user?.role === 'admin' ? '/staff' : user ? '/account' : '/auth/login';
  return `${skipToMain}
    <header class="topbar"><div class="container topbar-inner">
      ${wordmark}
      <nav class="topnav" aria-label="Основная навигация">${nav.map(([url, label]) =>
        `<a href="${url}" ${path === url ? 'aria-current="page"' : path.startsWith(url + '/') ? 'aria-current="location"' : ''}>${label}</a>`).join('')}</nav>
      <div class="nav-actions">
        ${themeToggle()}
        <a class="cabinet-link" href="${cabinet}" aria-label="${user ? 'Кабинет' : 'Войти'}">${icon('user')} <span>${user ? 'Кабинет' : 'Войти'}</span></a>
        <a class="button button-dark nav-book" href="/booking/new" aria-label="Сканировать QR">
          ${icon('scan')}<span class="nav-book-wide">Сканировать QR</span><span class="nav-book-compact" aria-hidden="true">QR</span>
        </a>
      </div>
    </div></header>
    ${rideShortcut ? `<aside class="ride-shortcut" data-ride-shortcut aria-label="Текущий прокат" hidden>
      <div class="container ride-shortcut-inner">
        <span class="ride-shortcut-icon" data-shortcut-bike>${icon('bike')}</span>
        <span class="ride-shortcut-icon" data-shortcut-calendar hidden>${icon('calendar')}</span>
        <div class="ride-shortcut-copy"><strong data-ride-shortcut-title role="status"></strong>
          <small><span data-ride-shortcut-station hidden></span><time data-ride-shortcut-time></time><span data-ride-shortcut-stale hidden> · Статус не обновлён</span></small></div>
        <a class="button button-primary"><span></span>${icon('arrow')}</a>
      </div>
    </aside>` : ''}
    <main id="main" data-page="${escapeHtml(path)}" tabindex="-1">${content}</main>
    <footer class="footer"><div class="container footer-inner">
      ${wordmark}<a href="/stations">Станции Астаны</a>
      <button type="button" class="footer-install" data-app-install hidden>${icon('download')} Установить приложение</button>
      ${catalogDemo ? '<span>Демонстрационный парк</span>' : ''}
    </div></footer>
    <dialog class="rental-dialog install-guide" aria-labelledby="install-guide-title" data-install-guide>
      <header><span class="feature-icon">${icon('download')}</span><div><h2 id="install-guide-title">Велостанция на главном экране</h2></div></header>
      <p data-install-directions></p><button type="button" class="button button-dark" autofocus>Готово</button>
    </dialog>`;
}

export function bikeBookingPath(id, hours, quantity) {
  const params = new URLSearchParams({ type: id });
  if (hours != null) params.set('hours', hours);
  if (quantity != null) params.set('quantity', quantity);
  return '/booking/new?' + params;
}

export function bikeCardRate(type, hours, quantity = 1) {
  const perBike = type.price * (hours ?? 1);
  return {
    amount: money(perBike * quantity),
    duration: hours == null ? ' / час' : quantity > 1 ? ` за ${quantity} велосипеда · ${hours} ч` : ' за ' + hours + ' ч',
    unit: quantity > 1 ? money(perBike) + ' за велосипед' : '',
  };
}

export function bikeCards(hours, quantity) {
  const heading = hours == null ? 'h3' : 'h2';
  return `<div class="bike-grid">${Object.entries(types).map(([id, type]) => {
    const { amount, duration, unit } = bikeCardRate(type, hours, quantity);
    return `
    <article class="card bike-card" data-bike-type="${escapeHtml(id)}" data-scroll-reveal>
      <div class="bike-visual">${bikeStudioPoster(id) || icon(type.icon)}${bikeInspectButton(id)}</div>
      <div class="bike-card-copy"><${heading}>${escapeHtml(type.name)}</${heading}><p>${escapeHtml(type.description)}</p></div>
      <div class="bike-card-footer"><div class="bike-rate"><strong>${amount}</strong><span>${duration}</span>${hours == null ? '' : `<small data-bike-unit${unit ? '' : ' hidden'}>${unit}</small>`}</div>
        <a class="button button-outline" data-bike-card-action href="${escapeHtml(bikeBookingPath(id, hours, quantity))}" aria-label="Выбрать велосипед: ${escapeHtml(type.name)}">Выбрать ${icon('arrow')}</a></div>
    </article>`;
  }).join('')}</div>`;
}

function homeStockPanel() {
  const availableTypes = Object.entries(types);
  const hours = rentalDurations[0];
  if (!stations.length || !availableTypes.length || !hours) return '';
  const map = '/stations?' + new URLSearchParams({ mode: 'now', type: availableTypes[0][0], hours });
  return `<section class="container home-stock" aria-labelledby="home-stock-title" data-home-stock="${hours}">
    <header class="home-stock-heading"><div><h2 id="home-stock-title">Свободно сейчас</h2>
      <p>Прокат по QR на ${hours === 1 ? 'час' : hours + ' ч'} <span data-home-stock-total hidden></span></p></div>
      <a class="section-link" href="${escapeHtml(map)}" data-home-stock-map>Все станции ${icon('arrow')}</a></header>
    <div class="home-stock-toolbar">
      <label>Тип велосипеда<select data-home-stock-type>${availableTypes.map(([id, type]) =>
        `<option value="${escapeHtml(id)}">${escapeHtml(type.name)}</option>`).join('')}</select></label>
      <div><p data-home-stock-status role="status">Проверяем наличие…</p>
        <button type="button" data-home-stock-refresh aria-label="Обновить наличие" aria-disabled="true">${icon('refresh')} Обновить</button></div>
    </div>
    <ul class="home-stock-list" aria-label="Станции со свободными велосипедами"></ul>
    <a class="section-link home-stock-schedule" href="/booking/new?mode=schedule" data-home-stock-schedule hidden>${icon('calendar')} Подобрать другое время ${icon('arrow')}</a>
  </section>`;
}

export function publicStatus(message, refreshCatalog) {
  return `<aside class="container public-status" aria-label="Подключение к прокату"><div class="public-status-inner">${icon('alert')}
    <p data-public-status role="status" tabindex="-1">${escapeHtml(message)}</p><button type="button" class="button button-outline" ${refreshCatalog ? 'data-refresh-stations' : 'data-retry'}>Обновить</button>
  </div></aside>`;
}

export function home(routeHighlights = '', { catalogUnavailable = false } = {}) {
  const rates = catalogUnavailable ? [] : Object.values(types).map(({ price }) => price);
  const photoStation = stations.find(station => station.id === 'baiterek');
  return `
    <section class="container hero">
      <div class="hero-copy">
        <p class="eyebrow">${icon('pin')} Велопрокат в Астане</p>
        <h1>По Астане <span>на велосипеде.</span></h1>
        <p class="lead">Найдите свободный велосипед на карте. Если вы уже у велосипеда, отсканируйте QR на раме.</p>
        <div class="actions"><a class="button button-primary" href="/stations">${icon('map')} Карта станций</a>
          <a class="button button-outline" href="/booking/new">${icon('scan')} Сканировать QR</a></div>
        ${stations.length && rentalDurations.length && rates.length ? `<a class="section-link hero-schedule" href="/booking/new?mode=schedule">${icon('calendar')} Забронировать на время ${icon('arrow')}</a>` : ''}
      </div>
      <div class="hero-art">
        <img src="${imageUrl}" srcset="${heroSourceSet}" sizes="${heroPhotoSizes}" alt="Велосипедист на дорожке в Астане. Вдали Байтерек." width="1448" height="1086" fetchpriority="high">
        ${photoStation ? `<a class="photo-station" href="/stations?${new URLSearchParams({station:photoStation.id})}">
          ${icon('pin')}<span><small>Станция на карте</small><strong>${escapeHtml(photoStation.name)}</strong></span>${icon('arrow')}</a>` : ''}
      </div>
    </section>
    ${catalogUnavailable ? '' : `<section class="container home-points" aria-label="Условия проката" data-scroll-reveal>
      <div>${icon('map')}<span><strong>${stations.length}</strong><small>Станций в Астане</small></span></div>
      <div>${icon('clock')}<span><strong>${openingHours}</strong><small>Выдача по брони · время Астаны</small></span></div>
      ${rates.length ? `<div>${icon('bike')}<span><strong>От ${money(Math.min(...rates))}</strong><small>За час проката</small></span></div>` : ''}
    </section>
    ${homeStockPanel()}`}
    ${rates.length ? `<section class="container section bike-section">
      <div class="section-title bike-section-heading"><h2>Выберите велосипед</h2><div class="bike-heading-actions">${bikeCompareButton()}<a class="section-link" href="/pricing">Все тарифы ${icon('arrow')}</a></div></div>
      ${bikeCards()}
    </section>` : ''}
    ${routeHighlights}`;
}

export function intro(title, description) {
  return `<header class="page-intro"><h1>${title}</h1><p class="lead">${description}</p></header>`;
}
export function staffHeading(title, subtitle, { showRefresh = true } = {}) {
  return `<header class="ops-title"><div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></div>
    ${showRefresh ? `<button type="button" class="button button-outline" data-retry>${icon('refresh')} Обновить</button>` : ''}</header>`;
}
function recoveryCard({ title, message, symbol, actions, photo = false }) {
  return `<section class="container page recovery-page">
    <div class="card recovery-card${photo ? ' with-photo' : ''}">
      <div class="recovery-copy"><span class="feature-icon">${icon(symbol)}</span>
        <h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p>
        <div class="recovery-actions">${actions}</div>
      </div>
      ${photo ? `<div class="recovery-photo" aria-hidden="true"><img src="${imageUrl}" srcset="${heroSourceSet}" sizes="(max-width: 36rem) 90vw, 380px" alt="" width="1448" height="1086"></div>` : ''}
    </div></section>`;
}

const backToBookings = user => user?.role === 'admin'
  ? '<a class="button button-dark" href="/staff">К выдаче и возврату</a>'
  : '<a class="button button-dark" href="/account">К моим броням</a>';

export function missing(path, user) {
  if (path.startsWith('/booking/')) return recoveryCard({
    title: 'Ссылка на бронь недействительна', message: 'Нужную бронь можно найти в списке по станции и времени выдачи.',
    symbol: 'calendar', actions: backToBookings(user) + '<a class="button button-outline" href="/stations">К станциям</a>',
  });
  const staff = user?.role === 'admin' && path.startsWith('/staff/');
  return recoveryCard({
    title: 'Страница не найдена', message: 'Проверьте адрес или выберите, куда перейти.',
    symbol: 'pin', photo: !staff, actions: (staff ? backToBookings(user) : '<a class="button button-dark" href="/stations">К станциям</a>') +
      '<a class="button button-outline" href="/">На главную</a>',
  });
}

export function noStations(user) {
  return recoveryCard({
    title: 'Станции пока недоступны', message: 'Бронирование откроется, когда появятся работающие станции и тарифы.',
    symbol: 'pin', actions: '<button class="button button-outline" type="button" data-refresh-stations>Проверить снова</button>' + backToBookings(user),
  });
}

export function pageError(error, bookingId, user, offlineUrl) {
  const retry = `<button class="button ${bookingId ? 'button-outline' : 'button-dark'}" type="button" ${error?.reload ? 'data-reload-page' : 'data-retry'}>${icon('refresh')} ${error?.reload ? 'Перезагрузить страницу' : 'Повторить'}</button>`;
  const offline = offlineUrl ? `<a class="button button-dark" href="${escapeHtml(offlineUrl)}" data-full-navigation>${icon('download')} Открыть офлайн-копию</a>` : '';
  return recoveryCard({
    title: bookingId ? 'Не удалось открыть бронь' : 'Не удалось открыть страницу',
    message: error?.message || 'Попробуйте открыть страницу ещё раз.', symbol: 'alert',
    actions: bookingId ? offline + backToBookings(user) + retry : retry + '<a class="button button-outline" href="/">На главную</a>',
  });
}
