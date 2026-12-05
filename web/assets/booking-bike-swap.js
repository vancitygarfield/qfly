import { api } from './api.js';
import { formatDateTime, formatSlot } from './rentals.js';
import { escapeHtml, icon } from './views.js';
import { staffBikePath } from './fleet-status.js';

export function bookingBikeSwapView(booking, active) {
  const code = escapeHtml(booking.bikeId.toUpperCase());
  return `<div class="booking-bike-swap" data-booking-bike-swap>
    ${active ? `<button type="button" class="button button-outline" data-bike-swap-open aria-haspopup="dialog" aria-controls="bike-swap-dialog">${icon('refresh')} Заменить велосипед</button>
      <dialog class="rental-dialog bike-swap-dialog" id="bike-swap-dialog" aria-labelledby="bike-swap-title" data-bike-swap-dialog>
        <header><span class="feature-icon">${icon('bike')}</span><div><h2 id="bike-swap-title" tabindex="-1" autofocus>Замена велосипеда</h2>
          <p>${code} · ${formatSlot(booking.startsAt, booking.endsAt)}</p></div></header>
        <p>Можно выбрать свободный велосипед того же типа на этой станции. Время, тариф и QR-билет сохранятся.</p>
        <form class="form-grid" data-action="swapBookedBike">
          <input type="hidden" name="id" value="${escapeHtml(booking.id)}">
          <input type="hidden" name="from" value="${escapeHtml(booking.bikeId)}">
          <input type="hidden" name="startsAt" value="${booking.startsAt}">
          <input type="hidden" name="endsAt" value="${booking.endsAt}">
          <div class="bike-swap-field"><label for="bike-swap-target">Новый велосипед</label>
            <select name="to" id="bike-swap-target" required></select></div>
          <label>Причина <small>(необязательно)</small><input name="reason" maxlength="240" placeholder="Например, спустило колесо"></label>
          <div class="bike-swap-feedback"><p data-bike-swap-status role="status"></p>
            <button type="button" class="button button-outline" data-bike-swap-reload>${icon('refresh')} Обновить список</button></div>
          <button type="button" class="button button-outline" data-bike-swap-reopen data-retry hidden>${icon('refresh')} Обновить карточку</button>
          <p class="form-message" role="status" tabindex="-1"></p>
          <div class="reschedule-actions">
            <button type="button" class="button button-outline" data-bike-swap-close>Закрыть</button>
            <button type="submit" class="button button-dark" disabled>Сохранить замену</button>
          </div>
        </form>
      </dialog>` : ''}
    <details class="fleet-move-history" data-bike-swap-history>
      <summary>${icon('history')} История замен <i class="history-chevron" aria-hidden="true"></i></summary>
      <div data-bike-swap-records></div>
    </details>
  </div>`;
}

function swapHistory(records, href) {
  if (!records.length) return '<p>В этой брони замен пока не было.</p>';
  return `<ol aria-label="Замены велосипеда">${records.map(row => `<li>
    <strong>${escapeHtml(row.from.toUpperCase())} → ${escapeHtml(row.to.toUpperCase())}</strong>
    <small>${formatDateTime(row.changedAt)} · ${escapeHtml(row.staffName || 'Сотрудник без имени')}</small>
    ${row.reason ? `<span>${escapeHtml(row.reason)}</span>` : ''}
    <a href="${escapeHtml(href(staffBikePath(row.from)))}">Карточка предыдущего велосипеда</a></li>`).join('')}</ol>`;
}

export function mountBookingBikeSwap(root, booking, href) {
  const view = root.querySelector('[data-booking-bike-swap]');
  if (!view) return;
  const history = view.querySelector('[data-bike-swap-history]');
  const records = history.querySelector('[data-bike-swap-records]');
  const dialog = view.querySelector('[data-bike-swap-dialog]');
  let pending;
  function load() {
    pending ??= Promise.resolve().then(() => api.bookingBikeSwaps(booking.id)).finally(() => { pending = undefined; });
    return pending;
  }

  async function loadHistory() {
    records.innerHTML = '<p role="status">Загружаем замены…</p>';
    try {
      const { history: rows } = await load();
      if (view.isConnected) records.innerHTML = swapHistory(rows, href);
    } catch {
      if (view.isConnected) records.innerHTML = '<p role="status">Не удалось загрузить замену. Откройте историю ещё раз.</p>';
    }
  }
  history.addEventListener('toggle', () => { if (history.open) void loadHistory(); });
  if (!dialog) return;
  const form = dialog.querySelector('form');
  const select = form.elements.to;
  const reload = form.querySelector('[data-bike-swap-reload]');
  const status = form.querySelector('[data-bike-swap-status]');
  const reopen = form.querySelector('[data-bike-swap-reopen]');
  const submit = form.querySelector('button[type=submit]');
  const feedback = form.querySelector('.form-message');

  function canSubmit() {
    submit.disabled = !select.value || select.disabled || Boolean(form.dataset.busy);
  }
  async function choices() {
    if (reload.disabled || form.dataset.busy) return;
    const previous = select.value;
    select.disabled = reload.disabled = true;
    canSubmit();
    feedback.textContent = '';
    reopen.hidden = true;
    status.textContent = 'Проверяем наличие…';
    try {
      const data = await load();
      if (!dialog.open || !view.isConnected) return;
      select.replaceChildren(new Option('Выберите велосипед', ''));
      if (data.currentBike !== booking.bikeId) {
        status.textContent = 'Назначение изменилось. Откройте актуальную бронь.';
        reopen.hidden = false;
        return;
      }
      for (const id of data.candidates) select.add(new Option(id.toUpperCase(), id));
      if (data.candidates.includes(previous)) select.value = previous;
      select.disabled = !data.candidates.length;
      status.textContent = data.candidates.length ? 'Свободно на выбранное время · ' + data.candidates.length
        : 'Свободных велосипедов этого типа на этот интервал нет.';
    } catch {
      if (dialog.open && view.isConnected) status.textContent = 'Не удалось проверить наличие. Обновите список.';
    } finally {
      reload.disabled = false;
      canSubmit();
    }
  }
  view.querySelector('[data-bike-swap-open]').addEventListener('click', () => {
    dialog.showModal();
    void choices();
  });
  reload.addEventListener('click', () => void choices());
  select.addEventListener('change', canSubmit);
  form.addEventListener('input', () => { feedback.textContent = ''; });
  form.addEventListener('velostation:refresh', canSubmit);
  dialog.querySelector('[data-bike-swap-close]').addEventListener('click', () => { if (!form.dataset.busy) dialog.close(); });
  dialog.addEventListener('cancel', event => { if (form.dataset.busy) event.preventDefault(); });
}
