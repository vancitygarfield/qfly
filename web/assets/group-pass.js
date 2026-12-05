import { bookingState, formatDateTime, formatSlot, pickupOpensAt } from './rentals.js';
import { holdPassScreen } from './booking-pass.js';
import { renderSVG } from './uqr.js';
import { icon } from './views.js';

export function groupPassDialog() {
  return `<dialog id="group-pass" class="pickup-display group-pass" aria-labelledby="group-pass-title">
    <h2 id="group-pass-title" tabindex="-1" autofocus></h2>
    <p class="group-pass-station" data-pass-station></p>
    <div class="pickup-qr" data-group-large-qr role="img" hidden></div>
    <div class="pickup-identity"><strong data-group-pass-frame></strong><p data-group-pass-time></p></div>
    <p class="group-pass-status" role="status" data-group-pass-status></p>
    <div class="group-pass-pager">
      <button type="button" class="button button-outline" data-group-pass-prev aria-label="Предыдущий билет">${icon('arrow')}</button>
      <span data-group-pass-index></span>
      <button type="button" class="button button-outline" data-group-pass-next aria-label="Следующий билет">${icon('arrow')}</button>
    </div>
    <p class="group-pass-status" data-group-pass-sync role="status"></p>
    <div class="pass-display-actions">
      <button type="button" class="button button-outline" data-group-pass-retry hidden>${icon('refresh')} Проверить статус</button>
      <form method="dialog"><button type="submit" class="button button-dark">Закрыть</button></form>
    </div>
  </dialog>`;
}

export function connectGroupPass(dialog, href, onOpened, onRetry) {
  const title = dialog.querySelector('h2');
  const qr = dialog.querySelector('[data-group-large-qr]');
  const station = dialog.querySelector('[data-pass-station]');
  const frame = dialog.querySelector('[data-group-pass-frame]');
  const timing = dialog.querySelector('[data-group-pass-time]');
  const status = dialog.querySelector('[data-group-pass-status]');
  const sync = dialog.querySelector('[data-group-pass-sync]');
  const count = dialog.querySelector('[data-group-pass-index]');
  const previous = dialog.querySelector('[data-group-pass-prev]');
  const next = dialog.querySelector('[data-group-pass-next]');
  const retry = dialog.querySelector('[data-group-pass-retry]');
  const keepAwake = holdPassScreen(dialog);
  let group;
  let mode;
  let current;
  let currentIndex = 0;
  let drawn;

  function paint(focusIndex, updated = false) {
    const now = Date.now();
    const returning = mode === 'return';
    const tickets = group.bookings.filter(booking => bookingState(booking, now) === (returning ? 'picked_up' : 'booked'));
    const found = tickets.findIndex(ticket => ticket.id === current);
    const requested = focusIndex ?? (found >= 0 ? found : currentIndex);
    const index = Math.max(0, Math.min(tickets.length - 1, requested));
    const booking = tickets[index];
    const advanced = updated && current && found < 0;
    current = booking?.id;
    currentIndex = index;
    qr.hidden = !booking;
    previous.disabled = !booking || index === 0;
    next.disabled = !booking || index === tickets.length - 1;
    count.textContent = booking ? (index + 1) + ' из ' + tickets.length : '';
    previous.parentElement.hidden = tickets.length < 2;
    frame.textContent = booking?.bikeId.toUpperCase() ?? '';
    timing.textContent = booking ? returning ? 'Вернуть до ' + formatDateTime(booking.endsAt)
      : 'Выдача · ' + formatSlot(pickupOpensAt(booking), booking.endsAt) : '';
    if (!booking) status.textContent = returning ? 'Других велосипедов для возврата нет.' : 'Других билетов для выдачи нет.';
    else if (advanced) status.textContent = 'Статус предыдущего билета обновился. Показан другой билет.';
    else if (!updated) status.textContent = '';
    if (booking) {
      qr.setAttribute('aria-label', 'QR велосипеда ' + booking.bikeId.toUpperCase());
      if (drawn !== booking.id) {
        const url = new URL(href('/booking/' + encodeURIComponent(booking.id)), location.origin + location.pathname);
        qr.innerHTML = renderSVG(url.href, { border: 4, pixelSize: 1 });
      }
    }
    if (!booking) qr.replaceChildren();
    drawn = booking?.id;
    const focused = document.activeElement;
    if (focused === previous && previous.disabled || focused === next && next.disabled) {
      (next.disabled ? previous.disabled ? dialog.querySelector('form button') : previous : next).focus({ preventScroll: true });
    }
    return index;
  }

  function step(offset) {
    const index = paint(undefined, true);
    paint(index + offset);
  }
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  dialog.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  });
  retry.addEventListener('click', onRetry);
  dialog.addEventListener('close', () => { qr.replaceChildren(); drawn = undefined; });
  return {
    open(data, phase, where) {
      group = data;
      mode = phase;
      current = undefined;
      currentIndex = 0;
      station.textContent = where;
      title.textContent = phase === 'return' ? 'QR для возврата группы' : 'QR для выдачи группы';
      paint();
      dialog.showModal();
      keepAwake();
      onOpened();
    },
    update(data) {
      group = data;
      if (dialog.open) paint(undefined, true);
    },
    report(message, canRetry) {
      sync.textContent = message;
      if (!canRetry && retry === document.activeElement) title.focus({ preventScroll: true });
      retry.hidden = !canRetry;
    },
    close() { if (dialog.open) dialog.close(); },
  };
}
