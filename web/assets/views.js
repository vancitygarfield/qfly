const navigation = [
  ['/about', 'Зона полётов'],
  ['/pricing', 'Тарифы'],
  ['/faq', 'Вопросы'],
];

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function layout(path, content, user) {
  const links = navigation.map(([href, name]) =>
    `<a href="${href}" ${path === href ? 'aria-current="page"' : ''}>${name}</a>`).join('');
  const account = user?.role === 'admin' ? ['/admin', 'Диспетчерская'] : user ? ['/dashboard', 'Кабинет'] : ['/auth/login', 'Войти'];
  return `
    <header class="topbar">
      <div class="container header-inner">
        <a class="brand" href="/" aria-label="QFly, на главную"><span class="brand-mark">Q</span> QFly</a>
        <nav class="navigation" aria-label="Основная навигация">${links}</nav>
        <a class="button button-outline" href="${account[0]}">${account[1]}</a>
      </div>
    </header>
    <main id="main" class="container main" tabindex="-1">${content}</main>
    <footer class="footer"><div class="container footer-row"><a class="brand" href="/"><span class="brand-mark">Q</span> QFly</a><span>Доставка дронами · Астана</span></div></footer>`;
}

export function home() {
  return `
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow"><span class="live-dot"></span> Доставка по Астане</p>
        <h1>Посылки летят<br> над городом<span class="accent">.</span></h1>
        <p class="lead">Отправьте документы, подарки или небольшую посылку. Рассчитайте маршрут и следите за доставкой в кабинете.</p>
        <div class="action-row">
          <a class="button button-primary" href="/order/new">Рассчитать доставку <span aria-hidden="true">↗</span></a>
          <a class="button button-outline" href="/pricing">Смотреть тарифы</a>
        </div>
      </div>
      <div class="flight-visual" aria-hidden="true">
        <div class="flight-grid"></div>
        <span class="visual-label">СХЕМА МАРШРУТА</span>
        <span class="flight-river"></span>
        <span class="flight-line"></span>
        <span class="flight-point flight-point-start"></span>
        <span class="flight-point flight-point-end"></span>
        <span class="flight-name flight-name-start">EXPO</span>
        <span class="flight-name flight-name-end">Байтерек</span>
        <div class="visual-caption"><span class="live-dot"></span> Астана <span>51.13° N · 71.43° E</span></div>
      </div>
    </section>
    <section class="metric-strip" aria-label="Условия доставки">
      <div><strong>до 4 кг</strong><span>Вес посылки</span></div>
      <div><strong>до 15 км</strong><span>Длина маршрута</span></div>
      <div><strong>от 800 ₸</strong><span>Базовая ставка</span></div>
    </section>`;
}

export function missing() {
  return `<section class="page-intro"><p class="eyebrow">404</p><h1>Страница не найдена</h1><p class="lead">Проверьте адрес или вернитесь на главную.</p><a class="button button-primary" href="/">На главную</a></section>`;
}
