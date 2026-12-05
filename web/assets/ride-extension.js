import { api } from './api.js';
import { formatDateTime, money } from './rentals.js';
import { escapeHtml, icon } from './views.js';

export function rideExtensionDialog(booking) {
  return `<dialog class="rental-dialog ride-extension-dialog" data-extension-dialog aria-labelledby="extension-title">
    <header><span class="feature-icon">${icon('clock')}</span><div>
      <h2 id="extension-title" tabindex="-1" autofocus>Продление поездки</h2>
      <p>Текущий тариф ${booking.hours} ч · ${money(booking.total)}</p></div></header>
    <form id="ride-extension" class="form-grid" data-action="extendRide">
      <input type="hidden" name="id" value="${escapeHtml(booking.id)}">
      <input type="hidden" name="previousEnd" value="${booking.endsAt}">
      <input type="hidden" name="total">
      <fieldset data-extension-options hidden>
        <legend>Добавить время</legend>
        <div class="ride-extension-options"></div>
      </fieldset>
      <p class="ride-extension-status" data-extension-status role="status"></p>
      <button type="button" class="button button-outline" data-extension-retry hidden>${icon('refresh')} Проверить ещё раз</button>
      <p class="ride-extension-summary" data-extension-summary hidden></p>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="ride-return-actions">
        <button type="button" class="button button-outline" data-extension-close>Закрыть</button>
        <button type="submit" class="button button-dark" disabled>Подтвердить продление</button>
      </div>
    </form>
  </dialog>`;
}

export function mountRideExtension(root) {
  const trigger = root.querySelector('[data-extension-open]');
  if (!trigger) return;
  const dialog = root.querySelector('[data-extension-dialog]');
  const form = dialog.querySelector('form');
  const status = form.querySelector('[data-extension-status]');
  const fields = form.querySelector('[data-extension-options]');
  const items = fields.querySelector('.ride-extension-options');
  const summary = form.querySelector('[data-extension-summary]');
  const retry = form.querySelector('[data-extension-retry]');
  const submit = form.querySelector('button[type=submit]');
  const end = Number(form.elements.previousEnd.value);
  const currentHours = Number(trigger.dataset.extensionOpen);
  const currentTotal = Number(trigger.dataset.extensionTotal);
  let options = [];
  let revision = 0;

  function pick() {
    const selected = items.querySelector('input:checked');
    const offer = options.find(item => item.hours === Number(selected?.value));
    form.elements.total.value = offer?.total ?? '';
    summary.hidden = !offer;
    summary.textContent = offer ? 'Итого за тариф ' + money(offer.total) : '';
    submit.disabled = !offer || !offer.available || Date.now() >= end || Boolean(form.dataset.busy);
  }

  function expire() {
    trigger.hidden = true;
    if (!dialog.open || form.dataset.busy || fields.disabled) return;
    revision++;
    fields.disabled = true;
    retry.hidden = true;
    status.textContent = 'Время тарифа вышло. Завершите поездку на станции.';
    submit.disabled = true;
  }

  async function check() {
    if (Date.now() >= end) { expire(); return; }
    const token = ++revision;
    retry.hidden = true;
    fields.hidden = true;
    options = [];
    items.replaceChildren();
    pick();
    status.textContent = 'Проверяем доступное время…';
    try {
      const result = await api.bookingExtension(form.elements.id.value, { previousEnd: end });
      if (token !== revision || !dialog.open || !dialog.isConnected) return;
      if (!Array.isArray(result.options) || result.options.some(item => !Number.isSafeInteger(item.hours) || item.hours <= currentHours ||
        !Number.isSafeInteger(item.endsAt) || !Number.isSafeInteger(item.total) || typeof item.available !== 'boolean')) {
        throw Error('Не удалось получить варианты продления.');
      }
      options = result.options;
      items.innerHTML = options.map(item => `<label><input type="radio" name="hours" value="${item.hours}"${item.available ? ' required' : ' disabled'}>
        <span><strong>+ ${item.hours - currentHours} ч</strong><small>${item.available ? 'До ' + formatDateTime(item.endsAt) : 'Велосипед занят на это время'}</small></span>
        <span>${item.available ? '+ ' + money(item.total - currentTotal) : 'Недоступно'}</span></label>`).join('');
      fields.hidden = !options.length;
      status.textContent = options.some(item => item.available) ? '' : 'На этом велосипеде сейчас нет доступного продления.';
    } catch (error) {
      if (token !== revision || !dialog.open || !dialog.isConnected) return;
      status.textContent = error.message;
      retry.hidden = false;
    }
  }
  trigger.addEventListener('click', () => {
    dialog.showModal();
    void check();
  });
  form.addEventListener('change', () => { form.querySelector('.form-message').textContent = ''; pick(); });
  form.addEventListener('velostation:refresh', check);
  retry.addEventListener('click', () => { dialog.querySelector('h2').focus(); void check(); });
  form.querySelector('[data-extension-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (form.dataset.busy) event.preventDefault(); });
  return {
    tick(now) { if (now >= end) expire(); },
    dispose() { if (dialog.open) dialog.close(); },
  };
}
