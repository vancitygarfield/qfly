import { schemeProjector } from './geo.js';
import { maxGpxFileSize, readGpx } from './gpx-reader.js';
import { drawMapContext, isNearAstana } from './map-context.js';
import { mountRouteScrubber, routeScrubberView } from './route-scrubber.js';
import { distanceLabel } from './station-alternatives.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { icon } from './views.js';

const width = 560, height = 354;
const projected = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;

function viewerMarkup() {
  return `<dialog class="gpx-viewer" aria-labelledby="gpx-title" data-gpx-viewer>
    <header><div><h2 id="gpx-title" tabindex="-1" autofocus>Открыть маршрут GPX</h2>
        <p>Файл читается на этом устройстве.</p></div>
      <button class="bike-studio-close" type="button" data-gpx-close aria-label="Закрыть просмотр">${icon('close')}</button></header>
    <div class="gpx-drop" data-gpx-drop>
      <input class="sr-only" type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" aria-label="Файл GPX" tabindex="-1">
      <button class="button button-dark" type="button" data-gpx-pick>${icon('upload')} Выбрать файл GPX</button>
      <span>До 5 МБ. На компьютере файл можно перетащить сюда.</span></div>
    <p class="gpx-feedback" role="status" data-gpx-feedback></p>
    <section class="gpx-result" data-gpx-result aria-labelledby="gpx-track-name" hidden>
      <div class="gpx-result-head"><div><h3 id="gpx-track-name"></h3><p data-gpx-file></p></div>
        <button class="button button-outline" type="button" data-gpx-clear>Очистить</button></div>
      <label class="gpx-track-select" data-gpx-choose-track hidden>Маршрут в файле<select></select></label>
      <dl class="gpx-metrics"><div><dt>Длина по точкам</dt><dd data-gpx-distance></dd></div>
        <div><dt>Участки</dt><dd data-gpx-segments></dd></div><div><dt>Точки</dt><dd data-gpx-points></dd></div></dl>
      <div data-gpx-visual></div></section>
  </dialog>`;
}

function mountTrack(root, track) {
  const points = track.segments.flat();
  const project = schemeProjector(points, width, height);
  const first = project(points[0]), last = project(points.at(-1));
  const loop = Math.hypot(first[0] - last[0], first[1] - last[1]) < 14;
  const trace = track.segments.map(segment => 'M' + segment.map(point => projected(project(point))).join('L')).join('');
  const dot = (position, className) => `<circle class="${className}" cx="${position[0]}" cy="${position[1]}" r="7"/>`;
  root.innerHTML = mapStage({ label: 'Схема GPX', schemeLabel: 'Схема импортированного маршрута', schemeBadge: 'Схема GPX', localOnly: true,
    scheme: `<svg class="route-scheme" viewBox="0 0 ${width} ${height}" aria-hidden="true">
        <g data-map-context></g><path class="gpx-trace" d="${trace}" vector-effect="non-scaling-stroke"/>
        ${dot(first, 'gpx-start')}${loop ? '' : `<rect class="gpx-end" x="${last[0] - 7}" y="${last[1] - 7}" width="14" height="14" rx="2"/>`}<circle class="gpx-head" r="9" hidden/>
      </svg>`,
  }) + `<div class="gpx-map-key"><span><i></i>${loop ? 'Старт и финиш' : 'Старт'}</span>${loop ? '' : '<span><i></i>Финиш</span>'}</div>` + routeScrubberView('gpx-position');
  // Use only the bundled geography here. Tile requests can reveal a private trip's area.
  if (points.every(isNearAstana)) void drawMapContext(root.querySelector('[data-map-context]'), project, width, height);
  const viewport = mountMapViewport(root, undefined, undefined, { localOnly: true });
  const marker = root.querySelector('.gpx-head');
  const scrubber = mountRouteScrubber(root, point => {
    marker.toggleAttribute('hidden', !point);
    if (!point) return;
    const [x, y] = project(point);
    marker.setAttribute('cx', x.toFixed(1));
    marker.setAttribute('cy', y.toFixed(1));
  });
  scrubber.reset(track);
  return () => { scrubber.dispose(); viewport.destroy(); };
}

