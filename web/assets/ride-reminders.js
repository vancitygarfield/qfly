import { activeQrRide, formatTime } from './rentals.js';
import { icon } from './views.js';
import { reminderStoragePrefix as prefix } from './ride-session.js';


export function rideReminderButton(className) {
  return `<button type="button" class="${className}" data-ride-reminder-open aria-haspopup="dialog" aria-controls="ride-reminder-settings" aria-label="Напоминания о возврате">${icon('bell')} <span>Напоминания</span></button>`;
}

export function rideReminderView() {
  return `<dialog class="rental-dialog ride-reminder-settings" id="ride-reminder-settings" aria-labelledby="ride-reminder-title" data-ride-reminder-settings>
    <header><span class="feature-icon">${icon('bell')}</span><div><h2 id="ride-reminder-title" tabindex="-1" autofocus>Напоминания о возврате</h2>
      <p>За 5 минут и по окончании тарифа. Действуют, пока открыт этот экран поездки.</p></div></header>
    <fieldset><legend class="sr-only">Способ напоминания</legend>
      <label><input type="radio" name="ride-reminder" value="off" checked> Выключены</label>
      <label><input type="radio" name="ride-reminder" value="screen"> На экране</label>
      <label data-reminder-vibration hidden><input type="radio" name="ride-reminder" value="vibration"> На экране и с вибрацией</label>
    </fieldset>
    <p data-reminder-saved role="status"></p>
    <button type="button" class="button button-dark" data-ride-reminder-close>Готово</button>
  </dialog>
  <aside class="ride-alert" data-ride-alert aria-label="Напоминание о возврате" hidden>
    <span class="ride-alert-icon">${icon('bell')}</span><div role="status" aria-atomic="true" class="ride-alert-copy"><strong></strong><p></p></div>
    <button type="button" class="ride-alert-close" aria-label="Закрыть напоминание">${icon('close')}</button>
    <button type="button" class="button button-dark" data-alert-return>К возврату ${icon('arrow')}</button>
  </aside>`;
}

export function mountRideReminders(root, booking, tickRide) {
  const settings = root.querySelector('[data-ride-reminder-settings]');
  const controls = [...root.querySelectorAll('[data-ride-reminder-open]')];
  const large = root.querySelector('[data-ride-display]');
  const toast = root.querySelector('[data-ride-alert]');
  const toastTitle = toast.querySelector('strong');
  const toastDetail = toast.querySelector('p');
  const preference = settings.querySelector('[data-reminder-saved]');
  const vibration = typeof navigator.vibrate === 'function';
  settings.querySelector('[data-reminder-vibration]').hidden = !vibration;
  const key = prefix + booking.id;
  const deadline = formatTime(booking.endsAt);
  const overdueTitle = activeQrRide(booking) ? 'Время тарифа вышло' : 'Срок возврата прошёл';
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { /* Use in-memory state. */ }
  let mode = saved?.mode === 'vibration' ? vibration ? 'vibration' : 'screen' : saved?.mode === 'screen' ? 'screen' : 'off';
  const sent = new Set(saved?.end === booking.endsAt && Array.isArray(saved.sent) ? saved.sent : []);

  function persist() {
    try { sessionStorage.setItem(key, JSON.stringify({ mode, end: booking.endsAt, sent: [...sent] })); }
    catch { /* Keep the selection until the page is closed. */ }
  }

  function paint() {
    settings.querySelector(`[value="${mode}"]`).checked = true;
    for (const button of controls) button.dataset.reminderEnabled = String(mode !== 'off');
  }

  function closeToast(restore = false) {
    if (restore && toast.contains(document.activeElement)) controls.find(button => button.closest('dialog') === (large.open ? large : null))?.focus({ preventScroll: true });
    toast.hidden = true;
  }

  controls.forEach(button => button.addEventListener('click', () => {
    preference.textContent = '';
    settings.showModal();
  }));
  settings.querySelector('[data-ride-reminder-close]').addEventListener('click', () => settings.close());
  settings.addEventListener('close', tickRide);
  settings.addEventListener('change', event => {
    if (mode === 'off') sent.clear();
    mode = event.target.value;
    paint();
    persist();
    if (mode === 'off') closeToast();
    preference.textContent = mode === 'off' ? 'Напоминания выключены.' : 'Настройка сохранена для этой поездки.';
  });
  toast.querySelector('.ride-alert-close').addEventListener('click', () => closeToast(true));
  toast.querySelector('[data-alert-return]').addEventListener('click', () => {
    closeToast();
    if (large.open) large.close();
    const target = root.querySelector('[data-return-jump]') ?? root.querySelector('[data-finish-ride], [data-show-return-pass]');
    target?.focus({ preventScroll: true });
    target?.click();
  });
  paint();

  return {
    tick(phase) {
      const tray = large.open ? large : root;
      if (!toast.hidden && toast.parentElement !== tray) tray.append(toast);
      if (mode === 'off' || phase === 'running' || document.hidden || settings.open || sent.has(phase)) return;
      sent.add(phase);
      persist();
      if (toast.parentElement !== tray) tray.append(toast);
      const overdue = phase === 'overdue';
      toast.dataset.phase = phase;
      toastTitle.textContent = overdue ? overdueTitle : 'Скоро возврат';
      toastDetail.textContent = overdue ? 'Верните велосипед на станцию выдачи.' : 'Вернуть до ' + deadline + ' по Астане.';
      toast.hidden = false;
      if (mode === 'vibration' && vibration) {
        try { navigator.vibrate(overdue ? [90, 80, 90] : 70); }
        catch { /* Keep the visual reminder. */ }
      }
    },
    dispose() {
      settings.removeEventListener('close', tickRide);
      if (settings.open) settings.close();
    },
  };
}
