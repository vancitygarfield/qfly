import { api, remoteOffline } from './api.js';
import { bookingGroupLimit, brand, formatSlot, formatTime, money, openingHours, stations, stationById, types } from './rentals.js';
import { bikeOptions, bikeType, hourOptions, mountRentalPeriod, options, rentalHours } from './rental-fields.js';
import { escapeHtml, icon } from './views.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { animateUpdate, motionAllowed } from './motion.js';
import { distanceKm, stationProjector } from './geo.js';
import { shareOrCopy } from './sharing.js';
import { stationDirections } from './station-links.js';
import { meetingNote, stationMeeting } from './station-meeting.js';
import { alternativeDetails, distanceLabel, stationAlternatives, stationStockLabel, stockAt, stockCacheLifetime, stockRefreshDelay } from './station-alternatives.js';
import { quantityOf } from './booking-group-data.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';
import { routesFromCatalog } from './route-catalog.js';
import { mountStationDirectory } from './station-directory.js';
import { drawMapContext, mapContextSvg } from './map-context.js';

const nearbyViewLimit = 15;
const stockCache = new Map();

function stationScheme() {
  const project = stationProjector(stations);
  const pins = stations.map(station => {
    const [x,y] = project([station.lat, station.lon]);
    return `<button type="button" class="station-pin scheme-pin" data-station="${escapeHtml(station.id)}"
      style="left:${x}%;top:${y}%" aria-label="${escapeHtml(station.name)}" aria-pressed="false">${icon('bike')}</button>`;
  });
  return `<div class="scheme-stations">${mapContextSvg(100, 100)}${pins.join('')}<span class="scheme-my-location" data-scheme-location hidden role="img" aria-label="Вы здесь"></span></div>`;
}
export function stationsView(params, user) {
  const station = stations.find(({ id }) => id === params.get('station')) ?? stations[0];
  const quantity = quantityOf(params.get('quantity'), bookingGroupLimit);
  const immediate = quantity === 1 && (params.get('mode') === 'now' || !params.has('mode') && !params.has('start'));
  return `<section class="container page station-page" data-station-view data-station-id="${station.id}" data-start="${Number(params.get('start'))}">
    <header class="station-heading">
      <h1>Станции Астаны</h1>
      <p class="lead">Свободные велосипеды сейчас и станции для брони заранее.</p>
      <div class="station-heading-symbol" aria-hidden="true">${icon('pin')}</div>
    </header>
    <div class="card station-tools">
      <div class="period-options station-modes" role="group" aria-label="Когда начать поездку">
        <label><input type="radio" name="station-mode" value="now"${immediate ? ' checked' : ''}${quantity > 1 ? ' disabled' : ''}><span>${icon('bolt')} Сейчас</span></label>
        <label><input type="radio" name="station-mode" value="planned"${immediate ? '' : ' checked'}><span>${icon('calendar')} На время</span></label>
      </div>
      ${bookingGroupLimit > 1 ? `<p class="station-group-note" data-station-group-note${quantity === 1 ? ' hidden' : ''}>Для группы выберите время выдачи.</p>` : ''}
      <details class="station-settings" open>
        <summary><span>${icon('calendar')} Велосипед и время</span><small data-filter-summary></small><i class="history-chevron" aria-hidden="true"></i></summary>
        <form class="form-grid station-filters" data-station-filters aria-label="Подбор велосипеда">
          <label>Тип велосипеда<select name="type">${options(bikeOptions(), bikeType(params.get('type')))}</select></label>
          <label>Длительность<select name="hours">${options(hourOptions(), rentalHours(params.get('hours')))}</select></label>
          ${bookingGroupLimit > 1 ? `<label>Велосипедов<select name="quantity">${options(Array.from({ length: bookingGroupLimit }, (_, index) => [index + 1, String(index + 1)]), quantity)}</select></label>` : ''}
          <label data-schedule-field${immediate ? ' hidden' : ''}>Дата<select name="date"></select></label>
          <label data-schedule-field${immediate ? ' hidden' : ''}>Начало<select name="startsAt"></select></label>
        </form>
      </details>
      <div class="station-results">
        <p class="slot-caption" role="status">${icon('clock')} <span data-availability-status>Проверяем наличие…</span></p>
        <button class="button button-outline" type="button" data-retry-availability hidden>Повторить</button>
        <button class="button button-outline" type="button" data-refresh-stock aria-label="Обновить наличие" hidden>${icon('refresh')} Обновить</button>
        <button class="button button-outline nearby-button" type="button" data-find-nearby disabled>
          ${icon('locate')} <span data-nearby-label>Найти рядом</span>
        </button>
      </div>
      <p class="nearby-status" role="status" data-nearby-status></p>
    </div>
    <div class="station-display" role="group" aria-label="Вид станций">
      <button type="button" data-station-display-choice="map" aria-pressed="true">${icon('map')} Карта</button>
      <button type="button" data-station-display-choice="list" aria-pressed="false">${icon('overview')} Список</button>
    </div>
    <div class="station-layout" data-station-display="map">
      <div class="card map-panel">
        <section class="map-selection" aria-labelledby="selected-station">
          <div class="map-selection-place">
            <span class="feature-icon">${icon('pin')}</span>
            <div><h2 id="selected-station" data-selected-station tabindex="-1"></h2><p class="muted" data-selected-area></p>
              <p class="station-distance" data-selected-distance></p>
              <div class="station-selected-terms">
                <span class="selection-availability" data-selected-availability></span>
                <span class="station-selected-price" data-selected-price hidden></span>
              </div></div>
          </div>
          <a class="button button-primary" id="selected-station-book" data-selected-book aria-disabled="true">К бронированию</a>
          <p class="station-pause-message" data-selected-pause role="status" hidden></p>
          ${stationMeeting(station, true)}
          <ul class="station-alternatives" data-station-alternatives aria-label="Доступные варианты проката" hidden></ul>
          <div class="station-links">
            <a class="button button-outline" data-station-directions data-nav-station="${escapeHtml(station.id)}" aria-haspopup="dialog" href="${escapeHtml(stationDirections(station, 'walking'))}" target="_blank" rel="noopener noreferrer">${icon('route')} Как добраться</a>
            <button class="button button-outline" type="button" data-share-station>${icon('share')} Поделиться</button>
          </div>
          <details class="route-related-panel station-routes" data-station-routes hidden>
            <summary><span class="feature-icon">${icon('route')}</span><strong>Маршруты от станции</strong><i class="history-chevron" aria-hidden="true"></i></summary>
            <ul aria-label="Маршруты от выбранной станции"></ul>
          </details>
          <button type="button" class="station-list-jump" data-station-list-jump>${icon('arrow')} К списку станций</button>
          <p class="station-share-status" role="status" data-station-share-status></p>
          <label class="station-share-copy" data-station-share-copy hidden>Ссылка на станцию<textarea rows="2" readonly></textarea></label>
        </section>
        <div class="my-location" data-my-location hidden>
          <span class="my-location-here"><i aria-hidden="true"></i> Вы здесь <small data-location-accuracy></small></span>
          <span class="my-location-outside">Ваша геопозиция за пределами схемы станций.</span>
          <span class="my-location-far">До станций Астаны больше ${nearbyViewLimit} км по прямой.</span>
          <button type="button" class="button button-outline" data-hide-location>Скрыть геопозицию</button>
        </div>
        ${mapStage({
          label: 'Карта станций Астаны',
          schemeLabel: 'Схема станций',
          labelSelectedPin: true,
          scheme: stationScheme(),
        })}
      </div>
      <aside class="card station-sidebar" aria-labelledby="station-list-title">
        <h2 id="station-list-title" tabindex="-1">Пункты проката</h2>
        <p class="station-distance-note" data-distance-note hidden>Расстояния по прямой от вас</p>
        <div class="station-list-tools">
          <label class="station-search"><span class="sr-only">Поиск станций</span>${icon('search')}
            <input type="search" data-station-search placeholder="Название или адрес" maxlength="100" autocomplete="off"></label>
          <label class="station-order"><span>Сортировка</span><select data-station-order aria-label="Сортировка станций">
            <option value="name">По названию</option><option value="stock" disabled>По наличию</option><option value="distance" hidden disabled>Ближайшие</option>
          </select></label>
          <div class="station-refinements">
            <label class="station-stock-filter"><input type="checkbox" data-station-stock-filter disabled><span>Есть свободные</span></label>
            ${user?.role === 'customer' ? '<label class="station-stock-filter station-favorite-filter"><input type="checkbox" data-station-favorite-filter><span>Избранные</span></label>' : ''}
          </div>
        </div>
        <p class="station-search-status" role="status" data-station-search-status></p>
        <div class="station-list">
          ${stations.map((station) => `<div class="station-list-item">
            <button class="station-card" type="button" data-station="${escapeHtml(station.id)}" aria-pressed="false">
              <span class="station-card-icon">${icon('pin')}</span>
              <span class="station-card-place"><strong>${escapeHtml(station.name)}</strong><span>${escapeHtml(station.area)}</span><small class="station-distance" data-station-distance></small></span>
              <span class="station-counts" data-station-count>Проверяем наличие…</span>
            </button>
            ${user?.role === 'customer' ? `<button class="favorite-button" type="button"
              data-favorite-station="${station.id}" aria-pressed="false" aria-label="Избранное, ${escapeHtml(station.name)}">
              ${icon('heart')}
            </button>` : ''}
          </div>`).join('')}
        </div>
        <div class="station-search-empty" data-station-search-empty hidden>
          <p>По этим условиям станции не найдены.</p>
          <button type="button" class="button button-outline" data-station-search-reset>Сбросить поиск и фильтр</button>
        </div>
        <p class="favorites-feedback" role="status" data-favorites-feedback></p>
        ${user ? '' : '<a class="favorites-login" href="/auth/login?next=%2Fstations" data-favorites-login>Войти, чтобы сохранять станции</a>'}
      </aside>
    </div>
  </section>`;
}
export function mountStationMap(root, href, user) {
  const widget = root.querySelector('[data-station-view]');
  if (!widget) return () => {};
  const buttons = widget.querySelectorAll('[data-station]');
  const filters = widget.querySelector('[data-station-filters]');
  widget.querySelector('.station-settings').open = !matchMedia('(max-width: 46rem)').matches;
  const filterSummary = widget.querySelector('[data-filter-summary]');
  const availabilityStatus = widget.querySelector('[data-availability-status]');
  const retry = widget.querySelector('[data-retry-availability]');
  const refreshNow = widget.querySelector('[data-refresh-stock]');
  const modes = widget.querySelector('.station-modes');
  const nowChoice = modes.querySelector('[value="now"]');
  const plannedChoice = modes.querySelector('[value="planned"]');
  const groupNote = widget.querySelector('[data-station-group-note]');
  const scheduleFields = filters.querySelectorAll('[data-schedule-field]');
  const nearbyButton = widget.querySelector('[data-find-nearby]');
  const nearbyLabel = widget.querySelector('[data-nearby-label]');
  const nearbyStatus = widget.querySelector('[data-nearby-status]');
  const locationPanel = widget.querySelector('[data-my-location]');
  const locationAccuracy = locationPanel.querySelector('[data-location-accuracy]');
  const distanceNote = widget.querySelector('[data-distance-note]');
  const schemeLocation = widget.querySelector('[data-scheme-location]');
  const selectedDistance = widget.querySelector('[data-selected-distance]');
  const project = stationProjector(stations);
  void drawMapContext(widget.querySelector('[data-map-context]'), project, 100, 100, 58);
  const bookingLink = widget.querySelector('[data-selected-book]');
  const selectedPlace = widget.querySelector('.map-selection-place');
  const selection = widget.querySelector('.map-selection');
  const selectedName = selectedPlace.querySelector('[data-selected-station]');
  const directions = selection.querySelector('[data-station-directions]');
  const share = selection.querySelector('[data-share-station]');
  const shareStatus = selection.querySelector('[data-station-share-status]');
  const shareCopy = selection.querySelector('[data-station-share-copy]');
  const shareField = shareCopy.querySelector('textarea');
  const selectedCount = selectedPlace.querySelector('[data-selected-availability]');
  const selectedPrice = selectedPlace.querySelector('[data-selected-price]');
  const pauseStatus = selection.querySelector('[data-selected-pause]');
  const meeting = selection.querySelector('[data-station-meeting]');
  const alternatives = selection.querySelector('[data-station-alternatives]');
  const related = selection.querySelector('[data-station-routes]');
  const relatedList = related.querySelector('ul');
  const routes = routesFromCatalog();
  const favoriteButtons = widget.querySelectorAll('[data-favorite-station]');
  const favoritesFeedback = widget.querySelector('[data-favorites-feedback]');
  const favoritesLogin = widget.querySelector('[data-favorites-login]');
  const { read: readPeriod } = mountRentalPeriod(filters, Number(widget.dataset.start));
  const markers = new Map();
  const layout = widget.querySelector('.station-layout');
  const mapPanel = widget.querySelector('.map-panel');
  const sidebar = widget.querySelector('.station-sidebar');
  const compact = matchMedia('(max-width: 46rem)');
  const viewButtons = widget.querySelectorAll('[data-station-display-choice]');
  const viewSwitch = widget.querySelector('.station-display');
  const listTitle = widget.querySelector('#station-list-title');
  let selected = stationById(widget.dataset.stationId);
  let previousRouteStation;
  let period;
  let availability;
  let stockPhase;
  let stockUpdatedAt;
  let requestKey;
  let latestPauses;
  let stockTimer;
  let revision = 0;
  let disposed = false;
  let locating = false;
  let locationAttempt = 0;
  let myLocation;
  let renderMapLocation;
  let frameNearby = false;
  let favoriteIds = new Set(user?.favoriteStations);
  let savingFavorite = false;
  let sharingStation = false;
  let needsMapFit = false;
  const immediate = () => modes.querySelector('input:checked').value === 'now';
  const type = () => filters.elements.type.value;
  const quantity = () => quantityOf(filters.elements.quantity?.value, bookingGroupLimit);
  const remaining = (id, typeId = type()) => stockAt(availability?.counts, id, typeId);
  const pauseFor = station => stationPause(station, latestPauses, immediate() ? Date.now() : period?.startsAt || Date.now());
  const stockIsCurrent = () => stockPhase === 'current';
  const canFit = station => stockIsCurrent() && (remaining(station.id) ?? 0) >= quantity() && !pauseFor(station);
  const unavailableText = () => quantity() > 1 ? 'На это время нет станций с ' + quantity() + ' свободными велосипедами.'
    : immediate() ? 'Сейчас свободных велосипедов нет.' : 'На выбранное время свободных велосипедов нет.';
  const directory = mountStationDirectory(sidebar, {
    stationStock: remaining, stationPaused: pauseFor, hasStock: () => Boolean(availability), stockIsCurrent,
    favorites: () => favoriteIds, distances: () => myLocation?.distances, quantity,
  });

  async function shareSelectedStation() {
    if (sharingStation) return;
    const station = selected;
    const query = rentalQuery();
    const url = new URL(href('/stations?' + query), window.location.origin + window.location.pathname).href;
    sharingStation = true;
    share.setAttribute('aria-disabled', 'true');
    shareCopy.hidden = true;
    shareStatus.textContent = '';
    try {
      const text = [station.name, station.area].filter(Boolean).join(' · ');
      const result = await shareOrCopy({ title: brand, text, url }, url);
      if (disposed || selected !== station) return;
      if (result === 'copied') shareStatus.textContent = 'Ссылка на станцию скопирована.';
      if (result === 'manual' || result === 'cancelled') {
        shareField.value = url;
        shareCopy.hidden = false;
        if (result === 'manual') {
          shareField.focus();
          shareField.select();
        }
      }
    } finally {
      sharingStation = false;
      share.removeAttribute('aria-disabled');
    }
  }
  function rentalQuery() {
    const count = quantity();
    return new URLSearchParams({ station: selected.id, type: type(), ...(count > 1 ? { quantity: count } : {}),
      ...(immediate() ? { mode: 'now' } : { mode: 'planned', start: period.startsAt }), hours: period.hours });
  }
  function syncStationLink(remember = true) {
    const next = '/stations?' + rentalQuery();
    if (remember) window.history.replaceState(window.history.state, '', href(next));
    if (favoritesLogin) favoritesLogin.href = href('/auth/login?' + new URLSearchParams({ next }));
  }
  function paintFavorites() {
    for (const button of favoriteButtons) {
      const saved = favoriteIds.has(button.dataset.favoriteStation);
      button.setAttribute('aria-pressed', String(saved));
      button.setAttribute('aria-disabled', String(savingFavorite));
      button.title = saved ? 'Убрать из избранного' : 'Добавить в избранное';
    }
    directory.paint();
  }
  async function toggleFavorite(id) {
    if (savingFavorite) return;
    const saved = !favoriteIds.has(id);
    const name = stationById(id).name;
    savingFavorite = true;
    paintFavorites();
    favoritesFeedback.textContent = 'Сохраняем…';
    try {
      favoriteIds = new Set(await api.setFavoriteStation(id, saved));
      if (!disposed) {
        favoritesFeedback.textContent = saved ? '«' + name + '» добавлена в избранное.' : '«' + name + '» удалена из избранного.';
        animateUpdate(favoritesFeedback);
      }
    } catch (error) {
      if (!disposed) favoritesFeedback.textContent = error.message;
    } finally {
      savingFavorite = false;
      if (!disposed) paintFavorites();
    }
  }
  function paintNearbyButton() {
    nearbyButton.disabled = locating;
    nearbyLabel.textContent = locating ? 'Ищем станцию…' : 'Найти рядом';
  }
  function clearNearby() {
    locationAttempt++;
    locating = false;
    frameNearby = false;
    nearbyStatus.textContent = '';
    paintNearbyButton();
  }
  function paintDistances() {
    selectedDistance.textContent = myLocation ? '≈ ' + distanceLabel(myLocation.distances.get(selected.id)) + ' по прямой' : '';
  }
  function paintLocation() {
    locationPanel.hidden = !myLocation;
    distanceNote.hidden = !myLocation;
    schemeLocation.hidden = true;
    if (myLocation) {
      const [x,y] = project(myLocation.location);
      const onScheme = x >= 0 && x <= 100 && y >= 0 && y <= 100;
      locationPanel.dataset.location = myLocation.far ? 'far' : onScheme ? 'within' : 'outside';
      schemeLocation.hidden = !onScheme || myLocation.far;
      schemeLocation.style.left = x + '%';
      schemeLocation.style.top = y + '%';
      locationAccuracy.textContent = myLocation.accuracy
        ? '· точность около ' + distanceLabel(myLocation.accuracy / 1000) : '';
    }
    renderMapLocation?.();
    paintDistances();
    directory.paint();
  }
  function selectNearbyStation() {
    const available = stations.filter(canFit);
    let closest = selected;
    let bestDistance = Infinity;
    for (const station of available.length ? available : stations) {
      const distance = myLocation.distances.get(station.id);
      if (distance < bestDistance) {
        closest = station;
        bestDistance = distance;
      }
    }
    frameNearby = bestDistance <= nearbyViewLimit;
    select(closest.id, !frameNearby || !viewport.visible);
    if (frameNearby) renderMapLocation?.(true);
    syncStationLink();
    const heading = available.length ? 'Ближайшая свободная станция' : 'Ближайшая станция';
    const stock = available.length ? '' : stockIsCurrent() ? ' По вашему запросу свободных велосипедов не найдено.' : ' Наличие уточняется.';
    nearbyStatus.textContent = heading + ' — ' + closest.name + ' · ≈ ' + distanceLabel(bestDistance) + ' по прямой.' + stock;
    animateUpdate(nearbyStatus);
    if (listMode()) {
      selectedName.focus({ preventScroll: true });
      selection.scrollIntoView({ block:'nearest', behavior:motionAllowed() ? 'smooth' : 'instant' });
    }
  }
  async function findNearby() {
    if (locating) return;
    const geolocation = navigator.geolocation;
    if (!geolocation) {
      nearbyStatus.textContent = 'Геопозиция недоступна. Выберите станцию на карте.';
      return;
    }
    const attempt = ++locationAttempt;
    locating = true;
    nearbyStatus.textContent = 'Определяем местоположение…';
    paintNearbyButton();
    try {
      const { coords } = await new Promise((resolve, reject) => {
        geolocation.getCurrentPosition(resolve, reject, { maximumAge: 60_000, timeout: 10_000 });
      });
      if (disposed || attempt !== locationAttempt) return;
      const location = [coords.latitude, coords.longitude];
      if (!location.every(Number.isFinite) || Math.abs(location[0]) > 90 || Math.abs(location[1]) > 180) throw Error('Invalid geolocation');
      const distances = new Map(stations.map(station => [station.id, distanceKm(location, [station.lat, station.lon])]));
      const far = [...distances.values()].every(distance => distance > nearbyViewLimit);
      myLocation = { location, distances, far, accuracy: Number.isFinite(coords.accuracy) && coords.accuracy > 0 ? coords.accuracy : null };
      paintLocation();
      directory.showClosest();
      locating = false;
      paintNearbyButton();
      selectNearbyStation();
    } catch (error) {
      if (disposed || attempt !== locationAttempt) return;
      locating = false;
      paintNearbyButton();
      if (error.code === 1) {
        myLocation = undefined;
        paintLocation();
      }
      nearbyStatus.textContent = error.code === 1
        ? 'Доступ к геопозиции закрыт. Можно выбрать станцию на карте.'
        : 'Не удалось определить местоположение. Попробуйте ещё раз.';
    }
  }
  let alternativeMarkup = '';
  function paintAlternatives(remainingCount) {
    alternatives.hidden = !stockIsCurrent() || remainingCount == null || remainingCount >= quantity() && !pauseFor(selected);
    if (alternatives.hidden) return;
    const schedule = rentalQuery();
    schedule.set('mode', 'schedule');
    const choices = stationAlternatives(availability.counts, { stationId: selected.id, type: type(), quantity: quantity(), stationAllowed: station => !pauseFor(station) }).map(choice => {
      const attribute = choice.kind === 'station' ? 'data-alternate-station' : 'data-alternate-type';
      const id = choice.kind === 'station' ? choice.stationId : choice.type;
      return `<li><button type="button" ${attribute}="${escapeHtml(id)}">${alternativeDetails(choice, period.hours, quantity())}</button></li>`;
    });
    if (!choices.length) choices.push(`<li>
      <a href="${escapeHtml(href('/booking/new?' + schedule))}">
        ${icon('calendar')}<span><strong>Проверить другое время</strong>
          <small>Поиск на станции «${escapeHtml(selected.name)}»</small></span>${icon('arrow')}
      </a></li>`);
    const markup = choices.join('');
    if (alternativeMarkup !== markup) {
      alternatives.innerHTML = markup;
      alternativeMarkup = markup;
    }
  }
  function paintAvailability() {
    const need = quantity();
    const current = stockIsCurrent();
    const unavailable = id => current && (remaining(id) ?? need) < need || Boolean(pauseFor(stationById(id)));
    for (const pin of buttons) pin.classList.toggle('is-unavailable', unavailable(pin.dataset.station));
    for (const [id, marker] of markers) marker.getElement()?.classList.toggle('is-unavailable', unavailable(id));
    const count = remaining(selected.id);
    const pause = pauseFor(selected);
    const canBook = canFit(selected);
    selectedCount.textContent = pause ? 'Пауза проката' : stationStockLabel(count, need, !current);
    pauseStatus.hidden = !pause;
    pauseStatus.textContent = pause ? pauseMessage(pause) : '';
    selectedCount.classList.toggle('in-stock', canBook);
    selectedCount.classList.toggle('has-cached-stock', !current && count != null && !pause);
    selectedPrice.hidden = !canBook;
    if (canBook) selectedPrice.textContent = money(types[type()].price * period.hours * need) + (need > 1 ? ' за группу · ' : ' за ') + period.hours + ' ч';
    bookingLink.textContent = immediate() ? 'К QR-сканеру' : need > 1 ? 'К групповой брони' : 'К бронированию';
    bookingLink.hidden = unavailable(selected.id);
    if (canBook) {
      const query = rentalQuery();
      query.set('mode', immediate() ? 'scan' : 'schedule');
      bookingLink.setAttribute('href', href('/booking/new?' + query));
    } else bookingLink.removeAttribute('href');
    bookingLink.setAttribute('aria-disabled', String(!canBook));
    paintAlternatives(count);
    paintNearbyButton();
    directory.paint();
  }
  async function refreshAvailability(remember = false) {
    const token = ++revision;
    clearTimeout(stockTimer);
    const oldStart = period?.startsAt;
    period = readPeriod();
    const nowMode = immediate();
    const typeId = type();
    const { hours, startsAt } = period;
    requestKey = [nowMode ? 'now' : startsAt, typeId, hours].join(':');
    widget.dataset.stationMode = nowMode ? 'now' : 'planned';
    for (const field of scheduleFields) field.hidden = nowMode;
    const selection = [filters.elements.type, filters.elements.hours].map(select => select.selectedOptions[0]?.textContent).filter(Boolean);
    if (quantity() > 1) selection.push(quantity() + ' вел.');
    filterSummary.textContent = selection.join(' · ');
    syncStationLink(remember || !nowMode && oldStart != null && oldStart !== startsAt);
    if (remoteOffline()) {
      showUnavailableStock();
      scheduleStockRefresh();
      return;
    }
    showStock('checking');
    try {
      const result = await (nowMode ? api.stationStockNow(hours, typeId) : api.availability(startsAt, hours));
      if (disposed || token !== revision) return;
      const known = stations.filter(({ id }) => stockAt(result?.counts, id, typeId) != null);
      if (!known.length || !Number.isFinite(result?.startsAt) || !Number.isFinite(result.endsAt)) {
        throw Error('Не удалось получить наличие по станциям.');
      }
      stockUpdatedAt = Date.now();
      stockCache.delete(requestKey);
      stockCache.set(requestKey, { result, checkedAt: nowMode ? result.startsAt : stockUpdatedAt, savedAt: stockUpdatedAt });
      if (stockCache.size > 16) stockCache.delete(stockCache.keys().next().value);
      if (result.pauses != null) latestPauses = result.pauses;
      const availableStations = known.filter(station => stockAt(result.counts, station.id, typeId) >= quantity() && !pauseFor(station)).length;
      const incomplete = known.length < stations.length;
      const availableLabel = quantity() > 1 ? 'Хватает велосипедов на ' + availableStations + ' из ' + known.length + ' станций'
        : 'Свободны велосипеды на ' + availableStations + ' из ' + known.length + ' станций';
      let label = availableStations ? availableLabel : unavailableText().replace(/\.$/, '');
      if (incomplete) label += ' · данных по части станций нет';
      showStock('current', label + (nowMode ? ' · проверено в ' + formatTime(result.startsAt) + ' по Астане'
        : ' · ' + formatSlot(result.startsAt, result.endsAt)));
      if (remember) animateUpdate(availabilityStatus);
    } catch {
      if (disposed || token !== revision) return;
      showUnavailableStock();
    } finally {
      if (!disposed && token === revision) scheduleStockRefresh();
    }
  }
  function showStock(phase, label) {
    const previous = stockPhase;
    stockPhase = phase;
    const stale = phase === 'error' || phase === 'offline';
    const cached = stockCache.get(requestKey);
    const hasRecent = cached && Date.now() - cached.savedAt < stockCacheLifetime;
    availability = phase === 'current' || hasRecent ? cached?.result : undefined;
    if (phase === 'checking') label = 'Обновляем наличие…';
    if (stale) label = phase === 'offline' ? 'Нет связи.' : 'Не удалось обновить наличие.';
    if (phase !== 'current' && hasRecent) label += ' Данные на ' + formatTime(cached.checkedAt) + ' по Астане.';
    if (availabilityStatus.textContent !== label) availabilityStatus.textContent = label;
    widget.dataset.availabilityState = phase;
    const focusedControl = document.activeElement;
    refreshNow.hidden = stale;
    refreshNow.setAttribute('aria-disabled', String(phase === 'checking'));
    retry.hidden = !stale;
    if (focusedControl === retry && !stale) refreshNow.focus({ preventScroll: true });
    if (previous !== phase && stale && focusedControl === refreshNow) retry.focus({ preventScroll: true });
    if (phase !== 'current' && nearbyStatus.textContent.startsWith('Ближайшая свободная станция')) {
      nearbyStatus.textContent = 'Наличие на выбранной станции уточняется.';
    }
    paintAvailability();
  }
  function showUnavailableStock() {
    showStock(remoteOffline() ? 'offline' : 'error');
  }
  function scheduleStockRefresh() {
    clearTimeout(stockTimer);
    if (disposed) return;
    const cached = stockCache.get(requestKey);
    if (remoteOffline()) {
      const expiresAt = cached?.savedAt + stockCacheLifetime;
      if (expiresAt > Date.now()) stockTimer = setTimeout(showUnavailableStock, expiresAt - Date.now());
    } else if (!document.hidden) {
      const now = Date.now();
      const nextOpening = immediate() ? Math.min(...stations.map(station => stationPause(station, latestPauses, now)?.until ?? Infinity)) : Infinity;
      stockTimer = setTimeout(refreshAvailability, Math.min(stockRefreshDelay, nextOpening - now + 150));
    }
  }
  function clearStockOnDisconnect() {
    if (!remoteOffline()) return;
    revision++;
    showUnavailableStock();
    scheduleStockRefresh();
  }
  function refreshVisibleStock() {
    if (document.hidden) { clearTimeout(stockTimer); return; }
    if (remoteOffline() || stockPhase === 'checking') return;
    if (!stockIsCurrent() || Date.now() - stockUpdatedAt >= stockRefreshDelay) void refreshAvailability();
    else scheduleStockRefresh();
  }
  function select(id, focusMap) {
    const changed = selected.id !== id;
    selected = stationById(id);
    selectedName.textContent = selected.name;
    widget.querySelector('[data-selected-area]').textContent = selected.area + ' · ' + openingHours;
    const note = meetingNote(selected);
    meeting.querySelector('p').textContent = note;
    meeting.hidden = !note;
    paintDistances();
    directions.href = stationDirections(selected, 'walking');
    directions.dataset.navStation = selected.id;
    if (previousRouteStation !== id) {
      previousRouteStation = id;
      const availableRoutes = routes.filter(route => route.stationId === id);
      related.open = false;
      related.hidden = !availableRoutes.length;
      relatedList.innerHTML = availableRoutes.map(route => `<li><a href="${escapeHtml(href('/routes?' + new URLSearchParams({ route: route.id })))}">
        <span><strong>${escapeHtml(route.name)}</strong><small>Около ${route.distance} км · ${route.minutes} мин</small></span>${icon('arrow')}</a></li>`).join('');
    }
    if (changed) {
      shareCopy.hidden = true;
      shareStatus.textContent = '';
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.station === id));
    for (const [key, marker] of markers) {
      const active = key === id;
      marker.setZIndexOffset(active ? 300 : 0);
      marker.getElement()?.classList.toggle('is-selected', active);
      marker.getElement()?.setAttribute('aria-pressed', String(active));
    }
    paintAvailability();
    if (changed) animateUpdate(selectedPlace);
    const location = [selected.lat, selected.lon];
    const map = viewport.map;
    if (focusMap && viewport.visible && !map.getBounds().pad(-.05).contains(location)) {
      map.panTo(location, { animate: motionAllowed(), duration: .26 });
    } else if (focusMap && !viewport.visible) {
      viewport.navigation.reveal(widget.querySelector('.scheme-pin[aria-pressed="true"]'));
    }
    viewport.updateCaption();
  }
  function chooseStation(id, focusMap) {
    clearNearby();
    select(id, focusMap);
    syncStationLink();
  }
  function listMode() {
    return compact.matches && layout.dataset.stationDisplay === 'list';
  }
  function fitAllStations(map) {
    map.fitBounds(stations.map(({ lat, lon }) => [lat, lon]), { padding:[40,40], maxZoom:14, animate:false });
  }
  function orderPanels() {
    const first = listMode() ? sidebar : mapPanel;
    if (layout.firstElementChild === first) return;
    const focused = document.activeElement;
    layout.prepend(first);
    if (focused && first.contains(focused)) focused.focus({ preventScroll:true });
  }
  function resizeMap() {
    orderPanels();
    if (listMode() || disposed) return;
    requestAnimationFrame(() => {
      const map = viewport.map;
      if (disposed || listMode()) return;
      map?.invalidateSize({ pan:false });
      if (map && needsMapFit) {
        fitAllStations(map);
        needsMapFit = false;
      }
      select(selected.id, true);
    });
  }
  function showDisplay(value, remember) {
    const changed = layout.dataset.stationDisplay !== value;
    layout.dataset.stationDisplay = value;
    for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.stationDisplayChoice === value));
    orderPanels();
    if (remember) {
      window.history.replaceState({ ...window.history.state, stationDisplay:value }, '');
      resizeMap();
      if (changed && compact.matches) {
        viewSwitch.scrollIntoView({ block:'start', behavior:motionAllowed() ? 'smooth' : 'instant' });
      }
    }
  }
  widget.addEventListener('click', (event) => {
    const view = event.target.closest('[data-station-display-choice]');
    if (view) showDisplay(view.dataset.stationDisplayChoice, true);
    const alternateType = event.target.closest('[data-alternate-type]');
    if (alternateType) {
      filters.elements.type.value = alternateType.dataset.alternateType;
      selectedName.focus({ preventScroll: true });
      void refreshAvailability(true);
    }
    const alternateStation = event.target.closest('[data-alternate-station]');
    if (alternateStation) {
      chooseStation(alternateStation.dataset.alternateStation, true);
      selectedName.focus({ preventScroll: true });
    }
    const button = event.target.closest('[data-station]');
    if (button) {
      const fromList = button.classList.contains('station-card');
      chooseStation(button.dataset.station, fromList && !listMode());
      if (fromList && compact.matches) {
        selectedName.focus({ preventScroll: true });
        selection.scrollIntoView({ block: 'nearest', behavior: motionAllowed() ? 'smooth' : 'instant' });
      }
    }
    const favorite = event.target.closest('[data-favorite-station]');
    if (favorite) void toggleFavorite(favorite.dataset.favoriteStation);
  });
  share.addEventListener('click', () => void shareSelectedStation());
  shareField.addEventListener('focus', () => shareField.select());
  filters.addEventListener('submit', (event) => event.preventDefault());
  filters.addEventListener('change', event => {
    if (event.target === filters.elements.quantity) {
      const group = quantity() > 1;
      if (group && immediate()) plannedChoice.checked = true;
      nowChoice.disabled = group;
      groupNote.hidden = !group;
    }
    clearNearby();
    void refreshAvailability(true);
  });
  modes.addEventListener('change', () => {
    clearNearby();
    void refreshAvailability(true);
  });
  filters.addEventListener('velostation:refresh', (event) => {
    if (Array.isArray(event.detail)) {
      favoriteIds = new Set(event.detail);
      paintFavorites();
    }
    void refreshAvailability();
  });
  retry.addEventListener('click', () => void refreshAvailability(true));
  refreshNow.addEventListener('click', () => { if (stockPhase !== 'checking') void refreshAvailability(); });
  nearbyButton.addEventListener('click', findNearby);
  widget.querySelector('[data-station-list-jump]').addEventListener('click', () => {
    listTitle.focus({ preventScroll:true });
    listTitle.scrollIntoView({ block:'nearest', behavior:motionAllowed() ? 'smooth' : 'instant' });
  });
  locationPanel.querySelector('[data-hide-location]').addEventListener('click', () => {
    clearNearby();
    myLocation = undefined;
    paintLocation();
    nearbyButton.focus({ preventScroll: true });
  });
  if (window.history.state?.stationDisplay === 'list') showDisplay('list', false);
  const viewport = mountMapViewport(widget, (L, map) => {
    needsMapFit = listMode();
    if (needsMapFit) map.setView([selected.lat, selected.lon], 13);
    else fitAllStations(map);
    for (const station of stations) {
      const marker = L.marker([station.lat, station.lon], {
        title: station.name, icon: L.divIcon({ className: 'station-pin', html: icon('bike'), iconSize: [36, 36] }),
      }).addTo(map);
      marker.on('click', () => chooseStation(station.id, false));
      marker.getElement().setAttribute('aria-label', station.name);
      markers.set(station.id, marker);
    }
    const locationLayer = L.layerGroup().addTo(map);
    renderMapLocation = (fit = false) => {
      locationLayer.clearLayers();
      if (!myLocation || myLocation.far) return;
      const { location, accuracy } = myLocation;
      if (accuracy && accuracy <= 1500) L.circle(location, {
        radius: accuracy, color: '#326992', fillColor: '#68a5cf', fillOpacity: .18, weight: 1, interactive: false,
      }).addTo(locationLayer);
      L.circleMarker(location, { radius: 7, color: '#fff', weight: 2, fillColor: '#18659b', fillOpacity: 1,
        className: 'map-my-location', interactive: false }).addTo(locationLayer);
      if (fit) map.fitBounds([location, [selected.lat, selected.lon]], { padding: [42,42], maxZoom: 16, animate: false });
    };
    renderMapLocation(frameNearby);
    select(selected.id, false);
  }, () => { markers.clear(); renderMapLocation = undefined; });
  select(selected.id, false);
  compact.addEventListener('change', resizeMap);
  window.addEventListener('offline', clearStockOnDisconnect);
  window.addEventListener('online', refreshVisibleStock);
  document.addEventListener('visibilitychange', refreshVisibleStock);
  paintFavorites();
  void refreshAvailability();
  return () => {
    disposed = true;
    clearTimeout(stockTimer);
    compact.removeEventListener('change', resizeMap);
    window.removeEventListener('offline', clearStockOnDisconnect);
    window.removeEventListener('online', refreshVisibleStock);
    document.removeEventListener('visibilitychange', refreshVisibleStock);
    viewport.destroy();
  };
}
