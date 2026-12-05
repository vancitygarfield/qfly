import { bikeById, bikePath, sampleBikeId, stationBikes, stationById } from './rentals.js';
import { bikeType, rentalHours } from './rental-fields.js';
import { escapeHtml, icon, intro } from './views.js';
import { renderSVG } from './uqr.js';
import { cameraPanel, mountQrCamera } from './qr-camera.js';
import { stationDirections } from './station-links.js';
import { readBikeCode } from './bike-registration-data.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';

function scannerSelection(params) {
  if (!params) return {};
  const station = stationById(params.get('station'));
  return {
    ...(station?.active ? { station: station.id, type: bikeType(params.get('type')) } : {}),
    ...(station?.active || params.has('hours') ? { hours: rentalHours(params.get('hours')) } : {}),
  };
}

function numberForm() {
  return `<form class="form-grid scan-manual" data-bike-code-form>
    <label for="bike-number">Номер велосипеда</label>
    <input id="bike-number" name="code" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search" required maxlength="2048" aria-describedby="bike-number-tip bike-number-error">
    <p id="bike-number-tip" class="scan-number-tip">Перепишите код под QR на наклейке или вставьте ссылку с неё.</p>
    <p id="bike-number-error" class="form-message" role="status"></p>
    <button class="button button-dark" type="submit">${icon('search')} Найти велосипед</button>
  </form>`;
}

function labelGuide() {
  return `<details class="scan-label-guide">
    <summary>${icon('bike')} Где искать QR?<i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="scan-label-content">
      <figure><img data-scan-label-preview alt="" decoding="async" width="736" height="468">
        <span class="scan-label-mark" aria-hidden="true">${icon('scan')}</span>
        <figcaption>Пример наклейки на раме</figcaption></figure>
      <p>Ищите наклейку «Велостанция» на раме. Номер велосипеда напечатан под QR. Расположение наклейки может отличаться.</p>
    </div>
  </details>`;
}

export function bikeNumberView(params) {
  const query = scannerSelection(params);
  const target = Object.keys(query).length ? '/booking/new?' + new URLSearchParams({ mode: 'scan', ...query }) : '/booking/new';
  return `<section class="container page number-page" data-number-entry${query.hours ? ` data-scanner-hours="${query.hours}"` : ''}>
    <a class="ride-back back-link" href="${escapeHtml(target)}">${icon('arrow')} К сканированию QR</a>
    <div class="card number-card">
      <header><span class="feature-icon">${icon('bike')}</span><h1>Старт по номеру</h1>
        <p>Введите номер с рамы велосипеда, чтобы открыть его тарифы.</p></header>
      ${numberForm()}
      ${labelGuide()}
    </div>
  </section>`;
}

export function bikeScannerView(href, invalidCode, params) {
  const query = scannerSelection(params);
  const station = stationById(query.station);
  const pause = stationPause(station);
  const sample = sampleBikeId && (station ? stationBikes(query.station, query.type)[0]?.id : sampleBikeId);
  const samplePath = sample && (bikePath(sample) + (query.hours ? '&hours=' + query.hours : ''));
  const sampleUrl = samplePath && new URL(href(samplePath), window.location.origin + window.location.pathname).href;
  return `<section class="container page rental-page" data-bike-scanner${query.hours ? ` data-scanner-hours="${query.hours}"` : ''}>
    ${station ? `<a class="back-link ride-back" href="/stations?${new URLSearchParams({ mode: 'now', ...query })}">${icon('arrow')} К карте свободных велосипедов</a>` : ''}
    ${intro('Сканируйте QR на велосипеде', 'Код на раме откроет тарифы этого велосипеда.')}
    ${station ? `<div class="scanner-station"><span>${icon('pin')} ${escapeHtml(station.name)} · ${escapeHtml(station.area)}</span>
      <a data-nav-station="${escapeHtml(station.id)}" aria-haspopup="dialog" href="${escapeHtml(stationDirections(station, 'walking'))}" target="_blank" rel="noopener noreferrer">Как добраться</a></div>` : ''}
    ${pause ? `<p class="station-pause-message" role="status">${escapeHtml(pauseMessage(pause))}</p>` : ''}
    <div class="scanner-layout">
      ${cameraPanel('bike', 'Сканер QR', invalidCode ? 'Велосипед с таким кодом не найден.' : '')}
      <aside class="card form-card form-grid scanner-assist-panel" aria-label="Другие способы начать поездку">
        <div class="scanner-assist-heading"><span class="feature-icon">${icon('search')}</span><h2>Код не считывается?</h2></div>
        ${labelGuide()}
        ${numberForm()}
        <a class="button button-outline" href="/booking/new?${new URLSearchParams({ mode: 'schedule', ...query })}">Забронировать без QR</a>
        <a class="scan-help-link" href="/faq?question=scan">Помощь со сканированием ${icon('arrow')}</a>
        ${sampleUrl ? `<details class="scanner-demo">
          <summary>Демо-QR велосипеда</summary>
          <div class="pickup-qr" role="img" aria-label="Демо-QR велосипеда">${renderSVG(sampleUrl, { border: 4, pixelSize: 1 })}</div>
          <a class="button button-outline" href="${escapeHtml(samplePath)}">Открыть тарифы демо-велосипеда</a>
        </details>` : ''}
      </aside>
    </div>
  </section>`;
}

