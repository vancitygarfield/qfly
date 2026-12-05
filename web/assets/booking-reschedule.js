import { api } from './api.js';
import { formatSlot, formatTime, openingHours } from './rentals.js';
import { mountRentalPeriod } from './rental-fields.js';
import { escapeHtml, icon } from './views.js';

export function rescheduleDialog(booking) {
  return `<dialog class="rental-dialog reschedule-dialog" data-reschedule-dialog aria-labelledby="reschedule-title">
    <header><span class="feature-icon">${icon('calendar')}</span><div>
      <h2 id="reschedule-title" tabindex="-1" autofocus>Перенос брони</h2>
      <p>${escapeHtml(booking.bikeId.toUpperCase())} · ${booking.hours} ч</p></div></header>
    <div class="reschedule-current"><span>Текущее время</span>
      <strong>${formatSlot(booking.startsAt, booking.endsAt, { includeYear: true })}</strong></div>
    <form id="booking-reschedule" class="form-grid" data-action="reschedule">
      <input type="hidden" name="id" value="${escapeHtml(booking.id)}">
      <input type="hidden" name="previousStart" value="${booking.startsAt}">
      <input type="hidden" name="hours" value="${booking.hours}">
      <div class="split-fields">
        <label>Новая дата<select name="date" required></select></label>
        <label>Новое время<select name="startsAt" required></select></label>
      </div>
      <div class="schedule-timing">
        <small>${icon('clock')} ${openingHours} · время Астаны</small>
        <div class="schedule-stock" data-stock-state="idle">
          <span data-reschedule-status role="status"></span>
          <button type="button" data-reschedule-retry hidden>${icon('refresh')} Проверить ещё раз</button>
        </div>
      </div>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="reschedule-actions">
        <button type="button" class="button button-outline" data-reschedule-close>Оставить как есть</button>
        <button type="submit" class="button button-dark" disabled>Сохранить время</button>
      </div>
    </form>
  </dialog>`;
}

export function mountReschedule(ticket, booking) {
  const dialog = ticket.querySelector('[data-reschedule-dialog]');
  if (!dialog) return;
  const form = dialog.querySelector('form');
  const status = form.querySelector('[data-reschedule-status]');
  const retry = form.querySelector('[data-reschedule-retry]');
  const submit = form.querySelector('button[type=submit]');
  let period;
  let revision = 0;

  function show(state, message) {
    status.parentElement.dataset.stockState = state;
    status.textContent = message;
    retry.hidden = state !== 'error';
    submit.disabled = state !== 'available' || Boolean(form.dataset.busy);
  }

  async function refresh() {
    const token = ++revision;
    const { startsAt } = period.read();
    if (!startsAt || startsAt === booking.startsAt) {
      show('idle', startsAt ? 'Выберите другое время.' : 'Выберите новое время.');
      return;
    }
    show('pending', 'Проверяем наличие…');
    try {
      const { available } = await api.bookingReschedule(booking.id, { previousStart: booking.startsAt, startsAt });
      if (typeof available !== 'boolean') throw Error('Не удалось проверить время.');
      if (token !== revision || !dialog.open || !dialog.isConnected) return;
      show(available ? 'available' : 'unavailable', available
        ? 'Велосипед свободен до ' + formatTime(startsAt + booking.hours * 3600000) + '.'
        : 'Этот велосипед занят. Выберите другое время.');
    } catch (error) {
      if (token === revision && dialog.open && dialog.isConnected) show('error', error.message);
    }
  }

  ticket.querySelector('[data-reschedule-open]').addEventListener('click', () => {
    if (!period) period = mountRentalPeriod(form, booking.startsAt, { chooseTime: true });
    dialog.showModal();
    void refresh();
  });
  dialog.querySelector('[data-reschedule-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (form.dataset.busy) event.preventDefault();
  });
  form.addEventListener('change', () => {
    form.querySelector('.form-message').textContent = '';
    void refresh();
  });
  retry.addEventListener('click', () => {
    form.elements.startsAt.focus();
    void refresh();
  });
  form.addEventListener('velostation:refresh', refresh);
}
