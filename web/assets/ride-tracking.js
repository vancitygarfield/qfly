import { schemeProjector } from './geo.js';
import { isDemo } from './api.js';
import { motionAllowed } from './motion.js';
import { formatDate, formatTime, routeCatalog, stationById } from './rentals.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { drawMapContext } from './map-context.js';
import { escapeHtml, icon } from './views.js';
import { connectRideSimulation } from './shared-ride-simulation.js';
import { pathSampler, simulationCommands, simulationCourse, simulationPhase, simulationPoint, simulationPoints,
  simulationSamplePeriod as samplePeriod, simulationStaleAfter as staleAfter } from './ride-simulation.js';

const trailLength = 12;
const clockGrace = 6000;
const relativeTime = new Intl.RelativeTimeFormat('ru', { style: 'short' });

export function trackingCard({ id, stationId, bikeId, routeId }) {
  const preview = routeId != null;
  return `<section class="card ride-tracking" aria-labelledby="tracking-title" data-track-key="${escapeHtml(id)}" data-track-station="${escapeHtml(stationId)}"${preview ? ` data-track-route="${escapeHtml(routeId)}"` : ''}>
    <header class="track-head"><span class="feature-icon">${icon('locate')}</span>
      <div><h2 id="tracking-title" tabindex="-1">${preview ? 'Велосипед на маршруте' : 'Где велосипед'}</h2><span>${escapeHtml(preview ? stationById(stationId)?.name : bikeId.toUpperCase())}</span></div>
      <strong class="track-demo">Симуляция</strong></header>
    <p class="track-info">${preview ? 'Метка показывает пример движения по кольцевому маршруту.' : 'GPS-трекер не подключён. '}<span data-track-sharing></span></p>
    <div class="track-map" hidden></div>
    <div class="track-readings"><p class="track-signal" role="status" data-track-signal>Координаты ещё не получены</p>
      <dl hidden><div><dt>Последняя точка</dt><dd data-track-coordinates></dd></div>
        <div><dt>Обновлено по Астане</dt><dd><time data-track-time></time> <small data-track-age hidden></small></dd></div></dl></div>
    <div class="track-actions"><button class="button button-dark" type="button" data-track-toggle>Запустить симуляцию</button>
      <div class="track-map-actions" hidden><button class="button button-outline track-follow" type="button" data-track-follow aria-pressed="false" disabled>${icon('locate')} Следить за меткой</button>
      <button class="button button-outline" type="button" data-track-center disabled>${icon('pin')} К велосипеду</button>
      <button class="button button-outline" type="button" data-track-reset>${icon('map')} Весь маршрут</button></div></div>
    <p class="form-message" data-track-feedback role="status"></p>
  </section>`;
}

