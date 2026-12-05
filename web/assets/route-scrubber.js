import { icon } from './views.js';

const duration = 12_000;
const decimals = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 1 });

export function routeScrubberView(id = 'route-position') {
  return `<details class="route-scrubber" data-route-scrubber>
    <summary>${icon('route')} <span>Предпросмотр на карте</span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="route-scrubber-body">
      <label for="${id}">Положение на маршруте</label>
      <input id="${id}" data-route-position type="range" min="0" max="100" value="0">
      <div class="route-scrubber-actions">
        <p data-route-reading></p>
        <button type="button" class="button button-outline" data-route-play><span>Воспроизвести</span></button>
      </div>
    </div>
  </details>`;
}

export function mountRouteScrubber(root, updatePoint) {
  const details = root.querySelector('[data-route-scrubber]');
  const range = details.querySelector('input');
  const reading = details.querySelector('[data-route-reading]');
  const play = details.querySelector('[data-route-play]');
  const label = play.querySelector('span');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let route;
  let minutes;
  let position = 0;
  let frame;
  let start;

  function paint(value) {
    position = Math.max(0, Math.min(1, value));
    range.value = Math.round(position * 100);
    const status = position === 0 ? 'Старт' : position === 1 ? 'Финиш' : null;
    const progress = `${decimals.format(route.path.length * position)} км` + (Number.isFinite(minutes) ? ` · около ${Math.round(minutes * position)} мин` : '');
    const text = status ? status + ' · ' + progress : progress;
    if (reading.textContent !== text) {
      reading.textContent = text;
      range.setAttribute('aria-valuetext', text);
    }
    updatePoint(details.open ? route.path.pointAt(position) : null);
  }

  function stop() {
    if (frame != null) cancelAnimationFrame(frame);
    frame = undefined;
    label.textContent = position === 1 ? 'Сначала' : 'Воспроизвести';
  }

  function step(now) {
    paint((now - start) / duration);
    if (position === 1) stop();
    else frame = requestAnimationFrame(step);
  }

  function syncMotion() { play.hidden = reduced.matches; if (reduced.matches) stop(); }
  function onVisibility() { if (document.hidden) stop(); }

  range.addEventListener('input', () => { paint(Number(range.value) / 100); stop(); });
  details.addEventListener('toggle', () => { if (!details.open) stop(); paint(position); });
  play.addEventListener('click', () => {
    if (frame != null) { stop(); return; }
    start = performance.now() - (position === 1 ? 0 : position * duration);
    label.textContent = 'Пауза';
    frame = requestAnimationFrame(step);
  });
  reduced.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', onVisibility);
  syncMotion();
  return {
    reset(next) { route = next; minutes = route.minutes; paint(0); stop(); },
    setMinutes(value) { minutes = value; paint(position); },
    dispose() {
      stop();
      reduced.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
