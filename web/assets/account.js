import { demoStaff } from './credentials.js';
import { bikeIllustration, bikeStudioPoster, escapeHtml, icon, intro } from './views.js';
import { bookingRows, currentRideAction, rentalDeadline, repeatBookingLink } from './booking.js';
import { bookingArchive } from './booking-archive.js';
import { activeQrRide, bookingState, dateKey, formatDateTime, formatMonth, formatSlot, formatTripDistance, formatTripHours, money, pickupOpensAt, pickupTicketPath, stationById, stations, types } from './rentals.js';
import { mileageChart } from './mileage-chart.js';
import { tripAchievementHistory, tripSummary } from './achievements.js';
import { favoriteStations } from './account-favorites.js';
import { groupPath } from './booking-group-data.js';
import { monthlyGoalView } from './monthly-goal.js';
import { profilePassword } from './profile-password.js';

export const formMessage = '<p class="form-message" role="status"></p>';

function selectedRideCard({ bike, selection }) {
  const type = types[bike.type];
  return `<aside class="auth-ride card" aria-labelledby="auth-bike-name">
    <div class="auth-bike">
      <div class="auth-bike-photo">${bikeIllustration(bike.type, 'eager') || icon('bike')}</div>
      <div class="auth-bike-id"><h2 id="auth-bike-name">${escapeHtml(type.name)}</h2>
        <span>${escapeHtml(bike.id.toUpperCase())}</span></div>
    </div>
    <p class="auth-station">${icon('pin')} ${escapeHtml(bike.station.name)}</p>
    <div class="auth-tariff"><span>${icon('clock')} Тариф на ${selection.hours} ч</span>
      <strong>${money(type.price * selection.hours)}</strong></div>
    <a class="auth-edit" href="/booking/new?${new URLSearchParams({ bike: bike.id })}">Изменить тариф ${icon('arrow')}</a>
  </aside>`;
}

