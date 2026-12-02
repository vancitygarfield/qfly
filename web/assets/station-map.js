import { api } from './api.js';
import { formatSlot, openingHours, stations, stationById } from './rentals.js';
import { bikeOptions, bikeType, hourOptions, mountRentalPeriod, options, rentalHours } from './rental-fields.js';
import { escapeHtml, icon } from './views.js';
import { mapStage, mountMapViewport, stationSchemePosition } from './street-maps.js';
import { animateUpdate, motionAllowed } from './motion.js';
import { distanceKm } from './geo.js';

const nearbyDistance = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 1 });

function schemePin(station) {
  return `<button type="button" class="station-pin scheme-pin" data-station="${station.id}"
    style="${stationSchemePosition(station)}" aria-label="${escapeHtml(station.name)}" aria-pressed="false">${icon('bike')}</button>`;
}
export function stationsView(params, user) {
  const station = stations.find(({ id }) => id === params.get('station')) ?? stations[0];
  return `<section class="container page station-page" data-station-view data-station-id="${station.id}" data-start="${Number(params.get('start'))}">
    <header class="station-heading">
      <h1>Станции Астаны</h1>
      <p class="lead">Подберите велосипед на удобное время и выберите, где его забрать.</p>
      <div class="station-heading-symbol" aria-hidden="true">${icon('pin')}</div>
    </header>
    <div class="card station-tools">
      <form class="form-grid station-filters" data-station-filters aria-label="Подбор велосипеда">
        <label>Тип велосипеда<select name="type">${options(bikeOptions(), bikeType(params.get('type')))}</select></label>
        <label>Длительность<select name="hours">${options(hourOptions(), rentalHours(params.get('hours')))}</select></label>
        <label>Дата<select name="date"></select></label>
        <label>Начало<select name="startsAt"></select></label>
      </form>
      <div class="station-results">
        <p class="slot-caption" role="status">${icon('clock')} <span data-availability-status>Проверяем наличие…</span></p>
        <button class="button button-outline" type="button" data-retry-availability hidden>Повторить</button>
        <button class="button button-outline nearby-button" type="button" data-find-nearby disabled>
          ${icon('locate')} <span data-nearby-label>Найти рядом</span>
        </button>
      </div>
      <p class="nearby-status" role="status" data-nearby-status></p>
    </div>
    <div class="station-layout">
      <div class="card map-panel">
        ${mapStage({
          label: 'Карта станций Астаны',
          schemeLabel: 'Схема станций',
          scheme: '<span class="scheme-river"></span>' + stations.map(schemePin).join(''),
        })}
        <div class="map-selection">
          <div class="map-selection-place">
            <span class="feature-icon">${icon('pin')}</span>
            <div><h2 data-selected-station></h2><p class="muted" data-selected-area></p></div>
          </div>
          <a class="button button-primary" data-selected-book aria-disabled="true">К бронированию</a>
        </div>
      </div>
      <aside class="card station-sidebar" aria-labelledby="station-list-title">
        <h2 id="station-list-title">Пункты проката</h2>
        <div class="station-list">
          ${stations.map((station) => `<div class="station-list-item">
            <button class="station-card" type="button" data-station="${station.id}" aria-pressed="false">
              <span class="station-card-icon">${icon('pin')}</span>
              <span class="station-card-place"><strong>${escapeHtml(station.name)}</strong><span>${escapeHtml(station.area)}</span></span>
              <span class="station-counts" data-station-count>Проверяем наличие…</span>
            </button>
            ${user?.role === 'customer' ? `<button class="favorite-button" type="button"
              data-favorite-station="${station.id}" aria-pressed="false" aria-label="Избранное, ${escapeHtml(station.name)}">
              ${icon('heart')}
            </button>` : ''}
          </div>`).join('')}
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
  const cards = Array.from(widget.querySelectorAll('.station-card'),
    (card) => ({ card, status: card.querySelector('[data-station-count]') }));
  const filters = widget.querySelector('[data-station-filters]');
  const availabilityStatus = widget.querySelector('[data-availability-status]');
  const retry = widget.querySelector('[data-retry-availability]');
  const nearbyButton = widget.querySelector('[data-find-nearby]');
  const nearbyLabel = widget.querySelector('[data-nearby-label]');
  const nearbyStatus = widget.querySelector('[data-nearby-status]');
  const bookingLink = widget.querySelector('[data-selected-book]');
  const selectedPlace = widget.querySelector('.map-selection-place');
  const favoriteButtons = widget.querySelectorAll('[data-favorite-station]');
  const favoritesFeedback = widget.querySelector('[data-favorites-feedback]');
  const favoritesLogin = widget.querySelector('[data-favorites-login]');
  const readPeriod = mountRentalPeriod(filters, Number(widget.dataset.start));
  const markers = new Map();
  let selected = stationById(widget.dataset.stationId);
  let period;
  let availability;
  let revision = 0;
  let disposed = false;
  let locating = false;
  let locationAttempt = 0;
  let pointToMatch;
  let favoriteIds = new Set(user?.favoriteStations);
  let savingFavorite = false;
  const type = () => filters.elements.type.value;
  const remaining = (id) => availability?.counts[id][type()];
  function rentalQuery() {
    return new URLSearchParams({ station: selected.id, type: type(), start: period.startsAt, hours: period.hours });
  }
  function syncStationLink(remember = true) {
    const next = '/stations?' + rentalQuery();
    if (remember) window.history.replaceState(null, '', href(next));
    if (favoritesLogin) favoritesLogin.href = href('/auth/login?' + new URLSearchParams({ next }));
  }
  function paintFavorites() {
    for (const button of favoriteButtons) {
      const saved = favoriteIds.has(button.dataset.favoriteStation);
      button.setAttribute('aria-pressed', String(saved));
      button.setAttribute('aria-disabled', String(savingFavorite));
      button.title = saved ? 'Убрать из избранного' : 'Добавить в избранное';
    }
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
      if (!disposed) favoritesFeedback.textContent = saved
        ? '«' + name + '» добавлена в избранное.'
        : '«' + name + '» удалена из избранного.';
    } catch (error) {
      if (!disposed) favoritesFeedback.textContent = error.message;
    } finally {
      savingFavorite = false;
      if (!disposed) paintFavorites();
    }
  }
  function paintNearbyButton() {
    nearbyButton.disabled = !availability || locating;
    nearbyLabel.textContent = locating ? 'Ищем станцию…' : 'Найти рядом';
  }
  function clearNearby() {
    locationAttempt++;
    locating = false;
    pointToMatch = undefined;
    nearbyStatus.textContent = '';
    paintNearbyButton();
  }
  function finishNearby() {
    if (!availability || !pointToMatch) return;
    const location = pointToMatch;
    pointToMatch = undefined;
    locating = false;
    paintNearbyButton();
    let closest;
    let bestDistance = Infinity;
    for (const station of stations) {
      if (remaining(station.id) <= 0) continue;
      const distance = distanceKm(location, [station.lat, station.lon]);
      if (distance < bestDistance) {
        closest = station;
        bestDistance = distance;
      }
    }
    if (!closest) {
      nearbyStatus.textContent = 'На выбранное время свободных велосипедов нет.';
      return;
    }
    select(closest.id, true);
    syncStationLink();
    const label = bestDistance < 1
      ? Math.round(bestDistance * 1000) + ' м'
      : nearbyDistance.format(bestDistance) + ' км';
    nearbyStatus.textContent = 'Ближайшая свободная станция — ' + closest.name + ' · ≈ ' + label + ' по прямой.';
    animateUpdate(nearbyStatus);
  }
  async function findNearby() {
    if (locating || !availability) return;
    if (!stations.some((station) => remaining(station.id) > 0)) {
      nearbyStatus.textContent = 'На выбранное время свободных велосипедов нет.';
      return;
    }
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
      pointToMatch = [coords.latitude, coords.longitude];
      if (!availability) nearbyStatus.textContent = 'Проверяем наличие на выбранное время…';
      finishNearby();
    } catch (error) {
      if (disposed || attempt !== locationAttempt) return;
      locating = false;
      paintNearbyButton();
      nearbyStatus.textContent = error.code === 1
        ? 'Доступ к геопозиции закрыт. Можно выбрать станцию на карте.'
        : 'Не удалось определить местоположение. Попробуйте ещё раз.';
    }
  }
  function paintAvailability() {
    for (const { card, status } of cards) {
      const count = remaining(card.dataset.station);
      status.textContent = count === undefined ? 'Наличие уточняется' : count ? 'Свободно ' + count : 'Нет свободных';
    }
    for (const pin of buttons) pin.classList.toggle('is-unavailable', remaining(pin.dataset.station) === 0);
    for (const [id, marker] of markers) marker.getElement()?.classList.toggle('is-unavailable', remaining(id) === 0);
    const canBook = remaining(selected.id) > 0;
    if (canBook) bookingLink.setAttribute('href', href('/booking/new?' + rentalQuery()));
    else bookingLink.removeAttribute('href');
    bookingLink.setAttribute('aria-disabled', String(!canBook));
    paintNearbyButton();
  }
  async function refreshAvailability(remember = false) {
    const token = ++revision;
    period = readPeriod();
    syncStationLink(remember);
    if (!locating) nearbyStatus.textContent = '';
    availability = undefined;
    availabilityStatus.textContent = 'Проверяем наличие…';
    retry.hidden = true;
    paintAvailability();
    try {
      const result = await api.availability(period.startsAt, period.hours);
      if (disposed || token !== revision) return;
      availability = result;
      const availableStations = stations.filter(({ id }) => remaining(id) > 0).length;
      availabilityStatus.textContent = (availableStations
        ? 'Свободны велосипеды на ' + availableStations + ' из ' + stations.length + ' станций'
        : 'На это время свободных велосипедов нет') + ' · ' + formatSlot(result.startsAt, result.endsAt);
      if (remember) animateUpdate(availabilityStatus);
      paintAvailability();
      finishNearby();
    } catch (error) {
      if (disposed || token !== revision) return;
      availabilityStatus.textContent = error.message;
      retry.hidden = false;
      clearNearby();
    }
  }
  function select(id, focusMap) {
    const changed = selected.id !== id;
    selected = stationById(id);
    widget.querySelector('[data-selected-station]').textContent = selected.name;
    widget.querySelector('[data-selected-area]').textContent = selected.area + ' · ' + openingHours;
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
    }
  }
  function chooseStation(id, focusMap) {
    clearNearby();
    select(id, focusMap);
    syncStationLink();
  }
  widget.addEventListener('click', (event) => {
    const button = event.target.closest('[data-station]');
    if (button) chooseStation(button.dataset.station, button.classList.contains('station-card'));
    const favorite = event.target.closest('[data-favorite-station]');
    if (favorite) void toggleFavorite(favorite.dataset.favoriteStation);
  });
  filters.addEventListener('submit', (event) => event.preventDefault());
  filters.addEventListener('change', () => void refreshAvailability(true));
  filters.addEventListener('velostation:refresh', (event) => {
    if (Array.isArray(event.detail)) {
      favoriteIds = new Set(event.detail);
      paintFavorites();
    }
    void refreshAvailability();
  });
  retry.addEventListener('click', () => void refreshAvailability(true));
  nearbyButton.addEventListener('click', findNearby);
  const viewport = mountMapViewport(widget, (L, map) => {
    map.fitBounds(stations.map(({ lat, lon }) => [lat, lon]), { padding: [40, 40], maxZoom: 14, animate: false });
    for (const station of stations) {
      const marker = L.marker([station.lat, station.lon], {
        title: station.name, icon: L.divIcon({ className: 'station-pin', html: icon('bike'), iconSize: [36, 36] }),
      }).addTo(map);
      marker.on('click', () => chooseStation(station.id, false));
      marker.getElement().setAttribute('aria-label', station.name);
      markers.set(station.id, marker);
    }
    select(selected.id, false);
  }, () => markers.clear());
  select(selected.id, false);
  paintFavorites();
  void refreshAvailability();
  return () => { disposed = true; viewport.destroy(); };
}
