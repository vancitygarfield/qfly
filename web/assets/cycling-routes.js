import { brand, catalogDemo } from './rentals.js';
import { escapeHtml, icon, intro } from './views.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { animateUpdate } from './motion.js';
import { schemeProjector } from './geo.js';
import { mountRideTracking, trackingCard } from './ride-tracking.js';
import { options } from './rental-fields.js';
import { shareOrCopy } from './sharing.js';
import { gpxTrack } from './route-file.js';
import { mountRouteScrubber, routeScrubberView } from './route-scrubber.js';
import { cyclingSpeed, planRoute, readCyclingPlan, routePlanView, routeTariffLabel } from './cycling-plan.js';
import { routesFromCatalog } from './route-catalog.js';
import { mountRouteStartStock, routeStartStockView } from './route-start-stock.js';
import { drawMapContext } from './map-context.js';
import { routeMetrics, routeScheme } from './route-scheme-view.js';
import { routeDaylight } from './daylight.js';

const routeById = (routes, id) => routes.find((route) => route.id === id) ?? routes[0];
const timeLimits = routes => [...new Set(routes.map(route => route.minutes))].sort((a,b) => a - b).slice(0, -1);
const timeLimit = (routes, value) => timeLimits(routes).find(minutes => minutes === Number(value)) ?? 0;
function routeQuery(route, limit, plan) {
  const query = new URLSearchParams({ route: route.id });
  if (limit) query.set('minutes', limit);
  if (plan && plan.speed !== cyclingSpeed) query.set('pace', plan.speed);
  if (plan?.stops) query.set('stops', plan.stops);
  return query;
}
const withinTime = (route, limit) => !limit || route.minutes <= limit;
const gpxAction = `<div class="route-import-action"><button class="button button-outline" type="button" data-open-gpx aria-haspopup="dialog">${icon('upload')} Открыть GPX</button>
  <p role="status" data-gpx-open-feedback></p></div>`;
function stationQuery(route, hours) {
  return new URLSearchParams({ station: route.stationId, ...(hours ? { hours } : {}) });
}

function routePicker(routes, active, limit) {
  if (routes.length < 2) return '';
  const limits = timeLimits(routes);
  return `<details class="card route-picker" open>
    <summary><span>Выбор маршрута</span><span class="route-count" data-route-count role="status" aria-label="Доступно маршрутов">${routes.filter(ride => withinTime(ride, limit)).length}</span><i class="history-chevron" aria-hidden="true"></i></summary>
    ${limits.length ? `<label class="route-duration">Время в обычном темпе<select data-route-filter>
      ${options([[0, 'Любое время'], ...limits.map(minutes => [minutes, 'До ' + minutes + ' мин'])], limit)}
    </select></label>` : ''}
    <div class="route-list">${routes.map(ride => `
      <button type="button" class="route-card" data-route="${escapeHtml(ride.id)}" aria-controls="route-detail" aria-pressed="${ride.id === active.id}"${withinTime(ride, limit) ? '' : ' hidden'}>
        <span class="route-preview">${routeScheme(ride, true)}</span>
        <span class="route-choice"><strong>${escapeHtml(ride.name)}</strong>
          <small>${escapeHtml(ride.station.name)}</small><span class="route-metrics">${routeMetrics(ride)}</span></span>
      </button>`).join('')}</div>
  </details>`;
}

export function routePreviewView(params) {
  const routes = routesFromCatalog();
  const route = routeById(routes, params.get('route'));
  if (!route) return routesView(params);
  const limit = timeLimit(routes, params.get('minutes'));
  const plan = readCyclingPlan(params);
  return `<section class="container page ride-page">
    <a class="back-link ride-back" href="/routes?${routeQuery(route, limit, plan)}">${icon('arrow')} К описанию маршрута</a>
    <h1>${escapeHtml(route.name)}</h1>
    ${trackingCard({id:'route-' + route.id, stationId:route.stationId, routeId:route.id})}
  </section>`;
}

