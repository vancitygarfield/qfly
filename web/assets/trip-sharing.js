import { brand, types } from './rentals.js';
import { escapeHtml, icon } from './views.js';

export function tripShareDialog({ type, duration, distance }) {
  const bike = types[type]?.name || 'Велосипед';
  const description = ['Моя поездка в «' + brand + '»', distance, duration].filter(Boolean).join(' · ');
  return `<dialog id="trip-share-dialog" class="rental-dialog trip-share-dialog" aria-labelledby="trip-share-title"
    data-bike-type="${escapeHtml(type)}" data-duration="${escapeHtml(duration)}" data-distance="${escapeHtml(distance)}" data-bike-name="${escapeHtml(bike)}">
    <header><div><h2 id="trip-share-title" tabindex="-1" autofocus>Карточка поездки</h2>
      <p>В карточку попадут тип велосипеда и показатели поездки.</p></div>
      <button type="button" class="station-nav-close" data-trip-share-close aria-label="Закрыть карточку">${icon('close')}</button></header>
    <div class="trip-share-preview" data-trip-share-preview><img alt="${escapeHtml(description)}" width="1080" height="1080" hidden></div>
    <div class="trip-share-actions">
      <button type="button" class="button button-dark" data-trip-share-send hidden>${icon('share')} Поделиться PNG</button>
      <a class="button button-outline" data-trip-share-save download hidden>${icon('download')} Скачать PNG</a>
      <button type="button" class="button button-outline" data-trip-share-retry hidden>${icon('refresh')} Повторить</button>
    </div>
    <p class="form-message" data-trip-share-status role="status"></p>
  </dialog>`;
}

export function mountTripSharing(root) {
  const trigger = root.querySelector('[data-trip-share-open]');
  if (!trigger) return;
  const dialog = root.querySelector('.trip-share-dialog');
  const preview = dialog.querySelector('[data-trip-share-preview]');
  const image = preview.querySelector('img');
  const close = dialog.querySelector('[data-trip-share-close]');
  const save = dialog.querySelector('[data-trip-share-save]');
  const send = dialog.querySelector('[data-trip-share-send]');
  const retry = dialog.querySelector('[data-trip-share-retry]');
  const status = dialog.querySelector('[data-trip-share-status]');
  let pending;
  let file;
  let objectUrl;
  let disposed = false;

  function prepare() {
    if (pending || file) return;
    preview.setAttribute('aria-busy', 'true');
    retry.hidden = true;
    status.textContent = 'Готовим карточку…';
    const { bikeType: type, bikeName: bike, duration, distance } = dialog.dataset;
    pending = import('./trip-card-image.js').then(module => module.createTripCard({ type, bike, duration, distance }))
      .then(result => {
        if (disposed) return;
        objectUrl = URL.createObjectURL(result);
        file = result;
        image.src = save.href = objectUrl;
        image.hidden = save.hidden = false;
        save.download = file.name;
        send.hidden = !navigator.canShare?.({ files: [file] }) || typeof navigator.share !== 'function';
        status.textContent = '';
      }).catch(() => {
        if (disposed) return;
        retry.hidden = false;
        status.textContent = 'Не удалось подготовить карточку.';
      }).finally(() => {
        pending = undefined;
        preview.removeAttribute('aria-busy');
      });
  }

  trigger.addEventListener('click', () => { dialog.showModal(); prepare(); });
  close.addEventListener('click', () => dialog.close());
  retry.addEventListener('click', prepare);
  send.addEventListener('click', async () => {
    if (!file || send.disabled) return;
    send.disabled = true;
    status.textContent = '';
    try {
      await navigator.share({ files: [file], title: 'Моя поездка · ' + brand });
    } catch (error) {
      if (error?.name !== 'AbortError') status.textContent = 'Можно скачать карточку и отправить её вручную.';
    } finally {
      send.disabled = false;
    }
  });
  save.addEventListener('click', () => { status.textContent = 'Карточка подготовлена для скачивания.'; });
  return () => {
    disposed = true;
    if (dialog.open) dialog.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
}
