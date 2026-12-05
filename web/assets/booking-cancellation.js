import { formatSlot, stationById } from './rentals.js';
import { escapeHtml, icon } from './views.js';

export function cancellationTrigger(booking, label, staff = false) {
  const station = stationById(booking.stationId)?.name ?? booking.stationId;
  const time = formatSlot(booking.startsAt, booking.endsAt, { includeYear: true });
  const deadline = staff || booking.startsNow ? booking.endsAt : booking.startsAt;
  return `<button class="button button-outline" type="button" aria-haspopup="dialog" data-cancel-booking="${escapeHtml(booking.id)}"
    data-cancel-station="${escapeHtml(station)}" data-cancel-bike="${escapeHtml(booking.bikeId.toUpperCase())}"
    data-cancel-time="${escapeHtml(time)}" data-cancel-until="${deadline}">${escapeHtml(label)}</button>`;
}

function cancellationDialog() {
  return `<dialog class="rental-dialog cancellation-dialog" aria-labelledby="cancellation-title" aria-describedby="cancellation-summary">
    <header><span class="feature-icon">${icon('alert')}</span><div><h2 id="cancellation-title">Отменить бронь?</h2>
      <p data-cancel-reference></p></div></header>
    <dl class="cancellation-facts">
      <div><dt>Станция</dt><dd data-cancel-place></dd></div>
      <div><dt>Велосипед</dt><dd data-cancel-frame></dd></div>
      <div><dt>Время проката</dt><dd data-cancel-window></dd></div>
    </dl>
    <p id="cancellation-summary">Велосипед освободится на это время, а QR-билет перестанет действовать.</p>
    <form data-action="cancelBooking" class="ride-finish">
      <input type="hidden" name="id">
      <p class="form-message" role="status" tabindex="-1"></p>
      <button type="submit" class="button button-outline" name="intent" value="check" data-cancel-check hidden>${icon('refresh')} Проверить статус</button>
      <div class="cancellation-actions">
        <button type="button" class="button button-outline" data-cancel-close autofocus>Сохранить бронь</button>
        <button type="submit" class="button button-danger" data-cancel-confirm>Подтвердить отмену</button>
      </div>
    </form>
  </dialog>`;
}

export function mountBookingCancellation(root) {
  let dialog;
  let trigger;
  let timer;

  function show(event) {
    const button = event.target.closest('[data-cancel-booking]');
    if (!button) return;
    trigger = button;
    if (!dialog) {
      root.insertAdjacentHTML('beforeend', cancellationDialog());
      dialog = root.querySelector('.cancellation-dialog');
      const form = dialog.querySelector('form');
      const close = dialog.querySelector('[data-cancel-close]');
      close.addEventListener('click', () => dialog.close());
      dialog.addEventListener('cancel', e => { if (form.dataset.busy) e.preventDefault(); });
      dialog.addEventListener('close', () => {
        clearTimeout(timer);
        if (!root.isConnected) return;
        (trigger?.isConnected ? trigger : root).focus({ preventScroll: true });
        if (form.querySelector('[data-cancel-confirm]').hidden) {
          root.dispatchEvent(new Event('velostation:status-refresh'));
          root.dispatchEvent(new Event('velostation:shift-refresh'));
        }
      });
    }
    const { cancelBooking: id, cancelStation, cancelBike, cancelTime, cancelUntil } = button.dataset;
    const form = dialog.querySelector('form');
    const check = form.querySelector('[data-cancel-check]');
    const confirm = form.querySelector('[data-cancel-confirm]');
    const close = form.querySelector('[data-cancel-close]');
    const message = form.querySelector('.form-message');
    dialog.querySelector('[data-cancel-reference]').textContent = 'Бронь № ' + id.slice(0, 8).toUpperCase();
    dialog.querySelector('[data-cancel-place]').textContent = cancelStation;
    dialog.querySelector('[data-cancel-frame]').textContent = cancelBike;
    dialog.querySelector('[data-cancel-window]').textContent = cancelTime;
    form.elements.id.value = id;
    form.dataset.deadline = cancelUntil;
    check.hidden = true;
    confirm.hidden = false;
    close.textContent = 'Сохранить бронь';
    message.textContent = '';
    dialog.showModal();
    const limit = Number(cancelUntil);
    function expiration() {
      if (!dialog.open) return;
      if (form.dataset.busy || Date.now() < limit) {
        timer = setTimeout(expiration, Math.max(1000, Math.min(limit - Date.now(), 2_147_483_647)));
        return;
      }
      confirm.hidden = true;
      check.hidden = false;
      close.textContent = 'Закрыть';
      message.textContent = 'Время отмены прошло. Проверьте статус брони.';
    }
    expiration();
  }

  root.addEventListener('click', show);
  return () => {
    clearTimeout(timer);
    root.removeEventListener('click', show);
    if (dialog?.open) dialog.close();
  };
}
