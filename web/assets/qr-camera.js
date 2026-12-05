import { escapeHtml, icon } from './views.js';

export function cameraPanel(kind, label, message = '') {
  return `<section class="card scanner-card" aria-label="${escapeHtml(label)}" data-scan-state="${message ? 'error' : 'idle'}">
    <div class="scan-frame">
      <video data-${kind}-video autoplay muted playsinline hidden aria-label="Предпросмотр камеры"></video>
      <div class="scan-idle" data-${kind}-camera-idle>${icon('scan')}<span>Камера выключена</span></div>
      <span class="scan-guides" aria-hidden="true"></span>
      <button class="scan-torch" type="button" aria-pressed="false" data-${kind}-torch hidden>${icon('bolt')} Фонарик</button>
      <div class="scan-drop-overlay" aria-hidden="true">${icon('upload')} Отпустите фото</div>
    </div>
    <div class="scan-actions">
      <button class="button button-primary" type="button" data-${kind}-camera>${icon('scan')} <span>Открыть камеру</span></button>
      <label class="button button-outline scan-upload">${icon('upload')} <span>Загрузить фото QR</span>
        <input type="file" accept="image/*" data-${kind}-image>
      </label>
    </div>
    <p class="scan-photo-tip">На компьютере можно перетащить фото в рамку или вставить его из буфера.</p>
    <p class="scan-status" role="status" data-${kind}-scan-status>${escapeHtml(message)}</p>
    ${kind === 'bike' ? `<button class="scan-number-jump" type="button" data-bike-use-number>${icon('search')} Ввести номер с рамы</button>` : ''}
  </section>`;
}

