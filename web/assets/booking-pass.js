import { formatDateTime, formatSlot, pickupOpensAt } from './rentals.js';
import { mountBookingTicketDownload } from './pickup-ticket-image.js';
import { stationMeeting } from './station-meeting.js';
import { renderSVG } from './uqr.js';
import { escapeHtml, icon } from './views.js';

export function bookingPassDialog(booking, station, returning = false) {
  const title = returning ? 'QR-код для возврата' : 'QR-код для выдачи';
  const id = returning ? 'return-pass-display' : 'pickup-display';
  const timing = returning ? 'Вернуть до · ' + formatDateTime(booking.endsAt)
    : 'Выдача · ' + formatSlot(pickupOpensAt(booking), booking.endsAt);
  return `<dialog id="${id}" class="pickup-display" aria-labelledby="${id}-title">
    <h2 id="${id}-title" tabindex="-1" autofocus>${title}</h2>
    <div class="pickup-qr" data-large-qr role="img" aria-label="Увеличенный QR-код брони"></div>
    <div class="pickup-identity"><p class="pickup-number">Бронь № <strong>${escapeHtml(booking.id.slice(0, 8).toUpperCase())}</strong></p>
      <p class="pickup-frame">Велосипед <strong>${escapeHtml(booking.bikeId.toUpperCase())}</strong></p>
      <p class="pickup-location">${icon('pin')} <strong>${escapeHtml(station?.name ?? booking.stationId)}</strong></p>
      ${station?.area ? `<p class="pickup-area">${escapeHtml(station.area)}</p>` : ''}
      <p class="pickup-slot">${timing}</p>${stationMeeting(station)}</div>
    <div class="pass-display-actions">
      ${returning ? `<button class="button button-outline" type="button" data-save-return>${icon('download')} Скачать QR для возврата</button>
        <p class="pickup-save-status" role="status" data-pickup-save-status></p>` : ''}
      <form method="dialog"><button type="submit" class="button button-dark">Закрыть</button></form>
    </div>
  </dialog>`;
}

export function holdPassScreen(dialog) {
  const manager = navigator.wakeLock;
  if (!manager) return () => {};
  let lock;
  let pending = false;
  async function keepAwake() {
    if (document.hidden || !dialog.open || pending || (lock && !lock.released)) return;
    pending = true;
    try {
      const next = await manager.request('screen');
      if (document.hidden || !dialog.open || !dialog.isConnected) await next.release();
      else lock = next;
    } catch { /* The QR remains available if the browser denies the lock. */ }
    finally { pending = false; }
  }
  function release() {
    if (lock && !lock.released) void lock.release().catch(() => {});
    lock = undefined;
  }
  const visibility = () => { if (document.hidden) release(); else void keepAwake(); };
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    document.removeEventListener('visibilitychange', visibility);
    release();
  });
  return () => {
    document.addEventListener('visibilitychange', visibility);
    void keepAwake();
  };
}

export function connectBookingPass(pass, booking, station, returning = false) {
  const dialog = pass.querySelector('.pickup-display');
  const keepAwake = holdPassScreen(dialog);
  const trigger = pass.querySelector(returning ? '[data-show-return-pass]' : '[data-enlarge-pass]');
  mountBookingTicketDownload(pass, booking, booking.id.slice(0, 8).toUpperCase(), station, returning);
  trigger.addEventListener('click', () => {
    const large = dialog.querySelector('[data-large-qr]');
    if (!large.firstElementChild) {
      const thumbnail = trigger.querySelector('.pickup-qr svg');
      if (thumbnail) large.append(thumbnail.cloneNode(true));
      else large.innerHTML = renderSVG(pass.dataset.ticketUrl, { border: 4, pixelSize: 1 });
    }
    dialog.showModal();
    keepAwake();
  });
  return dialog;
}