export function routesView(params) {
  const routes = routesFromCatalog();
  const limit = timeLimit(routes, params.get('minutes'));
  const route = routeById(routes.filter(ride => withinTime(ride, limit)), params.get('route'));
  if (!route) return `<section class="container page recovery-page"><div class="card recovery-card"><div class="recovery-copy">
    ${intro('Веломаршруты по Астане', 'Маршруты пока недоступны. Станции проката можно посмотреть на карте.')}
    <a class="button button-dark" href="/stations">К станциям</a>${gpxAction}</div></div></section>`;
  const plan = readCyclingPlan(params);
  const planned = planRoute(route.path.length, plan);
  const query = stationQuery(route, planned.hours);
  return `<section class="container page routes-page" data-routes-view data-route-id="${escapeHtml(route.id)}"${params.get('route') === route.id ? ' data-route-linked' : ''}>
    <div class="route-catalog-heading">${intro('Веломаршруты по Астане', 'Кольцевые прогулки с возвратом велосипеда на станцию старта.')}${gpxAction}</div>
    <div class="routes-layout">
      ${routePicker(routes, route, limit)}
      <section class="card route-display" id="route-detail" aria-labelledby="active-route-title">
        <header class="route-detail-head"><h2 id="active-route-title" data-active-route>${escapeHtml(route.name)}</h2>
          <p data-route-description>${escapeHtml(route.description)}</p>
          <div class="route-metrics selection-metrics" data-route-metrics>${routeMetrics(route, planned.moving)}</div>
        </header>
        ${mapStage({ label:'Карта веломаршрута', schemeLabel:'Схема маршрута', scheme: routeScheme(route), labelSelectedPin: true })}
        ${routeScrubberView()}
        ${routePlanView(planned, plan)}
        <div class="route-selection">
          <div><span>Старт и финиш</span><a data-route-station href="/stations?${query}">${escapeHtml(route.station.name)}</a></div>
          <a class="button button-dark" data-route-book href="/booking/new?${query}"${planned.hours ? '' : ' hidden'}>Забронировать на старте ${icon('arrow')}</a>
        </div>
        ${routeStartStockView()}
        <div class="route-tools" role="group" aria-label="Действия с маршрутом">
          <a class="button button-outline" data-route-preview href="/routes/preview?${routeQuery(route, limit, plan)}">${icon('route')} Симуляция</a>
          <button class="button button-outline" type="button" data-route-share>${icon('share')} Поделиться</button>
          <a class="button button-outline" data-route-download download>${icon('download')} Скачать GPX</a>
        </div>
        <p class="route-share-status" role="status" data-route-share-status></p>
        <label class="station-share-copy route-share-copy" data-route-share-copy hidden>Ссылка на маршрут<textarea rows="2" readonly></textarea></label>
        <p class="route-note">${catalogDemo ? 'Демонстрационная схема. ' : ''}Время приблизительное. Оценка в списке рассчитана для ${cyclingSpeed} км/ч без остановок.</p>
      </section>
    </div>
  </section>`;
}

function mountGpxLauncher(root) {
  const trigger = root.querySelector('[data-open-gpx]');
  if (!trigger) return () => {};
  const feedback = root.querySelector('[data-gpx-open-feedback]');
  let active;
  trigger.addEventListener('click', async () => {
    if (trigger.disabled) return;
    trigger.disabled = true;
    feedback.textContent = '';
    try {
      const { showGpxViewer } = await import('./gpx-viewer.js');
      if (!trigger.isConnected) return;
      trigger.disabled = false;
      active = showGpxViewer(root, trigger);
    } catch {
      if (trigger.isConnected) feedback.textContent = 'Не удалось открыть просмотр GPX. Попробуйте ещё раз.';
    } finally {
      trigger.disabled = false;
    }
  });
  return () => active?.();
}