function guideCrop(video, guide) {
  const { videoWidth, videoHeight } = video;
  const viewport = video.getBoundingClientRect();
  const region = guide.getBoundingClientRect();
  if (!videoWidth || !videoHeight || !viewport.width || !viewport.height) return null;
  const scale = Math.max(viewport.width / videoWidth, viewport.height / videoHeight);
  const left = viewport.left + (viewport.width - videoWidth * scale) / 2;
  const top = viewport.top + (viewport.height - videoHeight * scale) / 2;
  const padding = Math.max(10, region.width * .1);
  const x = Math.max(0, Math.floor((region.left - padding - left) / scale));
  const y = Math.max(0, Math.floor((region.top - padding - top) / scale));
  const width = Math.min(videoWidth, Math.ceil((region.right + padding - left) / scale)) - x;
  const height = Math.min(videoHeight, Math.ceil((region.bottom + padding - top) / scale)) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

export function mountQrCamera(panel, { kind, parse, onRead, invalid }) {
  const video = panel.querySelector('video');
  const idle = panel.querySelector(`[data-${kind}-camera-idle]`);
  const camera = panel.querySelector(`[data-${kind}-camera]`);
  const card = camera.closest('.scanner-card');
  const frame = card.querySelector('.scan-frame');
  const guides = card.querySelector('.scan-guides');
  const cameraLabel = camera.querySelector('span');
  const idleLabel = idle.querySelector('span');
  const imagePicker = panel.querySelector(`[data-${kind}-image]`);
  const status = panel.querySelector(`[data-${kind}-scan-status]`);
  const torch = panel.querySelector(`[data-${kind}-torch]`);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  let revision = 0;
  let opening = false;
  let stream;
  let timer;
  let hint;
  let checking = false;
  let readingPhoto = false;
  let rejectedValue;
  let crop;
  let frames = 0;
  function fitGuides() { crop = guideCrop(video, guides); }
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(fitGuides) : null;
  resize?.observe(video);
  video.addEventListener('resize', fitGuides);

  function announce(message, state) {
    if (status.textContent !== message) status.textContent = message;
    if (state) card.dataset.scanState = state;
  }

  function stopCamera() {
    revision++;
    opening = false;
    card.dataset.scanState = 'idle';
    checking = false;
    readingPhoto = false;
    rejectedValue = undefined;
    crop = null;
    frames = 0;
    clearInterval(timer);
    clearTimeout(hint);
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
    video.srcObject = null;
    video.hidden = true;
    idle.hidden = false;
    idleLabel.textContent = 'Камера выключена';
    cameraLabel.textContent = 'Открыть камеру';
    if (document.activeElement === torch) camera.focus();
    torch.hidden = true;
    torch.disabled = false;
    torch.setAttribute('aria-pressed', 'false');
  }
  function cameraEnded() {
    stopCamera();
    announce('Камера отключилась. Откройте её снова, загрузите фото QR или введите номер.', 'error');
  }
  function pauseInBackground() {
    if (!document.hidden || !opening) return;
    stopCamera();
    announce('Камера выключена, пока страница была в фоне. Нажмите «Открыть камеру», чтобы продолжить.', 'idle');
  }
  async function accept(value) {
    if (checking || value === rejectedValue) return;
    const token = revision;
    const isCurrent = () => token === revision && panel.isConnected;
    checking = true;
    try {
      const target = await parse(value, message => { if (isCurrent()) announce(message, 'pending'); });
      if (!isCurrent()) return;
      if (!target) {
        rejectedValue = value;
        announce(invalid, 'error');
        return;
      }
      stopCamera();
      onRead(target);
    } catch (error) {
      if (!isCurrent()) return;
      stopCamera();
      announce(error.message, 'error');
    } finally {
      if (isCurrent()) checking = false;
    }
  }
  function decodeImage(source, width, height, decode, limit, inversionAttempts, area) {
    const region = area ?? { x: 0, y: 0, width, height };
    const scale = Math.min(1, limit / Math.max(region.width, region.height));
    canvas.width = Math.max(1, Math.round(region.width * scale));
    canvas.height = Math.max(1, Math.round(region.height * scale));
    context.drawImage(source, region.x, region.y, region.width, region.height, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    return decode(pixels.data, pixels.width, pixels.height, { inversionAttempts })?.data;
  }
  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      announce('Камера недоступна. Загрузите фото QR или введите номер.', 'error');
      return;
    }
    const token = ++revision;
    opening = true;
    idleLabel.textContent = 'Подключаем камеру…';
    cameraLabel.textContent = 'Остановить камеру';
    announce('Разрешите доступ к камере.', 'pending');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 720 } },
      });
      if (token !== revision) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      const track = media.getVideoTracks()[0];
      if (!track || track.readyState === 'ended') {
        cameraEnded();
        return;
      }
      track.addEventListener('ended', () => { if (token === revision) cameraEnded(); }, { once: true });
      const { default: decode } = await import('./jsqr.js');
      if (token !== revision) return;
      video.srcObject = media;
      video.hidden = false;
      idle.hidden = true;
      await video.play();
      if (token !== revision) return;
      const torchCapability = track.getCapabilities?.()?.torch;
      torch.hidden = !(torchCapability === true || Array.isArray(torchCapability) && torchCapability.includes(true) && torchCapability.includes(false));
      const prompt = 'Держите QR внутри рамки.';
      announce(prompt, 'live');
      fitGuides();
      hint = setTimeout(() => {
        if (status.textContent === prompt) announce('Поднесите QR ближе и уберите блики. Можно загрузить фото или ввести номер.');
      }, 7000);
      function scanFrame() {
        if (checking || !video.videoWidth || video.readyState < 2) return;
        try {
          const { videoWidth, videoHeight } = video;
          const area = crop && (frames++ % 4 !== 3) ? crop : null;
          const value = decodeImage(video, videoWidth, videoHeight, decode, 720, 'dontInvert', area);
          if (value) void accept(value);
        } catch {
          cameraEnded();
        }
      }
      timer = setInterval(scanFrame, 160);
      scanFrame();
    } catch (error) {
      if (token !== revision) return;
      stopCamera();
      const cameraFailure = {
        NotAllowedError: 'Нет доступа к камере.',
        NotFoundError: 'Камера не найдена.',
        NotReadableError: 'Не удалось включить камеру. Возможно, она занята другим приложением.',
      };
      const message = Object.hasOwn(cameraFailure, error?.name)
        ? cameraFailure[error.name] : 'Камеру не удалось открыть.';
      announce(message + ' Загрузите фото QR или введите номер.', 'error');
    }
  }
  async function scanFile(file) {
    stopCamera();
    const token = revision;
    const source = URL.createObjectURL(file);
    readingPhoto = true;
    announce('Читаем QR на фото…', 'pending');
    try {
      const image = new Image();
      image.src = source;
      const [{ default: decode }] = await Promise.all([import('./jsqr.js'), image.decode()]);
      if (token !== revision) return;
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      let value = decodeImage(image, width, height, decode, 1400, 'attemptBoth');
      if (!value && Math.max(width, height) > 1400) {
        const regionWidth = Math.ceil(width * .65);
        const regionHeight = Math.ceil(height * .65);
        for (const [x, y] of [[0, 0], [width - regionWidth, 0], [0, height - regionHeight], [width - regionWidth, height - regionHeight]]) {
          await new Promise(resolve => setTimeout(resolve, 0));
          if (token !== revision) return;
          value = decodeImage(image, width, height, decode, 1100, 'attemptBoth',
            { x, y, width: regionWidth, height: regionHeight });
          if (value) break;
        }
      }
      if (value) await accept(value);
      else announce('На фото не удалось прочитать QR. Загрузите более чёткое фото или введите номер.', 'error');
    } catch {
      if (token === revision) announce('Не удалось открыть фото QR. Попробуйте другое изображение или введите номер.', 'error');
    } finally {
      if (token === revision) readingPhoto = false;
      URL.revokeObjectURL(source);
    }
  }
  camera.addEventListener('click', () => {
    if (!opening) void openCamera();
    else {
      stopCamera();
      announce('', 'idle');
    }
  });
  imagePicker.addEventListener('change', () => {
    const file = imagePicker.files[0];
    if (file) void scanFile(file);
    imagePicker.value = '';
  });
  function acceptTransfer(files) {
    const image = [...files].find(file => file.type.startsWith('image/'));
    if (image) void scanFile(image);
    else if (files.length) announce('Выберите файл с фотографией QR-кода.', 'error');
  }
  frame.addEventListener('dragover', event => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    frame.dataset.dragging = '';
  });
  frame.addEventListener('dragleave', event => {
    if (!frame.contains(event.relatedTarget)) delete frame.dataset.dragging;
  });
  frame.addEventListener('drop', event => {
    delete frame.dataset.dragging;
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    acceptTransfer(event.dataTransfer.files);
  });
  function pastePhoto(event) {
    if (!panel.isConnected || panel.closest('main[inert]') ||
        event.target.closest?.('input:not([type=file]), textarea, [contenteditable]') ||
        !event.clipboardData?.files.length) return;
    event.preventDefault();
    acceptTransfer(event.clipboardData.files);
  }
  document.addEventListener('paste', pastePhoto);
  torch.addEventListener('click', async () => {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    const token = revision;
    const enabled = torch.getAttribute('aria-pressed') !== 'true';
    torch.disabled = true;
    try {
      await track.applyConstraints({ advanced: [{ torch: enabled }] });
      if (token !== revision) return;
      torch.setAttribute('aria-pressed', String(track.getSettings?.()?.torch ?? enabled));
    } catch {
      if (token === revision) announce('Фонарик недоступен. Добавьте света или загрузите фото QR.');
    } finally {
      if (token === revision) torch.disabled = false;
    }
  });
  document.addEventListener('visibilitychange', pauseInBackground);
  panel.addEventListener('velostation:camera-stop', () => {
    if (!opening && !readingPhoto) return;
    stopCamera();
    announce('', 'idle');
  });
  window.addEventListener('pagehide', stopCamera);
  return () => {
    resize?.disconnect();
    document.removeEventListener('paste', pastePhoto);
    video.removeEventListener('resize', fitGuides);
    document.removeEventListener('visibilitychange', pauseInBackground);
    window.removeEventListener('pagehide', stopCamera);
    stopCamera();
  };
}
