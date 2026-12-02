import { demoStaff } from './credentials.js';
import { escapeHtml, icon, intro } from './views.js';
import { bookingRows, repeatBookingLink } from './booking.js';
import { activeQrRide, formatDateTime, formatTripDistance, stationById, stations } from './rentals.js';
import { mileageChart } from './mileage-chart.js';
import { tripAchievementHistory } from './achievements.js';

export const formMessage = '<p class="form-message" role="status"></p>';

export function authView(path, next, demo, notice) {
  const register = path.endsWith('/register');
  const title = register ? 'Создать аккаунт' : 'Войти в кабинет';
  const alternate = (register ? '/auth/login' : '/auth/register') + (next ? '?' + new URLSearchParams({ next }) : '');
  return `<section class="container page auth-page">
    <div class="card form-card">
      <span class="feature-icon">${icon('user')}</span>
      ${intro(title, 'В кабинете можно оформить, посмотреть и отменить бронь.')}
      ${notice ? `<p class="notice" role="status">${escapeHtml(notice)}</p>` : ''}
      <form data-action="${register ? 'register' : 'login'}" class="form-grid">
        ${register ? '<label>Имя<input name="name" autocomplete="name" maxlength="100" required></label>' : ''}
        <label>Email<input type="email" name="email" autocomplete="email" required></label>
        <label>Пароль<input type="password" name="password" autocomplete="${register ? 'new-password' : 'current-password'}" minlength="8" maxlength="128" required></label>
        <button class="button button-primary" type="submit">${register ? 'Зарегистрироваться' : 'Войти'}</button>
        ${formMessage}
      </form>
      <p class="subtle">${register ? 'Уже есть аккаунт?' : 'Впервые здесь?'} <a href="${alternate}">${register ? 'Войти' : 'Создать аккаунт'}</a></p>
      ${demo && !register ? `<details class="staff-demo"><summary>Демо-вход для сотрудника</summary><p>${demoStaff.email}<br>${demoStaff.password}</p></details>` : ''}
    </div>
  </section>`;
}
export function accountMenu(user) {
  return `<div class="account-menu"><a href="${user.role === 'admin' ? '/staff' : '/account'}">${user.role === 'admin' ? 'Станции и выдача' : 'Личный кабинет'}</a><a href="/profile">Профиль</a>
    <form data-action="logout"><button type="submit" class="button button-outline">Выйти</button>${formMessage}</form>
  </div>`;
}
function achievementHistory(history) {
  return `<section class="card achievement-history" data-achievement-history aria-labelledby="achievement-history-title">
    <h4 id="achievement-history-title">История достижений</h4>
    ${history.length ? `<ol class="achievement-history-list" role="list">
      ${history.map(({ title, symbol, earnedAt }) => `<li class="achievement-history-row">
        <span class="feature-icon">${icon(symbol)}</span>
        <div class="achievement-history-info">
          <strong>${escapeHtml(title)}</strong>
          ${earnedAt == null ? '<span class="achievement-history-date">Дата не записана</span>'
            : `<time class="achievement-history-date" datetime="${new Date(earnedAt).toISOString()}">${formatDateTime(earnedAt)}</time>`}
          <p class="achievement-share-status" role="status" data-share-status></p>
        </div>
        <button class="button button-outline achievement-share-button" type="button" data-share-award="${escapeHtml(title)}"
          aria-label="Поделиться наградой «${escapeHtml(title)}»">Поделиться</button>
        <label class="achievement-share-manual" data-share-manual hidden>
          Текст для копирования
          <textarea rows="2" readonly></textarea>
        </label>
      </li>`).join('')}
    </ol>` : '<p class="muted">Здесь появятся полученные награды.</p>'}
  </section>`;
}
function tripAchievements(milestones, history) {
  return `<section class="trip-achievements" aria-labelledby="achievements-title">
    <h3 id="achievements-title">Достижения</h3>
    <ul class="achievement-list" role="list">
      ${milestones.map(({ title, symbol, total, goal, earned, format = String }) => `
        <li class="card achievement-card${earned ? ' is-earned' : ''}">
          <span class="feature-icon">${icon(symbol)}</span>
          <h4>${title}</h4>
          ${earned ? `<p class="achievement-earned">${icon('check')} Получено</p>` : `<div class="achievement-progress">
            <span>${format(total)} / ${format(goal)}</span>
            <progress value="${total}" max="${goal}" aria-label="${title}"></progress>
          </div>`}
        </li>`).join('')}
    </ul>
    ${achievementHistory(history)}
  </section>`;
}
function tripStats({ completed, timed, elapsed, measured, meters }, milestones, bookings, period) {
  const minutes = Math.floor(elapsed / 60_000);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  const parts = [];
  if (hours) parts.push(hours.toLocaleString('ru-KZ') + ' ч');
  if (remainder) parts.push(remainder + ' мин');
  const duration = completed && !timed ? '—' : parts.join(' ') || (elapsed ? '< 1 мин' : '0 ч');
  return `<section class="account-section" aria-labelledby="trip-stats-title">
    <h2 id="trip-stats-title">Статистика поездок</h2>
    <dl class="trip-stats">
      <div class="card trip-stat">
        <dt><span class="feature-icon">${icon('bike')}</span>Завершённые поездки</dt>
        <dd>${completed.toLocaleString('ru-KZ')}</dd>
      </div>
      <div class="card trip-stat">
        <dt><span class="feature-icon">${icon('clock')}</span>Время в прокате</dt>
        <dd>${escapeHtml(duration)}</dd>
      </div>
      <div class="card trip-stat">
        <dt><span class="feature-icon">${icon('route')}</span>Всего проехали</dt>
        <dd>${completed && !measured ? '—' : formatTripDistance(meters)}</dd>
      </div>
    </dl>
    ${timed < completed
      ? '<p class="muted trip-stats-note">Часы считаются по поездкам с записанным временем выдачи и возврата.</p>' : ''}
    ${measured < completed ? '<p class="muted trip-stats-note">Для некоторых поездок пробег не записан.</p>' : ''}
    ${tripAchievements(milestones, tripAchievementHistory(bookings))}
    ${mileageChart(bookings, period)}
  </section>`;
}
function favoriteStations(ids, notice) {
  const favorites = stations.filter(({ id }) => ids.includes(id));
  return `<section class="account-section" aria-labelledby="favorites-title">
    <h2 id="favorites-title">Избранные станции</h2>
    <p class="favorites-feedback" role="status">${escapeHtml(notice)}</p>
    ${favorites.length ? `<ul class="record-list favorite-list">${favorites.map(({ id, name, area }) => `
      <li class="card favorite-station-card">
        <h3><a href="/stations?station=${id}">${escapeHtml(name)}</a></h3>
        <p class="muted">${escapeHtml(area)}</p>
        <div class="record-actions">
          <a class="button button-primary" href="/booking/new?station=${id}">Забронировать</a>
          <form data-action="removeFavorite">
            <input type="hidden" name="stationId" value="${id}">
            <button type="submit" class="favorite-button" aria-label="Убрать из избранного, ${escapeHtml(name)}"
              title="Убрать из избранного">${icon('heart')}</button>
            ${formMessage}
          </form>
        </div>
      </li>`).join('')}</ul>` : `<div class="card favorite-empty">
        <p>Нажмите на сердечко рядом со станцией, чтобы сохранить её.</p>
        <a class="button button-outline" href="/stations">К станциям</a>
      </div>`}
  </section>`;
}
export function accountView(user, { bookings, summary, milestones, notice, period }) {
  const ride = bookings.find(activeQrRide);
  return `<section class="container page">
    <header class="page-intro"><h1>Личный кабинет</h1></header>
    ${accountMenu(user)}
    ${ride ? `<div class="card ride-resume">
      <div><strong>Поездка идёт</strong><p>${escapeHtml(stationById(ride.stationId).name)} · ${escapeHtml(ride.bikeId.toUpperCase())}</p></div>
      <a class="button button-primary" href="/booking/${escapeHtml(ride.id)}">Вернуться к поездке</a>
    </div>` : ''}
    ${tripStats(summary, milestones, bookings, period)}
    ${favoriteStations(user.favoriteStations ?? [], notice)}
    <section class="account-section" aria-labelledby="account-bookings-title">
      <h2 id="account-bookings-title">Мои брони</h2>
      ${bookings.length ? bookingRows(bookings, repeatBookingLink) : '<div class="card empty"><p>Пока нет броней.</p><a class="button button-primary" href="/stations">Найти станцию</a></div>'}
    </section>
  </section>`;
}
export function profileView(user, notice) {
  return `<section class="container page narrow">
    ${intro('Профиль', 'Контактные данные для бронирования.')}
    ${accountMenu(user)}
    <form class="card form-grid form-card" data-action="profile">
      <label>Имя<input name="name" value="${escapeHtml(user.name)}" autocomplete="name" maxlength="100" required></label>
      <label>Email<input type="email" value="${escapeHtml(user.email)}" readonly></label>
      <label>Телефон<input type="tel" name="phone" value="${escapeHtml(user.phone)}" autocomplete="tel"></label>
      <button class="button button-primary" type="submit">Сохранить</button>
      <p class="form-message" role="status">${escapeHtml(notice)}</p>
    </form>
  </section>`;
}
