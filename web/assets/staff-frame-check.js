import { bikeNumber, readBikeCode } from './bike-registration-data.js';
import { animateUpdate } from './motion.js';
import { cameraPanel, mountQrCamera } from './qr-camera.js';
import { escapeHtml, icon } from './views.js';

export function staffFrameCheck(bikeId) {
  return `<details class="handover-frame" data-frame-check>
    <summary><span class="feature-icon">${icon('scan')}</span><strong>Сверить номер рамы</strong><small data-frame-summary hidden></small><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="handover-frame-details">
      <p>В брони <strong>${escapeHtml(bikeId.toUpperCase())}</strong>. Введите номер с наклейки или отсканируйте её QR.</p>
      <form class="handover-frame-form" data-frame-form>
        <label for="handover-frame-code">Номер с наклейки<input id="handover-frame-code" name="code" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" maxlength="2048" required aria-describedby="handover-frame-status"></label>
        <button type="submit" class="button button-outline">Сверить</button>
      </form>
      <p id="handover-frame-status" class="handover-frame-feedback" tabindex="-1" role="status"></p>
      <button type="button" class="button button-outline" data-frame-clear hidden>Сбросить проверку</button>
      <details class="handover-frame-camera" data-frame-camera><summary>${icon('scan')} Сканировать наклейку<i class="history-chevron" aria-hidden="true"></i></summary><div data-frame-feed></div></details>
    </div>
  </details>`;
}

export function mountStaffFrameCheck(card, bikeId) {
  const panel = card.querySelector('[data-frame-check]');
  if (!panel) return;
  const form = panel.querySelector('[data-frame-form]');
  const input = form.elements.code;
  const camera = panel.querySelector('[data-frame-camera]');
  const feed = panel.querySelector('[data-frame-feed]');
  const status = panel.querySelector('[role=status]');
  const summary = panel.querySelector('[data-frame-summary]');
  const clear = panel.querySelector('[data-frame-clear]');
  const expected = bikeNumber(bikeId);
  let result;
  let disposeCamera;

  function sync(phase = card.dataset.handoverPhase) {
    panel.hidden = phase === 'expired';
    if (panel.hidden) stopCamera();
    const action = card.querySelector('.handover-actions form[data-action=bookingAction]');
    if (!action || action.dataset.busy) return;
    const button = action.querySelector('button[type=submit]');
    button.toggleAttribute('disabled', result === 'mismatch');
    if (result === 'mismatch') button.setAttribute('aria-describedby', status.id);
    else button.removeAttribute('aria-describedby');
  }

  function change(next, message = '') {
    result = next;
    panel.dataset.frameCheckState = next || 'empty';
    status.textContent = message;
    clear.hidden = !result;
    summary.hidden = !result;
    summary.textContent = result === 'match' ? 'Совпало' : result === 'mismatch' ? 'Другая рама' : '';
    sync();
    if (result) animateUpdate(status);
  }

  function compare(actual) {
    input.removeAttribute('aria-invalid');
    input.value = actual.toUpperCase();
    if (actual === expected) change('match', 'Рама совпадает с велосипедом в брони.');
    else change('mismatch', 'На наклейке ' + actual.toUpperCase() + ', в брони ' + bikeId.toUpperCase() + '. Сверьте нужный велосипед ещё раз.');
    status.focus();
  }

  function stopCamera() {
    disposeCamera?.();
    disposeCamera = undefined;
    feed.replaceChildren();
  }

  function updateCamera() {
    if (!card.isConnected) return;
    if (camera.open && panel.open && !panel.hidden && !disposeCamera) {
      feed.innerHTML = cameraPanel('frame', 'QR на раме');
      disposeCamera = mountQrCamera(feed, {
        kind: 'frame', parse: readBikeCode, invalid: 'На фото нужен QR с наклейки велосипеда.',
        onRead(actual) { camera.open = false; stopCamera(); compare(actual); },
      });
    } else if (!camera.open || !panel.open || panel.hidden) stopCamera();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const bike = readBikeCode(input.value);
    if (bike) return compare(bike);
    input.setAttribute('aria-invalid', 'true');
    status.textContent = result === 'mismatch' ? 'Введите номер нужной рамы или сбросьте предыдущую проверку.' : 'Введите номер с наклейки или вставьте её ссылку.';
    input.focus();
  });
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    if (result !== 'mismatch') change(undefined);
  });
  clear.addEventListener('click', () => {
    form.reset();
    input.removeAttribute('aria-invalid');
    change(undefined, 'Проверка сброшена.');
    input.focus();
  });
  panel.addEventListener('toggle', updateCamera);
  camera.addEventListener('toggle', updateCamera);
  card.addEventListener('submit', event => {
    if (result !== 'mismatch' || event.target.dataset.action !== 'bookingAction') return;
    event.preventDefault();
    event.stopPropagation();
    panel.open = true;
    status.focus();
  });
  return { sync, dispose: stopCamera };
}
