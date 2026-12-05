import { bookingPath } from './booking-session.js';
import { cameraPanel, mountQrCamera } from './qr-camera.js';
import { icon, intro } from './views.js';
import { staffEmailLookup } from './rentals.js';
import { mountStaffEmailLookup, staffEmailLookupView } from './staff-email-lookup.js';

export function ticketScannerView() {
  return `<section class="container page rental-page" data-ticket-scanner>
    <a class="back-link ride-back" href="/staff">${icon('arrow')} К обзору смены</a>
    ${intro('Откройте билет клиента', 'Сканируйте QR с экрана телефона, чтобы открыть бронь для выдачи или возврата.')}
    <div class="scanner-layout">
      ${cameraPanel('ticket', 'Сканер билета')}
      <div class="scanner-assist"><form class="card form-card form-grid scan-manual" data-ticket-code>
        <label for="ticket-code">Номер брони или ссылка на билет</label>
        <input id="ticket-code" name="code" type="text" autocomplete="off" spellcheck="false" enterkeyhint="search"
          placeholder="Например, A73B5421" required aria-describedby="ticket-code-error">
        <p id="ticket-code-error" class="form-message" role="status"></p>
        <button class="button button-dark" type="submit">${icon('search')} Найти бронь</button>
      </form>
      ${staffEmailLookup ? staffEmailLookupView() : ''}</div>
    </div>
  </section>`;
}

export function mountTicketScanner(root, href, onRead) {
  const panel = root.querySelector('[data-ticket-scanner]');
  if (!panel) return;
  const form = panel.querySelector('[data-ticket-code]');
  const input = form.elements.code;
  const message = form.querySelector('.form-message');
  const hashRouting = href('/staff').startsWith('#');
  const invalid = 'QR не ведёт на билет этой «Велостанции». Проверьте, что клиент открыл билет брони.';
  function parse(value) {
    try {
      const url = new URL(value.trim());
      if (url.origin !== window.location.origin || hashRouting && url.pathname !== window.location.pathname) return null;
      const path = hashRouting ? url.hash.slice(1) : url.pathname;
      return bookingPath.test(path) ? path : null;
    } catch {
      return null;
    }
  }
  const dispose = mountQrCamera(panel, { kind: 'ticket', parse, onRead, invalid });
  mountStaffEmailLookup(panel, href, onRead);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = input.value.trim().replace(/^№\s*/, '');
    const target = parse(value);
    if (target) return onRead(target);
    if (/^[a-f0-9]{8}$/i.test(value)) return onRead('/staff/history?' + new URLSearchParams({ q: value }));
    if (bookingPath.test('/booking/' + value.toLowerCase())) return onRead('/booking/' + value.toLowerCase());
    input.setAttribute('aria-invalid', 'true');
    message.textContent = 'Введите номер с билета или вставьте его ссылку.';
    input.focus();
  });
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    message.textContent = '';
  });
  return dispose;
}
