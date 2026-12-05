import { openingHours, stationById } from './rentals.js';
import { stationDirections, stationMapPoint } from './station-links.js';
import { stationMeeting } from './station-meeting.js';
import { stationAddressImage } from './station-address-image.js';
import { escapeHtml, icon } from './views.js';

function navigationView(station, mode) {
  return `<header><span class="feature-icon">${icon('pin')}</span><div>
    <h2 id="station-nav-title" tabindex="-1" autofocus>${escapeHtml(station.name)}</h2><p>${escapeHtml(station.area)}</p></div>
    <button class="station-nav-close" type="button" aria-label="Закрыть маршрут">${icon('close')}</button></header>
    ${stationMeeting(station)}
    <fieldset class="price-period station-nav-mode"><legend>Способ передвижения</legend><div class="period-options">
      <label><input type="radio" name="station-nav-mode" value="walking"${mode === 'walking' ? ' checked' : ''}><span>Пешком</span></label>
      <label><input type="radio" name="station-nav-mode" value="bicycling"${mode === 'bicycling' ? ' checked' : ''}><span>На велосипеде</span></label>
    </div></fieldset>
    <div class="station-nav-links"><a class="button button-dark" data-station-nav-map href="${escapeHtml(stationDirections(station, mode))}" target="_blank" rel="noopener noreferrer">${icon('route')} Маршрут в Google Maps</a>
      <a class="button button-outline" href="${escapeHtml(stationMapPoint(station))}" target="_blank" rel="noopener noreferrer">${icon('map')} Точка в OpenStreetMap</a></div>
    <div class="station-nav-address"><label for="station-nav-point">Координаты станции</label><div>
      <input id="station-nav-point" data-station-nav-point type="text" readonly inputmode="none">
      <button type="button" class="button button-outline" data-copy-station-nav>Скопировать</button></div>
      ${openingHours ? `<p>${escapeHtml(openingHours)} · время Астаны</p>` : ''}</div>
    <button type="button" class="button button-outline" data-save-station-address>${icon('download')} Скачать адрес для офлайна</button>
    <p role="status" class="station-nav-status"></p>`;
}

export function mountStationNavigation(main) {
  if (!main.querySelector('[data-nav-station]') || !window.HTMLDialogElement?.prototype.showModal) return;
  let dialog;
  main.addEventListener('click', open);

  function open(event) {
    const trigger = event.target.closest('[data-nav-station]');
    if (!trigger || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const station = stationById(trigger.dataset.navStation);
    if (!Number.isFinite(station?.lat) || !Number.isFinite(station?.lon)) return;
    event.preventDefault();
    trigger.closest('[data-bike-scanner]')?.dispatchEvent(new Event('velostation:camera-stop'));
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'rental-dialog station-nav';
      dialog.setAttribute('aria-labelledby', 'station-nav-title');
      main.append(dialog);
    }
    if (dialog.open) return;
    const mode = trigger.dataset.navMode === 'bicycling' ? 'bicycling' : 'walking';
    dialog.innerHTML = navigationView(station, mode);
    const coordinates = `${station.lat.toFixed(6)}, ${station.lon.toFixed(6)}`;
    const field = dialog.querySelector('[data-station-nav-point]');
    const status = dialog.querySelector('.station-nav-status');
    field.value = coordinates;
    field.addEventListener('focus', () => field.select());
    dialog.querySelector('.station-nav-close').addEventListener('click', () => dialog.close());
    dialog.querySelector('.station-nav-mode').addEventListener('change', event => {
      dialog.querySelector('[data-station-nav-map]').href = stationDirections(station, event.target.value);
    });
    dialog.querySelector('[data-copy-station-nav]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(coordinates);
        status.textContent = 'Координаты скопированы.';
      } catch {
        if (!field.isConnected || !dialog.open) return;
        field.focus();
        field.select();
        status.textContent = 'Координаты выделены. Скопируйте их из поля.';
      }
    });
    dialog.querySelector('[data-save-station-address]').addEventListener('click', () => {
      try {
        const link = document.createElement('a');
        link.href = stationAddressImage(station, coordinates);
        link.download = `velostation-${station.id}.png`;
        dialog.append(link);
        link.click();
        link.remove();
        status.textContent = 'Картинка с адресом доступна в загрузках.';
      } catch {
        status.textContent = 'Не удалось создать картинку. Адрес и координаты можно сохранить снимком экрана.';
      }
    });
    dialog.showModal();
  }

  return () => {
    main.removeEventListener('click', open);
    if (dialog?.open) dialog.close();
  };
}
