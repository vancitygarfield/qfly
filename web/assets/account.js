import { demoDispatcher } from './credentials.js';
import { escapeHtml } from './views.js';

export function authPage(register, next, isDemo, notice = '') {
  const title = register ? 'Создать аккаунт' : 'Вход в кабинет';
  const alternate = register ? '/auth/login' : '/auth/register';
  return `
    <header class="page-intro"><p class="eyebrow">Личный кабинет</p><h1>${title}</h1></header>
    <div class="columns">
      <form class="panel form-stack" data-action="${register ? 'register' : 'login'}">
        ${register ? '<label>Имя<input name="name" minlength="2" maxlength="100" autocomplete="name" required></label><label>Телефон <span class="optional">(необязательно)</span><input name="phone" type="tel" maxlength="22" autocomplete="tel"></label>' : ''}
        <label>Email<input name="email" type="email" maxlength="254" autocomplete="email" required></label>
        <label>Пароль<input name="password" type="password" ${register ? 'minlength="8"' : ''} maxlength="128" autocomplete="${register ? 'new-password' : 'current-password'}" required></label>
        <button class="button button-primary" type="submit">${register ? 'Зарегистрироваться' : 'Войти'}</button>
        <p class="form-message" role="status">${escapeHtml(notice)}</p>
        <a href="${alternate}${next ? `?next=${encodeURIComponent(next)}` : ''}">${register ? 'Уже есть аккаунт' : 'Создать аккаунт'}</a>
      </form>
      ${isDemo ? `<aside class="panel dark-panel"><h2>Режим демонстрации</h2><p>Заказы и профили хранятся в этом браузере. Для проверки кабинета можно создать демонстрационный аккаунт.</p>${register ? '' : `<p>Доступ к диспетчерской<br><strong>${demoDispatcher.email}</strong><br><code>${demoDispatcher.password}</code></p>`}</aside>` : ''}
    </div>`;
}

export function accountNavigation(user) {
  return `<div class="action-row account-navigation">
    <a class="button button-outline" href="/dashboard">Мои доставки</a>
    <a class="button button-outline" href="/profile">Профиль</a>
    ${user.role === 'admin' ? '<a class="button button-outline" href="/admin">Диспетчерская</a>' : ''}
    <form data-action="logout"><button class="button button-outline" type="submit">Выйти</button><p class="form-message" role="status"></p></form>
  </div>`;
}

export function dashboard(user) {
  return `<header class="page-intro"><p class="eyebrow">Личный кабинет</p><h1>Мои доставки</h1><p class="lead">Здравствуйте, ${escapeHtml(user.name)}.</p></header>
    ${accountNavigation(user)}
    <section class="panel"><h2>Отправьте первую посылку</h2><p class="muted">Выберите точки на схеме и рассчитайте стоимость.</p><a class="button button-primary" href="/order/new">Новая доставка</a></section>`;
}

export function profile(user, notice = '') {
  return `<header class="page-intro"><p class="eyebrow">Личный кабинет</p><h1>Профиль</h1></header>
    ${accountNavigation(user)}
    <form class="panel form-stack profile-form" data-action="profile">
      <label>Email<input type="email" value="${escapeHtml(user.email)}" readonly></label>
      <label>Имя<input name="name" minlength="2" maxlength="100" value="${escapeHtml(user.name)}" autocomplete="name" required></label>
      <label>Телефон<input name="phone" type="tel" maxlength="22" value="${escapeHtml(user.phone)}" autocomplete="tel"></label>
      <label>Адрес<input name="address" maxlength="200" value="${escapeHtml(user.address)}" autocomplete="street-address"></label>
      <button class="button button-primary" type="submit">Сохранить профиль</button>
      <p class="form-message success" role="status">${escapeHtml(notice)}</p>
    </form>`;
}