export function mountBikeScanner(root, onBike, refreshCatalog) {
  const manual = root.querySelector('[data-bike-code-form]');
  if (!manual) return () => {};
  const panel = root.querySelector('[data-bike-scanner]');
  const hours = (panel ?? manual.closest('[data-number-entry]'))?.dataset.scannerHours;
  const guide = root.querySelector('.scan-label-guide');
  guide?.addEventListener('toggle', () => {
    const image = guide.querySelector('[data-scan-label-preview]');
    if (guide.open && !image.hasAttribute('src')) image.src = new URL('./studio-detail-city-frame.webp', import.meta.url).href;
  });
  const checkout = id => bikePath(id) + (hours ? '&hours=' + hours : '');
  async function resolveBike(id, onCheck) {
    if (!id) return null;
    if (!bikeById(id)) {
      onCheck('Проверяем номер…');
      try {
        await refreshCatalog();
      } catch {
        throw Error('Не удалось обновить парк. Попробуйте ещё раз.');
      }
    }
    return bikeById(id) ? id : null;
  }
  const disposeCamera = panel ? mountQrCamera(panel, {
    kind: 'bike',
    parse: async (value, onCheck) => {
      const id = await resolveBike(readBikeCode(value), onCheck);
      return id && checkout(id);
    },
    onRead: onBike,
    invalid: 'Код велосипеда не найден. Проверьте номер или наведите камеру на другой QR.',
  }) : () => {};
  const codeInput = manual.elements.code;
  codeInput.addEventListener('focus', () => panel?.dispatchEvent(new Event('velostation:camera-stop')));
  root.querySelector('[data-bike-use-number]')?.addEventListener('click', () => {
    codeInput.focus({ preventScroll: true });
    manual.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
  const codeError = manual.querySelector('.form-message');
  const submit = manual.querySelector('button');
  let attempt = 0;
  manual.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const token = ++attempt;
    submit.disabled = true;
    let id;
    try {
      id = await resolveBike(readBikeCode(codeInput.value), message => { codeError.textContent = message; });
    } catch (error) {
      if (token === attempt && manual.isConnected) codeError.textContent = error.message;
      return;
    } finally {
      submit.disabled = false;
    }
    if (token !== attempt || !manual.isConnected || root.inert) return;
    if (id) {
      disposeCamera();
      onBike(checkout(id));
      return;
    }
    codeInput.setAttribute('aria-invalid', 'true');
    codeError.textContent = 'Велосипед не найден. Проверьте номер на раме.';
    codeInput.focus();
  });
  codeInput.addEventListener('input', () => {
    attempt++;
    codeInput.removeAttribute('aria-invalid');
    codeError.textContent = '';
  });
  return disposeCamera;
}