export function authView(path, next, demo, notice, ride, pendingEmail, canRecover = false) {
  const register = path.endsWith('/register');
  const title = register ? 'Создать аккаунт' : ride ? 'Войти для поездки' : 'Войти в кабинет';
  const submit = register ? 'Зарегистрироваться' : ride ? 'Войти и начать поездку' : 'Войти';
  const alternate = (register ? '/auth/login' : '/auth/register') + (next ? '?' + new URLSearchParams({ next }) : '');
  const recovery = '/auth/recover' + (next ? '?' + new URLSearchParams({ next }) : '');
  const description = ride ? 'После входа начнётся поездка и запустится таймер.'
    : next.startsWith('/staff') ? 'Используйте аккаунт сотрудника для доступа к панели проката.'
    : next.startsWith('/booking/new') || next === 'booking' ? 'После входа вы вернётесь к бронированию.'
    : '';
  return `<section class="container page auth-page${ride ? ' auth-with-ride' : ''}">
    <header class="auth-heading"><h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</header>
    <div class="auth-layout">
      ${ride ? selectedRideCard(ride) : ''}
      <div class="card form-card auth-form">
        ${notice ? `<p class="auth-notice" role="status">${escapeHtml(notice)}</p>` : ''}
        <form data-action="${register ? 'register' : 'login'}" class="form-grid">
          ${register ? '<label>Имя<input name="name" autocomplete="name" maxlength="100" required></label>' : ''}
          <label>Email<input type="email" name="email" autocomplete="email" value="${escapeHtml(pendingEmail)}" maxlength="254" required></label>
          <div class="auth-password"><label for="auth-password">Пароль</label>
            <div><input type="password" id="auth-password" name="password" autocomplete="${register ? 'new-password' : 'current-password'}"
              minlength="8" maxlength="128" required${register ? ' aria-describedby="auth-password-hint"' : ''}>
              <button type="button" data-toggle-password aria-controls="auth-password" aria-label="Показать пароль">Показать</button></div>
            ${register ? '<small id="auth-password-hint">От 8 до 128 символов</small>' : ''}
          </div>
          ${!register && canRecover ? `<a class="auth-recover-link" href="${escapeHtml(recovery)}">Забыли пароль?</a>` : ''}
          <button class="button button-primary" type="submit">${submit} ${icon('arrow')}</button>
          ${formMessage}
        </form>
        <p class="auth-alternate">${register ? 'Уже есть аккаунт?' : 'Впервые здесь?'} <a href="${escapeHtml(alternate)}">${register ? 'Войти' : 'Создать аккаунт'}</a></p>
        ${demo && !register && !ride ? `<details class="staff-demo"><summary>Демо-вход для сотрудника</summary><p>${demoStaff.email}<br>${demoStaff.password}</p></details>` : ''}
      </div>
    </div>
  </section>`;
}
export function mountAuth(root) {
  const toggle = root.querySelector('[data-toggle-password]');
  if (!toggle) return;
  const field = root.querySelector('#auth-password');
  toggle.addEventListener('click', () => {
    const show = field.type === 'password';
    field.type = show ? 'text' : 'password';
    toggle.textContent = show ? 'Скрыть' : 'Показать';
    toggle.setAttribute('aria-label', toggle.textContent + ' пароль');
  });
}
export function accountMenu(user, currentPath) {
  const dashboard = user.role === 'admin' ? '/staff' : '/account';
  return `<div class="account-menu">
    ${currentPath === dashboard ? '' : `<a href="${dashboard}">${user.role === 'admin' ? 'Станции и выдача' : 'Личный кабинет'}</a>`}
    ${user.role === 'admin' ? '<a href="/staff/history">История аренды</a>' : ''}
    ${currentPath === '/profile' ? '' : `<a href="/profile">${icon('user')} Профиль</a>`}
    <form data-action="logout"><button type="submit">${icon('exit')} Выйти</button>${formMessage}</form>
  </div>`;
}
function achievementHistory(history) {
  return `<section class="card achievement-history" data-achievement-history aria-labelledby="achievement-history-title">
    <h4 id="achievement-history-title">История достижений</h4>
    <ol class="achievement-history-list" role="list">
      ${history.map(({ id, title, symbol, earnedAt }, index) => `<li id="award-${id}" tabindex="-1" aria-labelledby="award-name-${id}" class="achievement-history-row${index === 0 && earnedAt != null ? ' latest-award' : ''}">
        <span class="feature-icon">${icon(symbol)}</span>
        <div class="achievement-history-info">
          <strong id="award-name-${id}">${escapeHtml(title)}</strong>
          ${earnedAt == null ? '<span class="achievement-history-date">Дата не записана</span>'
            : `<time class="achievement-history-date" datetime="${new Date(earnedAt).toISOString()}">${formatDateTime(earnedAt)}</time>`}
          <p class="achievement-share-status" role="status" data-share-status></p>
        </div>
        <button class="button button-outline achievement-share-button" type="button" data-share-award="${escapeHtml(title)}"
          aria-label="Поделиться наградой «${escapeHtml(title)}»">${icon('share')} Поделиться</button>
        <label class="achievement-share-manual" data-share-manual hidden>
          Текст для копирования
          <textarea rows="2" readonly></textarea>
        </label>
      </li>`).join('')}
    </ol>
  </section>`;
}
function tripAchievements(milestones, history) {
  const upcoming = milestones.filter(({ earned }) => !earned);
  return `<section class="trip-achievements" aria-labelledby="achievements-title">
    <header class="achievement-heading"><h3 id="achievements-title" tabindex="-1">Достижения</h3>
      <span>Получено <strong>${history.length} из ${milestones.length}</strong></span></header>
    <div class="award-panels">
      ${history.length ? achievementHistory(history) : ''}
      ${upcoming.length ? `<section class="card achievement-goals" aria-labelledby="achievement-goals-title">
        <h4 id="achievement-goals-title">Следующие награды</h4>
        <ul class="achievement-list" role="list">
          ${upcoming.map(({ title, symbol, total, goal, format = String }) => `
            <li class="achievement-card"><span class="feature-icon">${icon(symbol)}</span>
              <div><strong>${title}</strong>
                <div class="achievement-progress"><span>${format(total)} / ${format(goal)}</span>
                  <progress value="${total}" max="${goal}" aria-label="${title}" aria-valuetext="${format(total)} из ${format(goal)}"></progress>
                </div></div>
            </li>`).join('')}
        </ul></section>` : ''}
    </div>
  </section>`;
}
function tripStats({ completed, timed, elapsed, measured, meters }, milestones, bookings, chart, goal, goalNotice) {
  const duration = completed && !timed ? '—' : formatTripHours(elapsed);
  return `<section class="account-section" aria-labelledby="trip-stats-title">
    <h2 id="trip-stats-title" tabindex="-1">Статистика поездок</h2>
    <dl class="trip-stats">
      <div class="trip-stat">
        <dt><span class="feature-icon">${icon('bike')}</span>Завершённые поездки</dt>
        <dd>${completed.toLocaleString('ru-KZ')}</dd>
      </div>
      <div class="trip-stat">
        <dt><span class="feature-icon">${icon('clock')}</span>Время в прокате</dt>
        <dd>${escapeHtml(duration)}</dd>
      </div>
      <div class="trip-stat">
        <dt><span class="feature-icon">${icon('route')}</span>Всего проехали</dt>
        <dd>${completed && !measured ? '—' : formatTripDistance(meters)}</dd>
      </div>
    </dl>
    ${timed < completed
      ? '<p class="muted trip-stats-note">Часы считаются по поездкам с записанным временем выдачи и возврата.</p>' : ''}
    ${measured < completed ? '<p class="muted trip-stats-note">Для некоторых поездок пробег не записан.</p>' : ''}
    ${monthlyGoalView(goal, bookings, goalNotice)}
    ${completed ? mileageChart(chart) : '<p class="trip-chart-empty">График появится после первой завершённой поездки.</p>'}
    ${tripAchievements(milestones, tripAchievementHistory(bookings))}
  </section>`;
}
function upcomingBooking(booking) {
  const cycling = booking.status === 'picked_up';
  const ready = !cycling && pickupOpensAt(booking) <= Date.now();
  const action = booking.groupId ? 'К групповым билетам' : cycling ? currentRideAction(booking) : ready ? 'Показать QR-билет' : 'Открыть бронь';
  const target = booking.groupId ? groupPath(booking.groupId) : ready ? pickupTicketPath(booking.id) : '/booking/' + encodeURIComponent(booking.id);
  return `<section class="card upcoming-booking" aria-labelledby="upcoming-title">
    <div class="upcoming-info"><span class="feature-icon">${icon(cycling ? 'bike' : 'calendar')}</span>
      <div><h2 id="upcoming-title">${cycling ? 'Поездка идёт' : ready ? 'Можно забирать' : 'Ближайшая бронь'}</h2>
        <strong>${escapeHtml(stationById(booking.stationId)?.name ?? booking.stationId)}</strong>
        <p>${cycling ? escapeHtml(booking.bikeId.toUpperCase()) : formatSlot(booking.startsAt, booking.endsAt)}</p>
        ${cycling ? rentalDeadline(booking) : ''}</div>
    </div>
    <a class="button button-dark" href="${escapeHtml(target)}">${icon(ready ? 'scan' : 'arrow')} ${action}</a>
  </section>`;
}