export function mountRoutesMap(root, href) {
  const disposeGpx = mountGpxLauncher(root);
  const widget = root.querySelector('[data-routes-view]');
  if (!widget) return mountRideTracking(root) ?? disposeGpx;
  const current = widget.querySelector('[data-active-route]');
  const description = widget.querySelector('[data-route-description]');
  const selectedStation = widget.querySelector('[data-route-station]');
  const selectedMetrics = widget.querySelector('[data-route-metrics]');
  const booking = widget.querySelector('[data-route-book]');
  const tariff = widget.querySelector('[data-route-tariff]');
  const pace = widget.querySelector('[data-route-pace]');
  const stops = widget.querySelector('[data-route-stops]');
  const total = widget.querySelector('[data-plan-total]');
  const moving = widget.querySelector('[data-plan-moving]');
  const cost = widget.querySelector('[data-plan-cost]');
  const sunlight = widget.querySelector('[data-route-daylight]');
  const planFeedback = widget.querySelector('[data-plan-feedback]');
  const preview = widget.querySelector('[data-route-preview]');
  const download = widget.querySelector('[data-route-download]');
  const share = widget.querySelector('[data-route-share]');
  const shareStatus = widget.querySelector('[data-route-share-status]');
  const shareCopy = widget.querySelector('[data-route-share-copy]');
  const shareField = shareCopy.querySelector('textarea');
  const mapScheme = widget.querySelector('.map-scheme');
  const selection = widget.querySelector('.route-detail-head');
  const picker = widget.querySelector('.route-picker');
  const filter = widget.querySelector('[data-route-filter]');
  const count = widget.querySelector('[data-route-count]');
  const compact = window.matchMedia('(max-width: 46rem)');
  const buttons = widget.querySelectorAll('[data-route]');
  if (picker && compact.matches && (buttons.length > 4 || widget.hasAttribute('data-route-linked'))) picker.open = false;
  const routes = routesFromCatalog();
  let route = routeById(routes, widget.dataset.routeId);
  let limit = timeLimit(routes, filter?.value);
  let plan = { speed: Number(pace.value), stops: Number(stops.value) };
  const startStock = mountRouteStartStock(widget, href);
  let drawMap;
  let previewMarker;
  let lastPoint;
  let project = schemeProjector(route.points, 560, 354);
  void drawMapContext(mapScheme.querySelector('[data-map-context]'), project, 560, 354);
  let downloadUrl;
  let sharing = false;
  let disposed = false;
  let daylightPlan;

  function pointPreview(point) {
    const marker = mapScheme.querySelector('[data-route-point]');
    marker.toggleAttribute('hidden', !point);
    if (point) {
      const [x, y] = project(point);
      marker.setAttribute('cx', x.toFixed(2));
      marker.setAttribute('cy', y.toFixed(2));
      previewMarker?.setLatLng(point);
    }
    if (Boolean(lastPoint) !== Boolean(point)) previewMarker?.setStyle({ opacity: point ? 1 : 0, fillOpacity: point ? 1 : 0 });
    lastPoint = point;
  }

  const scrubber = mountRouteScrubber(widget, pointPreview);
  scrubber.reset(route);

  const viewport = mountMapViewport(widget, (L, map) => {
    const routeLayer = L.layerGroup().addTo(map);
    drawMap = () => {
      routeLayer.clearLayers();
      map.fitBounds(route.points, { padding: [40,40], maxZoom: 16, animate: false });
      const line = L.polyline(route.points, {
        color: '#287053', weight: 5, className: 'route-trace', interactive: false,
      }).addTo(routeLayer);
      line.getElement()?.setAttribute('pathLength', '1');
      const marker = L.marker(route.points[0], {
        title:'Старт и финиш · ' + route.station.name,
        icon: L.divIcon({ className:'station-pin route-start-pin', html: icon('bike'), iconSize:[36,36] }),
        keyboard: false, interactive: false,
      }).addTo(routeLayer);
      marker.getElement()?.setAttribute('data-map-caption', route.station.name);
      previewMarker = L.circleMarker(lastPoint ?? route.points[0], {
        radius: 7, color: '#fff', fillColor: '#a54c32', weight: 2.5, className: 'route-playhead-map', interactive: false,
        opacity: lastPoint ? 1 : 0, fillOpacity: lastPoint ? 1 : 0,
      }).addTo(routeLayer);
    };
    drawMap();
  }, () => { drawMap = undefined; previewMarker = undefined; });

  const selectedPath = () => '/routes?' + routeQuery(route, limit, plan);
  function updatePaths() {
    preview.href = href('/routes/preview?' + routeQuery(route, limit, plan));
    const path = selectedPath();
    window.history.replaceState(window.history.state, '', href(path));
    widget.closest('main').dataset.route = path;
    shareCopy.hidden = true;
    shareStatus.textContent = '';
  }
  function paintPlan(announce = false) {
    const planned = planRoute(route.path.length, plan);
    daylightPlan = planned;
    const query = stationQuery(route, planned.hours);
    selectedStation.href = href('/stations?' + query);
    booking.href = href('/booking/new?' + query);
    booking.hidden = planned.hours == null;
    tariff.textContent = routeTariffLabel(planned.hours);
    cost.textContent = planned.cost;
    cost.hidden = !planned.cost;
    moving.textContent = planned.moving + ' мин';
    total.textContent = planned.total + ' мин';
    selectedMetrics.innerHTML = routeMetrics(route, planned.moving);
    scrubber.setMinutes(planned.moving);
    startStock.update(route.station, planned.hours);
    paintSunlight();
    if (announce) {
      planFeedback.textContent = 'Поездка около ' + planned.total + ' мин. ' + (planned.hours ? 'Подойдёт тариф на ' + planned.hours + ' ч.' : tariff.textContent + '.');
      animateUpdate(total);
    }
  }
  function paintSunlight() {
    if (document.hidden || !daylightPlan) return;
    const light = routeDaylight(route.station, daylightPlan);
    sunlight.hidden = !light;
    if (light) {
      sunlight.querySelector('strong').textContent = light.title;
      sunlight.querySelector('small').textContent = light.note;
    }
  }
  function updateDownload() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = URL.createObjectURL(new Blob([gpxTrack(route, catalogDemo)], { type: 'application/gpx+xml' }));
    download.href = downloadUrl;
    download.download = 'velostation-' + route.id.replace(/[^a-zA-Z0-9_-]/g, '-') + '.gpx';
  }
  function displayRoute(next) {
    route = next;
    widget.dataset.routeId = route.id;
    for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice.dataset.route === route.id));
    current.textContent = route.name;
    description.textContent = route.description ?? '';
    selectedStation.textContent = route.station.name;
    updateDownload();
    updatePaths();
    mapScheme.innerHTML = routeScheme(route);
    project = schemeProjector(route.points, 560, 354);
    void drawMapContext(mapScheme.querySelector('[data-map-context]'), project, 560, 354);
    scrubber.reset(route);
    paintPlan();
    viewport.navigation.reset();
    drawMap?.();
    viewport.updateCaption();
    animateUpdate(selection);
  }
  widget.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-route]');
    if (!button) return;
    if (picker && compact.matches) {
      picker.open = false;
      picker.querySelector('summary').focus({ preventScroll: true });
    }
    if (button.dataset.route !== route.id) displayRoute(routeById(routes, button.dataset.route));
  });
  filter?.addEventListener('change', () => {
    limit = timeLimit(routes, filter.value);
    const available = routes.filter(ride => withinTime(ride, limit));
    const visibleIds = new Set(available.map(ride => ride.id));
    for (const button of buttons) button.hidden = !visibleIds.has(button.dataset.route);
    count.textContent = available.length;
    if (!visibleIds.has(route.id)) displayRoute(available[0]);
    else updatePaths();
  });
  function changePlan() {
    plan = readCyclingPlan(new URLSearchParams({ pace: pace.value, stops: stops.value }));
    paintPlan(true);
    updatePaths();
  }
  pace.addEventListener('change', changePlan);
  stops.addEventListener('change', changePlan);
  share.addEventListener('click', async () => {
    if (sharing) return;
    const path = selectedPath();
    const url = new URL(href(path), window.location.origin + window.location.pathname).href;
    sharing = true;
    share.setAttribute('aria-disabled', 'true');
    shareCopy.hidden = true;
    shareStatus.textContent = '';
    try {
      const result = await shareOrCopy({ title: brand, text: route.name, url }, url);
      if (disposed || path !== selectedPath()) return;
      if (result === 'copied') shareStatus.textContent = 'Ссылка на маршрут скопирована.';
      if (result === 'manual' || result === 'cancelled') {
        shareCopy.hidden = false;
        shareField.value = url;
        if (result === 'manual') { shareField.focus(); shareField.select(); }
      }
    } finally {
      sharing = false;
      share.removeAttribute('aria-disabled');
    }
  });
  shareField.addEventListener('focus', () => shareField.select());
  paintPlan();
  const daylightClock = setInterval(paintSunlight, 60_000);
  document.addEventListener('visibilitychange', paintSunlight);
  updateDownload();
  return () => {
    disposed = true;
    clearInterval(daylightClock);
    document.removeEventListener('visibilitychange', paintSunlight);
    disposeGpx();
    startStock.dispose();
    scrubber.dispose();
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    viewport.destroy();
  };
}
