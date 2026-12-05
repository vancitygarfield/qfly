import { escapeHtml, icon } from './views.js';
import { rideReminderButton } from './ride-reminders.js';

export function rideDisplayView(stationName, elapsedTitle) {
  return `<dialog class="ride-display" id="ride-display" aria-labelledby="ride-display-title" data-ride-display>
    <header><h2 id="ride-display-title">Крупный таймер</h2><button type="button" data-ride-display-close aria-label="Закрыть крупный таймер" autofocus>${icon('close')}</button></header>
    <div class="ride-display-main">
      <p data-display-caption></p>
      <strong data-display-clock></strong>
      <p class="ride-display-deadline" data-display-deadline role="status"></p>
    </div>
    <div class="ride-display-context">
      <p>${icon('clock')} <span>${elapsedTitle}<strong data-display-elapsed></strong></span></p>
      <p>${icon('pin')} <span>Станция возврата<strong>${escapeHtml(stationName)}</strong></span></p>
    </div>
    <div class="ride-display-screen">
      <button type="button" class="button button-outline" aria-pressed="false" data-keep-screen>${icon('screen')} Оставлять экран включённым</button>
      <p data-screen-status role="status"></p>
      ${rideReminderButton('button button-outline')}
    </div>
  </dialog>`;
}

function mountWakeLock(dialog) {
  const button = dialog.querySelector('[data-keep-screen]');
  const status = dialog.querySelector('[data-screen-status]');
  const supported = typeof navigator.wakeLock?.request === 'function';
  const idle = supported ? 'Действует, пока открыт крупный таймер.' : 'Удержание экрана в этом браузере недоступно.';
  let enabled = false;
  let token = 0;
  let lock;

  button.hidden = !supported;
  status.textContent = idle;

  function withdraw() {
    token++;
    const current = lock;
    lock = undefined;
    if (current && !current.released) void current.release().catch(() => {});
  }

  function off(message = idle) {
    enabled = false;
    withdraw();
    button.setAttribute('aria-pressed', 'false');
    status.textContent = message;
  }

  async function acquire() {
    if (!enabled || !dialog.open || document.hidden || lock) return;
    const pending = ++token;
    status.textContent = 'Включаем удержание экрана…';
    try {
      const hold = await navigator.wakeLock.request('screen');
      if (pending !== token || !enabled || !dialog.open || document.hidden) {
        if (!hold.released) await hold.release();
        return;
      }
      if (hold.released) { off('Удержание отключилось. Можно включить снова.'); return; }
      lock = hold;
      hold.addEventListener('release', () => {
        if (lock !== hold) return;
        if (document.hidden) visibility();
        else off('Удержание отключилось. Можно включить снова.');
      }, { once: true });
      status.textContent = 'Удержание экрана включено.';
    } catch {
      if (pending === token) off('Не удалось удержать экран. Попробуйте ещё раз.');
    }
  }

  function visibility() {
    if (!enabled || !dialog.open) return;
    if (document.hidden) {
      withdraw();
      status.textContent = 'Удержание на паузе, пока вкладка скрыта.';
    } else void acquire();
  }

  button.addEventListener('click', () => {
    if (enabled) { off(); return; }
    enabled = true;
    button.setAttribute('aria-pressed', 'true');
    void acquire();
  });
  document.addEventListener('visibilitychange', visibility);
  return {
    off,
    dispose() { off(); document.removeEventListener('visibilitychange', visibility); },
  };
}

export function mountRideDisplay(root, afterOpen) {
  const dialog = root.querySelector('[data-ride-display]');
  const trigger = root.querySelector('[data-ride-display-open]');
  const wake = mountWakeLock(dialog);
  const parts = new Map(['caption', 'clock', 'deadline', 'elapsed'].map(key => [key, dialog.querySelector(`[data-display-${key}]`)]));
  trigger.addEventListener('click', () => { dialog.showModal(); afterOpen(); });
  dialog.querySelector('[data-ride-display-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!dialog.open) wake.off(); });
  return {
    tick(phase, values) {
      if (!dialog.open) return;
      if (dialog.dataset.phase !== phase) dialog.dataset.phase = phase;
      for (const [key, el] of parts) if (el.textContent !== values[key]) el.textContent = values[key];
    },
    dispose() { wake.dispose(); if (dialog.open) dialog.close(); },
  };
}