function firstRental() {
  const photo = Object.keys(types).map(bikeStudioPoster).find(Boolean);
  return `<section class="card first-rental${photo ? ' with-bike' : ''}" aria-labelledby="first-rental-title">
    <h2 id="first-rental-title">Ваш первый прокат</h2>
    <div class="first-rental-choices">
      <a href="/booking/new">${icon('scan')}<span><strong>Сканировать QR</strong><small>Если велосипед уже рядом</small></span>${icon('arrow')}</a>
      <a href="/booking/new?mode=schedule">${icon('calendar')}<span><strong>Забронировать на время</strong><small>Выберите станцию и время выдачи</small></span>${icon('arrow')}</a>
      <a class="first-rental-map" href="/stations">${icon('map')} Найти станцию ${icon('arrow')}</a>
    </div>
    ${photo ? `<div class="first-rental-photo">${photo}</div>` : ''}
  </section>`;
}

function previousTrip(booking) {
  const station = stationById(booking.stationId);
  const type = types[booking.type];
  const date = Number.isFinite(booking.returnedAt) ? formatDateTime(booking.returnedAt) : '';
  const { timed, elapsed, measured, meters } = tripSummary([booking]);
  return `<section class="card previous-trip" aria-labelledby="previous-trip-title">
    <header><span class="feature-icon">${icon('history')}</span><div><h2 id="previous-trip-title">Последняя поездка</h2>
      <strong>${escapeHtml(station?.name ?? booking.stationId)}</strong>
      <p>${[date, type?.name].filter(Boolean).map(escapeHtml).join(' · ')}</p>
      ${timed || measured ? `<p class="previous-trip-stats">${timed ? `<span>${icon('clock')} ${escapeHtml(formatTripHours(elapsed))}</span>` : ''}${measured ? `<span>${icon('route')} ${formatTripDistance(meters)}</span>` : ''}</p>` : ''}
    </div></header>
    <div class="previous-trip-actions">
      <a class="button button-outline" data-latest-trip href="/booking/${encodeURIComponent(booking.id)}">${icon('arrow')} Итоги поездки</a>
      ${station?.active && type ? repeatBookingLink(booking) : ''}
    </div>
  </section>`;
}

export function groupAccountBookings(bookings) {
  const current = [];
  const past = [];
  for (const booking of bookings) {
    if (['booked', 'picked_up'].includes(bookingState(booking))) current.push(booking);
    else {
      const time = booking.status === 'returned' ? booking.pickedUpAt ?? booking.returnedAt ?? booking.startsAt : booking.startsAt;
      past.push({ time, booking });
    }
  }
  current.sort((a, b) => a.startsAt - b.startsAt);
  const months = new Map();
  for (const { time, booking } of past.sort((a, b) => b.time - a.time)) {
    const key = dateKey(time).slice(0, 7);
    if (!months.has(key)) months.set(key, { label: formatMonth(time), bookings: [] });
    months.get(key).bookings.push(booking);
  }
  return { current, months };
}

