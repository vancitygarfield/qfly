import { types } from './rentals.js';
import { animateUpdate, motionAllowed } from './motion.js';
import { bikeStudioPoster, escapeHtml, icon } from './views.js';
import { dataSaverEnabled } from './data-saver.js';

const initialOrbit = '17deg 77deg 104%';
const viewerTag = 'model-viewer';
const modelGuide = 'Поверните модель или нажмите на точку, чтобы рассмотреть деталь.';
const modelParts = {
  city: [
    { id: 'frame', name: 'Низкая рама', detail: 'Низкая перекладина помогает при посадке и частых остановках.', point: '.12m .55m .035m', target: '.04m .53m 0m', orbit: '8deg 81deg 1.67m' },
    { id: 'rack', name: 'Багажник', detail: 'Площадка над задним колесом для небольших вещей, которые можно закрепить.', point: '-.54m .8m .09m', target: '-.53m .75m 0m', orbit: '-21deg 62deg 1.55m' },
    { id: 'brakes', name: 'Тормоза', detail: 'Тормозные рычаги находятся рядом с ручками руля. Проверьте работу обоих перед выездом.',
      point: '.428m 1.05m .264m', target: '.414m 1.029m .252m', orbit: '9deg 59deg 1.3m' },
  ],
  electric: [
    { id: 'battery', name: 'Аккумулятор', detail: 'Аккумулятор питает электропомощь. На модели он установлен на нижней трубе рамы.', point: '.21m .56m .055m', target: '.21m .565m .047m', orbit: '-8deg 78deg 1.48m' },
    { id: 'motor', name: 'Электромотор', detail: 'Мотор помогает крутить педали, например на подъёмах. Здесь он расположен рядом с педалями.', point: '-.004m .352m .08m', target: '-.004m .353m 0m', orbit: '17deg 72deg 1.45m' },
    { id: 'display', name: 'Дисплей', detail: 'На дисплее электровелосипеда обычно видны заряд и режим помощи. Проверьте заряд перед стартом.',
      point: '.421m 1.028m 0m', normal: '0m 1m 0m', target: '.421m 1.013m 0m', orbit: '-28deg 37deg 1.18m' },
  ],
};
let renderer;
let rendererRetry = 0;
const modelRetries = new Map();

function loadRenderer() {
  if (customElements.get(viewerTag)) return Promise.resolve();
  renderer ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.type = 'module';
    const source = new URL('./model-viewer-v4-4-0.js', import.meta.url);
    if (rendererRetry) source.searchParams.set('retry', rendererRetry);
    script.src = source;
    const timer = setTimeout(failed, 15000);
    function failed() {
      clearTimeout(timer);
      script.remove();
      reject(Error('Не удалось подключить 3D-просмотр.'));
    }
    script.addEventListener('load', () => {
      if (!customElements.get(viewerTag)) return failed();
      clearTimeout(timer);
      resolve();
    }, { once: true });
    script.addEventListener('error', failed, { once: true });
    document.head.append(script);
  }).catch(error => { renderer = undefined; rendererRetry++; throw error; });
  return renderer;
}