export function showGpxViewer(root, trigger) {
  root.insertAdjacentHTML('beforeend', viewerMarkup());
  const dialog = root.querySelector('[data-gpx-viewer]');
  const input = dialog.querySelector('input[type=file]');
  const pick = dialog.querySelector('[data-gpx-pick]');
  const drop = dialog.querySelector('[data-gpx-drop]');
  const feedback = dialog.querySelector('[data-gpx-feedback]');
  const result = dialog.querySelector('[data-gpx-result]');
  const choice = result.querySelector('[data-gpx-choose-track]');
  const select = choice.querySelector('select');
  const visual = result.querySelector('[data-gpx-visual]');
  let version = 0;
  let tracks;
  let disposeTrack;

  function announce(message, visuallyHidden = false) {
    feedback.classList.toggle('sr-only', visuallyHidden);
    feedback.textContent = message;
  }

  function choose(index) {
    const track = tracks[index];
    result.querySelector('h3').textContent = track.name;
    result.querySelector('[data-gpx-distance]').textContent = distanceLabel(track.path.length);
    result.querySelector('[data-gpx-segments]').textContent = track.segments.length;
    result.querySelector('[data-gpx-points]').textContent = track.points.toLocaleString('ru-KZ');
    disposeTrack?.();
    disposeTrack = mountTrack(visual, track);
  }

  async function load(file) {
    if (!file) return;
    const request = ++version;
    input.value = '';
    if (file.size > maxGpxFileSize) {
      announce('Файл больше 5 МБ. Выберите более короткий маршрут.');
      return;
    }
    announce('Читаем файл…');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (request !== version || !dialog.open) return;
      const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
        : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
      const data = readGpx(new TextDecoder(encoding).decode(bytes));
      tracks = data.tracks;
      const options = tracks.map((track, index) => new Option(track.name, index));
      select.replaceChildren(...options);
      choice.hidden = tracks.length === 1;
      result.querySelector('[data-gpx-file]').textContent = file.name;
      result.hidden = false;
      choose(0);
      announce(data.rejected ? 'Точки с неверными координатами пропущены (' + data.rejected + ').' : 'Маршрут открыт.', !data.rejected);
    } catch (error) {
      if (request === version && dialog.open) announce(error.message || 'Не удалось прочитать файл GPX.');
    }
  }

  pick.addEventListener('click', () => input.click());
  input.addEventListener('change', () => void load(input.files[0]));
  select.addEventListener('change', () => choose(Number(select.value)));
  for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, event => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    drop.dataset.dragging = '';
  });
  drop.addEventListener('dragleave', event => { if (!drop.contains(event.relatedTarget)) delete drop.dataset.dragging; });
  drop.addEventListener('drop', event => {
    delete drop.dataset.dragging;
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    if (event.dataTransfer.files.length === 1) void load(event.dataTransfer.files[0]);
    else announce('Откройте один файл GPX за раз.');
  });
  result.querySelector('[data-gpx-clear]').addEventListener('click', () => {
    version++;
    disposeTrack?.();
    disposeTrack = tracks = undefined;
    visual.replaceChildren();
    select.replaceChildren();
    result.querySelector('h3').textContent = '';
    result.querySelector('[data-gpx-file]').textContent = '';
    announce('Маршрут убран.', true);
    result.hidden = true;
    pick.focus();
  });

  function dispose() {
    if (!dialog.isConnected) return;
    version++;
    disposeTrack?.();
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  dialog.querySelector('[data-gpx-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', dispose, { once: true });
  trigger.focus({ preventScroll: true });
  dialog.showModal();
  return dispose;
}