export function accountView(user, { bookings, summary, milestones, notice, chart, current, months, archive, goal, goalNotice }) {
  const upcoming = current.find(activeQrRide) ?? current.find(booking => booking.status === 'picked_up') ?? current[0];
  const firstVisit = !bookings.length && stations.length > 0 && Object.keys(types).length > 0;
  const favorites = stations.filter(station => user.favoriteStations?.includes(station.id));
  const favoritesFirst = favorites.length > 0 || Boolean(notice);
  const savedStations = favoriteStations(favorites, notice);
  const lastTrip = bookings.filter(booking => booking.status === 'returned')
    .sort((a, b) => (b.returnedAt ?? b.startsAt) - (a.returnedAt ?? a.startsAt))[0];
  const name = user.name?.trim();
  return `<section class="container page account-dashboard">
    <header class="account-head"><div><h1>Личный кабинет</h1>${name ? `<p>${escapeHtml(name)}</p>` : ''}</div>${accountMenu(user, '/account')}</header>
    ${firstVisit ? firstRental() : ''}
    ${upcoming ? upcomingBooking(upcoming) : ''}
    ${!upcoming && lastTrip ? previousTrip(lastTrip) : ''}
    <div class="account-shortcuts" role="group" aria-label="Быстрые переходы">
      ${firstVisit ? '' : `<button type="button" aria-controls="account-bookings-title">${icon('calendar')} Мои брони</button>`}
      <button type="button" aria-controls="trip-stats-title">${icon('chart')} Статистика</button>
      <button type="button" aria-controls="favorites-title">${icon('heart')} Избранные станции</button>
      <button type="button" aria-controls="achievements-title">${icon('check')} Достижения</button>
      <a href="/account/reports">${icon('tool')} Мои обращения</a>
    </div>
    <div class="account-content${favoritesFirst ? ' has-saved-stations' : ''}">
    ${favoritesFirst ? savedStations : ''}
    <div class="account-content-main">${firstVisit ? '' : `<section class="account-section" aria-labelledby="account-bookings-title">
      <h2 id="account-bookings-title" tabindex="-1">Мои брони</h2>
      ${current.length ? bookingRows(current, repeatBookingLink) : ''}
      ${bookingArchive(months, { ...archive, count: bookings.length - current.length, hasCurrent: current.length > 0 })}
      ${bookings.length ? '' : '<div class="card empty"><p>Пока нет броней.</p><a class="button button-primary" href="/stations">Найти станцию</a></div>'}
    </section>`}
    ${tripStats(summary, milestones, bookings, chart, goal, goalNotice)}</div>
    ${favoritesFirst ? '' : savedStations}
    </div>
  </section>`;
}
export function mountAccountShortcuts(root) {
  root.querySelector('.account-shortcuts')?.addEventListener('click', event => {
    const button = event.target.closest('button[aria-controls]');
    if (!button) return;
    const title = document.getElementById(button.getAttribute('aria-controls'));
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
}
export function profileView(user, notice, { canChangePassword, passwordNotice }) {
  const staff = user.role === 'admin';
  return `<section class="container page profile-page">
    <div class="profile-nav">
      <a class="ride-back back-link" href="${staff ? '/staff' : '/account'}">${icon('arrow')} ${staff ? 'К обзору смены' : 'Личный кабинет'}</a>
      ${staff ? '' : `<form data-action="logout"><button class="profile-exit" type="submit">${icon('exit')} Выйти</button>${formMessage}</form>`}
    </div>
    <h1>Профиль</h1>
    <div class="card profile-card">
      <div class="profile-identity">
        <span class="feature-icon">${icon('user')}</span>
        <h2>${escapeHtml(user.name)}</h2>
        <dl><dt>Почта для входа</dt><dd>${escapeHtml(user.email)}</dd></dl>
      </div>
      <form class="form-grid profile-fields" data-action="profile">
        <h2>Контактные данные</h2>
        <label>Имя<input name="name" value="${escapeHtml(user.name)}" autocomplete="name" minlength="2" maxlength="100" required></label>
        <label><span>Телефон <small>необязательно</small></span><input type="tel" name="phone" value="${escapeHtml(user.phone)}" autocomplete="tel" maxlength="22"></label>
        <button class="button button-dark" type="submit">Сохранить изменения</button>
        ${notice ? `<p class="profile-saved" tabindex="-1" role="status">${icon('check')} ${escapeHtml(notice)}</p>` : ''}
        ${formMessage}
      </form>
    </div>
    ${canChangePassword ? profilePassword(user, passwordNotice) : ''}
  </section>`;
}