function supports3D() {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

function studioView() {
  return `<dialog class="bike-studio" data-bike-studio aria-labelledby="bike-studio-title">
    <header><div><p>Обзор велосипеда</p><h2 id="bike-studio-title" tabindex="-1" autofocus></h2></div>
      <button type="button" class="bike-studio-close" data-studio-close aria-label="Закрыть обзор">${icon('close')}</button></header>
    <div class="bike-studio-modes" role="group" aria-label="Формат велообзора" data-studio-modes>
      <button type="button" data-studio-mode="single" aria-pressed="true">Обзор 3D</button>
      <button type="button" data-studio-mode="photo" aria-pressed="false">Крупные планы</button>
      <button type="button" data-studio-mode="compare" aria-pressed="false">Сравнение</button>
    </div>
    <div class="bike-studio-single" data-studio-single>
    <div class="bike-studio-stage">
      <img data-studio-poster alt="" width="880" height="560">
      <div data-studio-model></div>
    </div>
    <div class="bike-studio-toolbar">
      <p role="status" data-studio-status></p>
      <div class="bike-studio-controls" role="group" aria-label="Управление моделью" hidden>
        <button type="button" data-studio-turn="-1" aria-label="Повернуть влево">${icon('arrow')}</button>
        <button type="button" data-studio-reset aria-label="Вернуть исходный вид">${icon('refresh')}</button>
        <button type="button" data-studio-turn="1" aria-label="Повернуть вправо">${icon('arrow')}</button>
        <button type="button" data-studio-zoom="out" aria-label="Отдалить модель"><span aria-hidden="true">−</span></button>
        <button type="button" data-studio-zoom="in" aria-label="Приблизить модель">${icon('plus')}</button>
        <button type="button" data-studio-auto aria-pressed="false">${icon('refresh')} Автообзор</button>
      </div>
      <button type="button" class="button button-outline" data-studio-overview hidden>Весь велосипед</button>
      <button type="button" class="button button-outline" data-studio-retry hidden>Повторить загрузку 3D</button>
    </div>
    <section class="bike-studio-parts" aria-label="Детали велосипеда">
      <div role="group" aria-label="Рассмотреть деталь" data-studio-parts></div>
      <p role="status" data-studio-part-info hidden></p>
    </section>
    <footer><div><strong data-studio-price hidden></strong>
      <p>Модель для сравнения. Внешний вид велосипеда на станции может отличаться.</p></div>
      <a class="button button-dark" data-studio-book hidden>К бронированию ${icon('arrow')}</a></footer>
    </div>
    <div class="bike-studio-comparison" data-studio-comparison hidden></div>
  </dialog>`;
}

function studioOffer(kind, card) {
  const rate = card?.querySelector('.bike-rate');
  const each = rate?.querySelector('[data-bike-unit]:not([hidden])');
  return { kind, name: types[kind].name, description: types[kind].description,
    charge: rate?.querySelector('strong')?.textContent ?? '', terms: rate?.querySelector('span')?.textContent ?? '', unit: each?.textContent ?? '',
    target: card?.querySelector('[data-bike-card-action]')?.getAttribute('href') };
}

function comparisonCard(offer) {
  return `<article class="bike-compare-card" data-compare-bike="${escapeHtml(offer.kind)}">
    <div class="bike-compare-picture">${bikeStudioPoster(offer.kind)}</div>
    <div class="bike-compare-info"><h3>${escapeHtml(offer.name)}</h3><p>${escapeHtml(offer.description)}</p>
      <div class="bike-rate"><strong>${escapeHtml(offer.charge)}</strong><span>${escapeHtml(offer.terms)}</span>${offer.unit ? `<small>${escapeHtml(offer.unit)}</small>` : ''}</div></div>
    <div class="bike-compare-actions">
      <button class="button button-outline" type="button" data-compare-overview="${escapeHtml(offer.kind)}" aria-label="Обзор 3D · ${escapeHtml(offer.name)}">${icon('cube')} 3D</button>
      <a class="button button-dark" href="${escapeHtml(offer.target)}" aria-label="Выбрать велосипед: ${escapeHtml(offer.name)}">Выбрать ${icon('arrow')}</a>
    </div></article>`;
}

export function createBikeStudio(main) {
  const offerCards = new Map(Array.from(main.querySelectorAll('.bike-card[data-bike-type]'))
    .filter(card => Object.hasOwn(modelParts, card.dataset.bikeType)).map(card => [card.dataset.bikeType, card]));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let dialog;
  let viewer;
  let revision = 0;
  let timer;
  let bike;
  let selected;
  let mode;

  function clearModel() {
    revision++;
    clearTimeout(timer);
    turntable(false);
    viewer?.remove();
    viewer = undefined;
  }

  function bindDialog() {
    main.insertAdjacentHTML('beforeend', studioView());
    dialog = main.querySelector('[data-bike-studio]');
    dialog.querySelector('[data-studio-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (!dialog.open) clearModel(); });
    dialog.querySelector('[data-studio-overview]').addEventListener('click', () => {
      const previous = dialog.querySelector('[data-studio-part][aria-pressed="true"]');
      selectPart(undefined);
      previous?.focus({ preventScroll: true });
    });
    dialog.querySelector('.bike-studio-controls').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!viewer || !button) return;
      if (button.hasAttribute('data-studio-auto')) {
        const start = !viewer.autoRotate;
        if (start && selected != null) selectPart(undefined);
        turntable(start);
        return;
      }
      turntable(false);
      if (button.hasAttribute('data-studio-reset')) {
        selectPart(undefined);
      } else if (button.hasAttribute('data-studio-zoom')) {
        const orbit = viewer.getCameraOrbit();
        const scale = button.dataset.studioZoom === 'in' ? .8 : 1.25;
        viewer.cameraOrbit = `${orbit.theta}rad ${orbit.phi}rad ${orbit.radius * scale}m`;
      } else {
        const orbit = viewer.getCameraOrbit();
        viewer.cameraOrbit = `${orbit.theta + Number(button.dataset.studioTurn) * Math.PI / 6}rad ${orbit.phi}rad ${orbit.radius}m`;
      }
      if (!motionAllowed()) viewer.jumpCameraToGoal();
    });
    dialog.querySelector('[data-studio-parts]').addEventListener('click', event => {
      const button = event.target.closest('[data-studio-part]');
      if (button) {
        const index = Number(button.dataset.studioPart);
        selectPart(index === selected ? undefined : index);
      }
    });
    dialog.querySelector('[data-studio-modes]').addEventListener('click', event => {
      const button = event.target.closest('[data-studio-mode]');
      if (button && mode !== button.dataset.studioMode) showMode(button.dataset.studioMode);
    });
    dialog.querySelector('[data-studio-comparison]').addEventListener('click', event => {
      const button = event.target.closest('[data-compare-overview]');
      if (!button) return;
      chooseBike(button.dataset.compareOverview, offerCards.get(button.dataset.compareOverview));
      showMode('single');
      dialog.querySelector('h2').focus({ preventScroll: true });
    });
  }

  function turntable(enabled) {
    if (!viewer?.loaded) return;
    const active = Boolean(enabled && !motion.matches && !document.hidden);
    viewer.autoRotate = active;
    dialog.querySelector('[data-studio-auto]').setAttribute('aria-pressed', String(active));
    const status = dialog.querySelector('[data-studio-status]');
    status.textContent = active ? 'Модель вращается. Нажмите «Автообзор» или поверните велосипед вручную, чтобы остановить.' : modelGuide;
  }

  function updateMotion() {
    const auto = dialog?.querySelector('[data-studio-auto]');
    if (auto) auto.hidden = motion.matches;
    if (motion.matches && viewer?.autoRotate) turntable(false);
  }

  function stopInBackground() {
    if (document.hidden && viewer?.autoRotate) turntable(false);
  }

  function aim(part) {
    if (!viewer?.loaded) return;
    viewer.cameraTarget = part?.target ?? 'auto auto auto';
    viewer.cameraOrbit = part?.orbit ?? initialOrbit;
    viewer.fieldOfView = '33deg';
    if (!motionAllowed()) viewer.jumpCameraToGoal();
  }

  function paintPoster() {
    const poster = dialog.querySelector('[data-studio-poster]');
    const overview = dialog.querySelector('[data-studio-overview]');
    const part = bike.parts[selected];
    overview.hidden = poster.hidden || !part;
    if (poster.hidden) return;
    const file = part ? `studio-detail-${bike.kind}-${part.id}.webp` : `studio-bike-${bike.kind}.webp`;
    const source = new URL('./' + file, import.meta.url).href;
    if (poster.src !== source) poster.src = source;
    poster.alt = part ? 'Крупный план · ' + part.name : 'Изображение модели · ' + bike.name;
    poster.toggleAttribute('data-detail', Boolean(part));
  }

  function selectPart(index) {
    if (viewer?.autoRotate) turntable(false);
    viewer?.resetTurntableRotation();
    const changed = selected !== index;
    selected = index;
    const part = bike.parts[selected];
    for (const button of dialog.querySelectorAll('[data-studio-part]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.studioPart) === selected));
    }
    for (const hotspot of viewer?.querySelectorAll('[data-part-point]') ?? []) {
      hotspot.toggleAttribute('data-selected', hotspot.slot === 'hotspot-' + part?.id);
    }
    const description = dialog.querySelector('[data-studio-part-info]');
    description.hidden = !part;
    description.textContent = part?.detail ?? '';
    if (part && changed) animateUpdate(description);
    paintPoster();
    aim(part);
  }

  async function showModel(loadOnRequest = false) {
    const { kind, name, parts } = bike;
    clearModel();
    const attempt = revision;
    const retries = modelRetries.get(kind) ?? 0;
    const poster = dialog.querySelector('[data-studio-poster]');
    const model = dialog.querySelector('[data-studio-model]');
    const status = dialog.querySelector('[data-studio-status]');
    const controls = dialog.querySelector('.bike-studio-controls');
    const retry = dialog.querySelector('[data-studio-retry]');
    const current = () => attempt === revision && dialog.open && dialog.isConnected;
    poster.hidden = false;
    controls.hidden = retry.hidden = true;
    model.removeAttribute('data-ready');
    paintPoster();
    retry.onclick = () => void showModel(true);
    if (dataSaverEnabled() && !loadOnRequest) {
      status.textContent = 'Включена экономия трафика. Можно рассмотреть изображение или загрузить 3D.';
      retry.textContent = 'Загрузить 3D';
      retry.hidden = false;
      return;
    }
    retry.textContent = 'Повторить загрузку 3D';
    status.textContent = 'Загружаем модель…';

    function unavailable(message, canRetry) {
      if (!current()) return;
      clearModel();
      model.removeAttribute('data-ready');
      poster.hidden = false;
      paintPoster();
      controls.hidden = true;
      status.textContent = message;
      retry.hidden = !canRetry;
      if (canRetry) modelRetries.set(kind, retries + 1);
    }

    if (!supports3D()) {
      unavailable('Этот браузер показывает изображение модели.', false);
      return;
    }

    try {
      await loadRenderer();
      if (!current()) return;
      const element = document.createElement(viewerTag);
      viewer = element;
      for (const [key, value] of Object.entries({
        alt: 'Трёхмерная модель · ' + name, 'camera-controls': '', 'disable-pan': '', 'disable-tap': '',
        'camera-orbit': initialOrbit, 'field-of-view': '33deg', 'interaction-prompt': 'none', 'touch-action': 'pan-y',
        'min-camera-orbit': 'auto auto .87m',
        'auto-rotate-delay': '0', 'rotation-per-second': '20deg',
        'environment-image': 'neutral', 'shadow-intensity': '.82', exposure: '1.04', loading: 'eager',
        ...(!motionAllowed() ? { 'interpolation-decay': '0' } : {}),
      })) element.setAttribute(key, value);
      for (const [index, part] of parts.entries()) {
        const point = document.createElement('span');
        point.className = 'bike-studio-point';
        point.slot = 'hotspot-' + part.id;
        point.setAttribute('aria-hidden', 'true');
        point.setAttribute('data-position', part.point);
        point.setAttribute('data-normal', part.normal ?? '0m 0m 1m');
        point.setAttribute('data-visibility-attribute', 'visible');
        point.setAttribute('data-part-point', '');
        point.addEventListener('click', event => {
          event.stopPropagation();
          selectPart(index === selected ? undefined : index);
          dialog.querySelector(`[data-studio-part="${index}"]`).focus({ preventScroll: true });
        });
        element.append(point);
      }
      element.addEventListener('camera-change', event => {
        if (element.autoRotate && event.detail?.source === 'user-interaction') turntable(false);
      });
      element.addEventListener('load', () => {
        if (!current()) return;
        clearTimeout(timer);
        status.textContent = modelGuide;
        model.dataset.ready = '';
        poster.hidden = true;
        controls.hidden = false;
        updateMotion();
        selectPart(selected);
        if (!motionAllowed()) element.jumpCameraToGoal();
      }, { once: true });
      element.addEventListener('error', () => unavailable('3D не загрузилось. Можно рассмотреть изображение.', true), { once: true });
      timer = setTimeout(() => unavailable('Загрузка заняла больше времени. Доступно изображение модели.', true), 18000);
      model.append(element);
      const source = new URL('./studio-bike-' + kind + '.glb', import.meta.url);
      if (retries) source.searchParams.set('retry', retries);
      element.src = source.href;
    } catch {
      unavailable('3D не загрузилось. Можно рассмотреть изображение.', true);
    }
  }

  function chooseBike(kind, card) {
    const parts = modelParts[kind];
    const offer = studioOffer(kind, card);
    bike = { ...offer, parts };
    dialog.querySelector('[data-studio-poster]').hidden = false;
    dialog.querySelector('[data-studio-parts]').innerHTML = bike.parts.map((part, index) =>
      `<button type="button" data-studio-part="${index}" aria-pressed="false">${escapeHtml(part.name)}</button>`).join('');
    selectPart(undefined);
    const action = dialog.querySelector('[data-studio-book]');
    const price = dialog.querySelector('[data-studio-price]');
    price.textContent = offer.charge + offer.terms;
    price.hidden = !price.textContent;
    action.hidden = !offer.target;
    if (offer.target) action.setAttribute('href', offer.target);
    else action.removeAttribute('href');
  }

  function showMode(next) {
    mode = next;
    const compare = mode === 'compare';
    const stage = dialog.querySelector('[data-studio-single]');
    const panel = dialog.querySelector('[data-studio-comparison]');
    dialog.querySelector('h2').textContent = compare ? 'Сравнить велосипеды' : bike.name;
    dialog.querySelector('header p').hidden = compare;
    for (const button of dialog.querySelectorAll('[data-studio-mode]')) button.setAttribute('aria-pressed', String(button.dataset.studioMode === mode));
    stage.hidden = compare;
    panel.hidden = !compare;
    if (compare) {
      clearModel();
      panel.innerHTML = [...offerCards].map(([kind, card]) => comparisonCard(studioOffer(kind, card))).join('')
        + '<p class="bike-compare-note">Внешний вид велосипеда на станции может отличаться.</p>';
      animateUpdate(panel);
    } else if (mode === 'photo') {
      clearModel();
      dialog.querySelector('[data-studio-model]').removeAttribute('data-ready');
      dialog.querySelector('[data-studio-poster]').hidden = false;
      dialog.querySelector('[data-studio-retry]').hidden = true;
      dialog.querySelector('.bike-studio-controls').hidden = true;
      dialog.querySelector('[data-studio-status]').textContent = 'Выберите деталь, чтобы рассмотреть её крупным планом.';
      paintPoster();
    } else void showModel();
  }

  function open(trigger) {
    if (!trigger || dialog?.open) return;
    const compare = trigger.hasAttribute('data-bike-compare');
    const kind = compare ? offerCards.keys().next().value : trigger.dataset.bikeInspect;
    if (!Object.hasOwn(modelParts, kind) || !types[kind] || compare && offerCards.size < 2) return;
    if (!dialog) bindDialog();
    clearModel();
    chooseBike(kind, compare ? offerCards.get(kind) : trigger.closest('[data-bike-type]'));
    dialog.querySelector('[data-studio-mode="compare"]').hidden = offerCards.size < 2;
    trigger.focus({ preventScroll: true });
    dialog.showModal();
    showMode(compare ? 'compare' : 'single');
  }

  motion.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', stopInBackground);
  function dispose() {
    motion.removeEventListener('change', updateMotion);
    document.removeEventListener('visibilitychange', stopInBackground);
    clearModel();
    if (dialog?.open) dialog.close();
  }
  return { open, dispose };
}