export function mountRideTracking(root) {
  const card = root.querySelector('[data-track-key]');
  if (!card) return;
  const station = stationById(card.dataset.trackStation);
  const toggle = card.querySelector('[data-track-toggle]');
  const signal = card.querySelector('[data-track-signal]');
  const sharing = card.querySelector('[data-track-sharing]');
  const feedback = card.querySelector('[data-track-feedback]');
  if (!Number.isFinite(station?.lat) || !Number.isFinite(station?.lon)) {
    toggle.hidden = true;
    signal.textContent = 'Для этой станции координаты ещё не заданы.';
    return;
  }
  const widget = card.querySelector('.track-map');
  const mapActions = card.querySelector('.track-map-actions');
  const follow = card.querySelector('[data-track-follow]');
  const center = card.querySelector('[data-track-center]');
  const reset = card.querySelector('[data-track-reset]');
  const coordinates = card.querySelector('[data-track-coordinates]');
  const time = card.querySelector('[data-track-time]');
  const ageLabel = card.querySelector('[data-track-age]');
  const jump = root.querySelector('[data-tracking-jump]');
  const key = 'velostation-simulation-' + card.dataset.trackKey;
  const routeId = card.dataset.trackRoute;
  const shared = routeId == null;
  let local = !shared || isDemo;
  let session;
  let link;
  let serverClock;
  let disconnectedAt;
  let connectionError = false;
  let sending = false;
  let ended = false;
  const clockTime = () => serverClock ? serverClock.time + performance.now() - serverClock.received : Date.now();

  function readSession(storage) {
    try {
      const saved = JSON.parse(window[storage].getItem(key));
      const now = Date.now();
      if (Number.isFinite(saved?.start) && saved.start <= now &&
          (saved.paused == null || Number.isFinite(saved.paused) && saved.paused >= saved.start && saved.paused <= now)) return saved;
    } catch { /* The simulation also works without browser storage. */ }
  }
  function save() {
    const value = JSON.stringify(session);
    if (shared) {
      try { localStorage.setItem(key, value); return; } catch { /* Keep the current tab usable. */ }
    }
    try { sessionStorage.setItem(key, value); } catch { /* Optional across reloads. */ }
  }
  function loadLocal() {
    if (shared) {
      sharing.textContent = 'В браузере синхронизируются вкладки с этой поездкой.';
      session = readSession('localStorage') || readSession('sessionStorage');
    } else {
      session = readSession('sessionStorage');
      if (!session) {
        session = { start: Date.now(), paused: null };
        save();
      }
    }
  }
  if (local) loadLocal();
  const localCourse = simulationCourse(station, routeCatalog, routeId);
  let points, positionAt, project;
  let viewport, bikeMarker, bikeTrail, schemeMarker, schemeTrail, trailLegend, lastSample, fit, timer;
  let trail = [];
  let following = false;
  function checkpoint(saved) {
    const point = saved?.point;
    if (Number.isFinite(point?.at) && point.at <= clockTime() &&
      Number.isFinite(point.elapsed) && point.elapsed >= samplePeriod) return point;
  }
  let point = checkpoint(session);
  function centerOnBike(animate) {
    const last = trail.at(-1);
    if (!last) return;
    if (viewport.visible) viewport.map.panTo(last, { animate: animate && motionAllowed(), duration: .45 });
    else viewport.navigation.center(schemeMarker);
  }
  function setFollowing(enabled) {
    following = enabled;
    follow.setAttribute('aria-pressed', String(enabled));
    card.toggleAttribute('data-track-following', enabled);
    if (enabled) centerOnBike(true);
  }
  function showMap() {
    points = simulationPoints(session.course ?? localCourse);
    positionAt = pathSampler(points);
    project = schemeProjector(points, 560, 354);
    const line = points.map(point => project(point).join(',')).join(' ');
    const [x,y] = project(points[0]);
    widget.innerHTML = mapStage({
      label: 'Карта симуляции велосипеда', schemeLabel: 'Схема симуляции велосипеда', schemeBadge: 'Схема',
      scheme: `<svg class="route-scheme" viewBox="0 0 560 354" aria-hidden="true">
        <g data-map-context></g>
        <polyline class="track-line" points="${line}"/><polyline class="track-trail"/><circle class="track-station" cx="${x}" cy="${y}" r="6"/>
        <g class="track-marker" visibility="hidden"><circle r="21"/><svg x="-13" y="-13" width="26" height="26" viewBox="0 0 24 24">${icon('bike')}</svg></g></svg>`,
    }) + `<p class="track-map-key"><span>Станция · ${escapeHtml(station.name)}</span><span>${icon('bike')} Велосипед</span>
      <span class="track-trail-key" hidden>Последние точки</span></p>`;
    schemeMarker = widget.querySelector('.track-marker');
    void drawMapContext(widget.querySelector('[data-map-context]'), project, 560, 354);
    schemeTrail = widget.querySelector('.track-trail');
    trailLegend = widget.querySelector('.track-trail-key');
    widget.hidden = mapActions.hidden = false;
    viewport = mountMapViewport(widget, (L, map) => {
      fit = () => map.fitBounds(points, { padding: [32,32], maxZoom: 17, animate: false });
      fit();
      L.polyline(points, { color: '#517b5c', dashArray: '6 6', weight: 3, interactive: false }).addTo(map);
      bikeTrail = L.polyline(trail, { className: 'track-live-trail', color: '#137754', weight: 4, interactive: false }).addTo(map);
      L.circleMarker(points[0], { radius: 5, color: '#23462e', fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(map);
      const last = trail.at(-1);
      bikeMarker = L.marker(last || points[0], { icon: L.divIcon({
        className: 'track-leaflet-bike', html: icon('bike'), iconSize: [30,30],
      }), opacity: last ? 1 : 0, keyboard: false, interactive: false }).addTo(map);
    }, () => { bikeMarker = bikeTrail = fit = undefined; }, {
      onDrag: () => { if (following) setFollowing(false); },
      onEngineChange: () => { if (following) centerOnBike(false); },
    });
  }
  function drawSample({ at, elapsed }) {
    lastSample = { at, elapsed };
    const count = Math.min(trailLength, Math.floor(elapsed / samplePeriod));
    trail = Array.from({ length: count }, (_, i) => positionAt(elapsed - (count - i - 1) * samplePeriod));
    const last = trail.at(-1);
    const [x,y] = project(last);
    schemeMarker.style.transform = `translate(${x}px,${y}px)`;
    schemeMarker.setAttribute('visibility','visible');
    schemeTrail.setAttribute('points', trail.map(value => project(value).join(',')).join(' '));
    trailLegend.hidden = count < 2;
    bikeMarker?.setLatLng(last).setOpacity(1);
    bikeTrail?.setLatLngs(trail);
    if (following) centerOnBike(true);
    coordinates.textContent = last.map(n => n.toFixed(5)).join(', ');
    const date = new Date(at);
    time.dateTime = date.toISOString();
    time.textContent = formatDate(at) + ' · ' + formatTime(at) + ':' + String(date.getUTCSeconds()).padStart(2, '0');
    card.querySelector('dl').hidden = false;
    center.disabled = follow.disabled = false;
  }
  function clearSample() {
    lastSample = undefined;
    trail = [];
    setFollowing(false);
    center.disabled = follow.disabled = true;
    card.querySelector('dl').hidden = true;
    schemeMarker.setAttribute('visibility', 'hidden');
    schemeTrail.setAttribute('points', '');
    trailLegend.hidden = true;
    bikeMarker?.setOpacity(0);
    bikeTrail?.setLatLngs(trail);
  }
  function showSignal(message, state) {
    if (signal.textContent !== message) signal.textContent = message;
    card.dataset.signal = state;
  }
  function update() {
    clearTimeout(timer);
    const state = simulationPhase(session);
    toggle.hidden = ended;
    toggle.disabled = sending || !local && !serverClock && !connectionError;
    const label = sending ? 'Сохраняем сигнал…' : connectionError ? 'Проверить связь'
      : toggle.disabled ? 'Проверяем сигнал…'
        : state === 'idle' ? 'Запустить симуляцию' : state === 'running' ? 'Приостановить сигнал' : 'Возобновить сигнал';
    if (label !== toggle.textContent) toggle.textContent = label;
    if (ended) {
      showSignal('Поездка завершена.', 'paused');
      return;
    }
    if (!session) {
      showSignal(connectionError ? 'Связь с сервером недоступна. Координат пока нет.'
        : toggle.disabled ? 'Проверяем состояние симуляции…' : 'Координаты ещё не получены', connectionError ? 'offline' : 'waiting');
      return;
    }
    if (!viewport) showMap();
    const now = clockTime();
    const running = state === 'running';
    const confirmed = serverClock ? Math.min(now, serverClock.time + clockGrace, disconnectedAt ?? Infinity) : now;
    const held = running && (connectionError || confirmed < now);
    const elapsed = Math.max(0, (session.paused ?? confirmed) - session.start);
    point = simulationPoint(session, confirmed, point);
    const at = point?.at;
    if (point && (at !== lastSample?.at || point.elapsed !== lastSample?.elapsed)) drawSample(point);
    else if (!point && lastSample) clearSample();
    const age = at == null ? null : Math.max(0, now - at);
    const stale = age != null && age >= staleAfter;
    const status = stale ? 'Данные устарели · показана последняя точка'
      : held ? (at == null ? 'Ожидаем ответ сервера…' : 'Ожидаем ответ сервера · показана последняя точка')
        : !running ? (at == null ? 'Сигнал на паузе · координат ещё нет' : 'Сигнал на паузе')
          : at == null ? 'Ожидаем первую точку…' : 'Координаты обновляются';
    showSignal(status, stale ? 'stale' : held ? 'offline' : !running ? 'paused' : at == null ? 'waiting' : 'live');
    ageLabel.hidden = (running && !held) || age == null;
    if (running && !held && !document.hidden) timer = setTimeout(update, samplePeriod - elapsed % samplePeriod);
    if (!ageLabel.hidden) {
      const [unit, interval] = age < 60_000 ? ['second', 1000] : age < 3_600_000 ? ['minute', 60_000] : ['hour', 3_600_000];
      ageLabel.textContent = age < 1000 ? 'только что' : relativeTime.format(-Math.floor(age / interval), unit);
      if (!document.hidden) timer = setTimeout(update, Math.min(interval - age % interval, stale ? Infinity : staleAfter - age));
    }
  }
  function adopt(latest) {
    if (latest) {
      session = latest;
      point = checkpoint(latest);
      update();
    }
  }
  function changeSignal() {
    const phase = simulationPhase(session);
    if (!local) {
      feedback.textContent = '';
      if (connectionError) void link.request();
      else if (serverClock && !sending && !ended) void link.request({
        action: simulationCommands[phase], expected: session?.revision ?? null, requestId: crypto.randomUUID(),
      });
      return;
    }
    const change = () => {
      if (!card.isConnected) return;
      if (shared) adopt(readSession('localStorage'));
      if (phase !== simulationPhase(session)) return;
      const now = Date.now();
      if (phase === 'idle') session = { start: now, paused: null };
      else if (phase === 'running') session.paused = now;
      else session = { start: session.start + now - session.paused, paused: null };
      update();
      session.point = point;
      save();
    };
    if (shared && navigator.locks) void navigator.locks.request(key, change).catch(change);
    else change();
  }
  function refreshSession() {
    const latest = local && shared && readSession('localStorage');
    if (latest) adopt(latest);
    else update();
  }
  const onSharedSession = event => { if (event.key === key) refreshSession(); };
  const onRestore = event => { if (event.persisted) refreshSession(); };
  toggle.addEventListener('click', changeSignal);
  follow.addEventListener('click', () => setFollowing(!following));
  center.addEventListener('click', () => centerOnBike(true));
  reset.addEventListener('click', () => { setFollowing(false); viewport.navigation.reset(); fit?.(); });
  jump?.addEventListener('click', () => {
    card.querySelector('h2').focus({ preventScroll: true });
    card.scrollIntoView({ block: 'start', behavior: motionAllowed() ? 'smooth' : 'instant' });
  });
  document.addEventListener('visibilitychange', refreshSession);
  window.addEventListener('pageshow', onRestore);
  if (shared) window.addEventListener('storage', onSharedSession);
  if (!local) link = connectRideSimulation(card, card.dataset.trackKey, {
    onSnapshot(snapshot) {
      if (snapshot.supported === false) {
        local = true;
        connectionError = false;
        loadLocal();
        point = checkpoint(session);
        update();
        return;
      }
      serverClock = { time: snapshot.serverTime, received: performance.now() };
      connectionError = false;
      disconnectedAt = undefined;
      if (!sharing.textContent) sharing.textContent = 'Режим и последняя точка общие для устройств клиента и сотрудника.';
      if (!snapshot.active) {
        ended = true;
        update();
        root.dispatchEvent(new Event('velostation:status-refresh'));
        return;
      }
      if (session?.revision !== snapshot.session?.revision) {
        session = snapshot.session;
        point = checkpoint(session);
      }
      update();
    },
    onError(error, command) {
      connectionError = true;
      disconnectedAt ??= clockTime();
      if (command) feedback.textContent = error.message;
      update();
    },
    onSending(value) { sending = value; update(); },
  });
  update();
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', refreshSession);
    window.removeEventListener('pageshow', onRestore);
    if (shared) window.removeEventListener('storage', onSharedSession);
    link?.destroy();
    viewport?.destroy();
  };
}
