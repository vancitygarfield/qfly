import { api } from './api.js';
import { emailAddress } from './credentials.js';
import { bookingState, formatDateTime, formatSlot, stationById } from './rentals.js';
import { escapeHtml, icon } from './views.js';

export function staffEmailLookupView() {
  return `<details class="card scanner-lookup" data-staff-email-lookup>
    <summary>${icon('search')} Найти бронь по email <i class="history-chevron" aria-hidden="true"></i></summary>
    <form class="form-grid" method="post">
      <label for="ticket-email">Email клиента</label>
      <input id="ticket-email" name="email" type="email" autocomplete="off" spellcheck="false" autocapitalize="none"
        enterkeyhint="search" maxlength="254" aria-describedby="ticket-email-hint" required>
      <small id="ticket-email-hint">Поиск действующих броней по полному адресу на всех станциях.</small>
      <button type="submit" class="button button-dark">Найти действующие брони</button>
    </form>
    <p class="scanner-lookup-status" role="status"></p>
    <ul class="scanner-lookup-results" aria-label="Найденные брони"></ul>
  </details>`;
}

function matchRow(booking, href) {
  const station = stationById(booking.stationId)?.name ?? booking.stationId;
  const state = bookingState(booking);
  const active = state === 'picked_up';
  const label = active ? 'В прокате' : state === 'expired' ? 'Срок истёк' : 'Ожидает выдачи';
  const path = '/booking/' + encodeURIComponent(booking.id);
  const slot = active ? 'Вернуть до ' + formatDateTime(booking.endsAt) : formatSlot(booking.startsAt, booking.endsAt);
  return `<li><a class="scanner-lookup-match" href="${escapeHtml(href(path))}" data-lookup-ticket="${escapeHtml(path)}">
    <span><strong>${escapeHtml(booking.bikeId.toUpperCase())}</strong><small>${escapeHtml(station)} · № ${escapeHtml(booking.id.slice(0, 8).toUpperCase())}</small></span>
    <span class="badge ${state}">${label}</span><small class="scanner-lookup-slot">${slot}</small>${icon('arrow')}</a></li>`;
}

export function mountStaffEmailLookup(root, href, onRead) {
  const panel = root.querySelector('[data-staff-email-lookup]');
  if (!panel) return;
  const form = panel.querySelector('form');
  const input = form.elements.email;
  const submit = form.querySelector('button');
  const status = panel.querySelector('[role=status]');
  const results = panel.querySelector('ul');
  let revision = 0;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const current = ++revision;
    submit.disabled = true;
    results.replaceChildren();
    status.textContent = 'Ищем действующие брони…';
    try {
      const email = emailAddress(input.value);
      const bookings = await api.findStaffBookingsByEmail(email);
      if (current !== revision || !panel.isConnected) return;
      results.innerHTML = bookings.map(booking => matchRow(booking, href)).join('');
      status.textContent = bookings.length ? 'Найдено броней · ' + bookings.length : 'Действующих броней по этому адресу нет.';
    } catch (error) {
      if (current === revision && panel.isConnected) status.textContent = error.message;
    } finally {
      if (current === revision) submit.disabled = false;
    }
  });
  function reset() {
    ++revision;
    submit.disabled = false;
    status.textContent = '';
    results.replaceChildren();
  }
  input.addEventListener('input', reset);
  panel.addEventListener('toggle', () => { if (!panel.open) { form.reset(); reset(); } });
  results.addEventListener('click', event => {
    const link = event.target.closest('[data-lookup-ticket]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    onRead(link.dataset.lookupTicket);
  });
}
