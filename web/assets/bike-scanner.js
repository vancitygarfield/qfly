import { bikeById, sampleBikeId } from './rentals.js';
import { escapeHtml, icon, intro } from './views.js';
import { renderSVG } from './uqr.js';

const bikePath = (id) => '/booking/new?' + new URLSearchParams({ bike: id });

function readBikeCode(value) {
  const text = value.trim();
  const direct = bikeById(text.toLowerCase().replace(/^velostation:bike:/, ''));
  if (direct) return direct;
  try {
    const url = new URL(text);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.hash.startsWith('#/booking/new?')) return bikeById(new URLSearchParams(url.hash.slice(14)).get('bike'));
    if (url.pathname === '/booking/new') return bikeById(url.searchParams.get('bike'));
  } catch { /* Ignore codes that are neither bike numbers nor booking links. */ }
  return null;
}

export function bikeScannerView(href, invalidCode) {
  const sampleUrl = sampleBikeId && new URL(href(bikePath(sampleBikeId)), window.location.origin + window.location.pathname).href;
  return `<section class="container page rental-page" data-bike-scanner>
    ${intro('Сканируйте QR на велосипеде', 'Наведите камеру на код на раме, затем выберите тариф для старта.')}
    <div class="scanner-layout">
      <section class="card scanner-card" aria-label="Сканер QR">
        <div class="scan-frame">
          <video data-bike-video autoplay muted playsinline hidden aria-label="Предпросмотр камеры"></video>
          <div class="scan-idle" data-bike-camera-idle>${icon('bike')}</div>
          <span class="scan-guides" aria-hidden="true"></span>
        </div>
        <div class="scan-actions">
          <button class="button button-primary" type="button" data-bike-camera>Открыть камеру</button>
          <label class="button button-outline scan-upload">Загрузить фото QR
            <input type="file" accept="image/*" data-bike-image>
          </label>
        </div>
        <p class="scan-status" role="status" data-bike-scan-status>${invalidCode ? 'Велосипед с таким кодом не найден.' : ''}</p>
      </section>
      <aside class="card form-card form-grid">
        <form class="form-grid scan-manual" data-bike-code-form>
          <label>Номер велосипеда<input name="code" autocomplete="off" spellcheck="false" required></label>
          <button class="button button-outline" type="submit">Найти велосипед</button>
        </form>
        <a class="button button-outline" href="/booking/new?mode=schedule">Забронировать без QR</a>
        ${sampleUrl ? `<details class="scanner-demo">
          <summary>Демо-QR велосипеда</summary>
          <div class="pickup-qr" role="img" aria-label="Демо-QR велосипеда">${renderSVG(sampleUrl, { border: 4, pixelSize: 1 })}</div>
          <a class="button button-outline" href="${escapeHtml(bikePath(sampleBikeId))}">Открыть тарифы демо-велосипеда</a>
        </details>` : ''}
      </aside>
    </div>
  </section>`;
}

export function mountBikeScanner(root, onBike) {
  const panel = root.querySelector('[data-bike-scanner]');
  if (!panel) return () => {};
  const video = panel.querySelector('video');
  const idle = panel.querySelector('[data-bike-camera-idle]');
  const camera = panel.querySelector('[data-bike-camera]');
  const imagePicker = panel.querySelector('[data-bike-image]');
  const manual = panel.querySelector('[data-bike-code-form]');
  const status = panel.querySelector('[data-bike-scan-status]');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  let revision = 0;
  let opening = false;
  let stream;
  let timer;

  function stopCamera() {
    revision++;
    opening = false;
    clearInterval(timer);
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
    video.srcObject = null;
    video.hidden = true;
    idle.hidden = false;
    camera.textContent = 'Открыть камеру';
  }
  function accept(value) {
    const bike = readBikeCode(value);
    if (!bike) {
      status.textContent = 'Код велосипеда не найден. Проверьте номер или наведите камеру на другой QR.';
      return;
    }
    stopCamera();
    onBike(bikePath(bike.id));
  }
  function decodeImage(source, width, height, decode, limit) {
    const scale = Math.min(1, limit / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    return decode(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'dontInvert' })?.data;
  }
  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      status.textContent = 'Камера недоступна. Загрузите фото QR или введите номер велосипеда.';
      return;
    }
    const token = ++revision;
    opening = true;
    camera.textContent = 'Остановить камеру';
    status.textContent = 'Разрешите доступ к камере.';
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 720 } },
      });
      if (token !== revision) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      const { default: decode } = await import('./jsqr.js');
      if (token !== revision) return;
      video.srcObject = media;
      video.hidden = false;
      idle.hidden = true;
      await video.play();
      if (token !== revision) return;
      status.textContent = 'Держите QR внутри рамки.';
      function scanFrame() {
        if (!video.videoWidth || video.readyState < 2) return;
        try {
          const value = decodeImage(video, video.videoWidth, video.videoHeight, decode, 720);
          if (value) accept(value);
        } catch {
          stopCamera();
          status.textContent = 'Камера остановилась. Загрузите фото QR или введите номер.';
        }
      }
      timer = setInterval(scanFrame, 160);
      scanFrame();
    } catch (error) {
      if (token !== revision) return;
      stopCamera();
      status.textContent = error?.name === 'NotAllowedError'
        ? 'Нет доступа к камере. Загрузите фото QR или введите номер.'
        : 'Камеру не удалось открыть. Загрузите фото QR или введите номер.';
    }
  }
  async function scanFile(file) {
    stopCamera();
    const token = revision;
    const source = URL.createObjectURL(file);
    status.textContent = 'Читаем QR на фото…';
    try {
      const image = new Image();
      image.src = source;
      const [{ default: decode }] = await Promise.all([import('./jsqr.js'), image.decode()]);
      if (token !== revision) return;
      const value = decodeImage(image, image.naturalWidth, image.naturalHeight, decode, 1400);
      if (value) accept(value);
      else status.textContent = 'На фото не удалось прочитать QR. Попробуйте более чёткое изображение.';
    } catch {
      if (token === revision) status.textContent = 'Не удалось открыть фото QR. Попробуйте другое изображение.';
    } finally {
      URL.revokeObjectURL(source);
    }
  }
  camera.addEventListener('click', () => {
    if (!opening) void openCamera();
    else {
      stopCamera();
      status.textContent = '';
    }
  });
  imagePicker.addEventListener('change', () => {
    const file = imagePicker.files[0];
    if (file) void scanFile(file);
    imagePicker.value = '';
  });
  manual.addEventListener('submit', (event) => {
    event.preventDefault();
    accept(manual.elements.code.value);
  });
  window.addEventListener('pagehide', stopCamera);
  return () => {
    window.removeEventListener('pagehide', stopCamera);
    stopCamera();
  };
}
