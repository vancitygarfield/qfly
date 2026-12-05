import { tripSummary } from './achievements.js';
import { maxMonthlyGoalKm } from './monthly-goal-data.js';
import { dateKey, formatMonth, formatTripDistance } from './rentals.js';
import { escapeHtml, icon } from './views.js';

function monthlyGoalDialog(target) {
  return `<dialog class="rental-dialog" id="monthly-goal-dialog" aria-labelledby="monthly-goal-dialog-title" data-monthly-goal-dialog>
    <header><span class="feature-icon">${icon('locate')}</span><div><h2 id="monthly-goal-dialog-title">Цель по пробегу</h2>
      <p>Выбранная цель повторяется каждый месяц.</p></div></header>
    <form class="form-grid" data-action="saveMonthlyGoal">
      <label>Сколько хотите проехать за месяц, км<input name="kilometers" type="number" inputmode="numeric" min="1" max="${maxMonthlyGoalKm}" step="1"
        value="${target ? target / 1000 : ''}" required autofocus></label>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="reschedule-actions">
        <button type="button" class="button button-outline" data-goal-close>Закрыть</button>
        <button type="submit" class="button button-dark">Сохранить цель</button>
      </div>
      ${target ? '<button type="submit" name="intent" value="remove" formnovalidate class="button button-outline goal-remove">Убрать цель</button>' : ''}
    </form>
  </dialog>`;
}

export function monthlyGoalView(goal, bookings, notice) {
  if (!goal) return '';
  const now = Date.now();
  const month = dateKey(now).slice(0, 7);
  const stats = tripSummary(bookings.filter(booking => Number.isFinite(booking.returnedAt) && booking.returnedAt <= now &&
    dateKey(booking.returnedAt).slice(0, 7) === month));
  const target = goal.meters;
  const achieved = target > 0 && stats.meters >= target;
  const percent = target ? Math.min(100, Math.floor(stats.meters / target * 100)) : 0;
  const reading = formatTripDistance(stats.meters);
  const goalLabel = target ? formatTripDistance(target) : '';
  return `<section class="card monthly-goal" data-monthly-goal aria-labelledby="monthly-goal-title">
    <span class="feature-icon" aria-hidden="true">${icon(achieved ? 'check' : 'locate')}</span>
    <div class="monthly-goal-copy"><h3 id="monthly-goal-title">Цель на месяц</h3>
      <p class="monthly-goal-month">${escapeHtml(formatMonth(now))}</p>
      ${goal.unavailable ? '<p>Цель временно недоступна.</p>' : `<p><strong>${reading}</strong> ${target ? 'из ' + goalLabel : 'записано за месяц'}</p>
      ${achieved ? '<p class="monthly-goal-complete">Цель достигнута</p>' : ''}
      ${stats.completed > stats.measured ? '<p class="monthly-goal-limited">У части поездок за этот месяц пробег не указан.</p>' : ''}`}
      ${notice ? `<p class="monthly-goal-feedback" role="status" tabindex="-1" data-monthly-goal-notice>${escapeHtml(notice)}</p>` : ''}</div>
    ${target ? `<div class="monthly-goal-meter">
      <div class="monthly-goal-ring" aria-hidden="true" style="--goal-progress:${percent}%"><span>${percent}%</span></div>
      <progress class="sr-only" max="${target}" value="${Math.min(stats.meters, target)}" aria-label="Прогресс цели" aria-valuetext="${reading} из ${goalLabel}"></progress></div>` : ''}
    <div class="monthly-goal-actions">${goal.unavailable ? `<button type="button" class="button button-outline" data-retry>${icon('refresh')} Проверить</button>`
      : `<button type="button" class="button button-outline" data-goal-open aria-haspopup="dialog" aria-controls="monthly-goal-dialog">${target ? 'Изменить цель' : 'Задать цель'}</button>`}</div>
    ${goal.unavailable ? '' : monthlyGoalDialog(target)}
  </section>`;
}

export function mountMonthlyGoal(root) {
  const dialog = root.querySelector('[data-monthly-goal-dialog]');
  if (!dialog) return;
  const form = dialog.querySelector('form');
  root.querySelector('[data-goal-open]').addEventListener('click', () => {
    form.reset();
    form.querySelector('.form-message').textContent = '';
    dialog.showModal();
  });
  dialog.querySelector('[data-goal-close]').addEventListener('click', () => { if (!form.dataset.busy) dialog.close(); });
  dialog.addEventListener('cancel', event => { if (form.dataset.busy) event.preventDefault(); });
}
