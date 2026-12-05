import { api } from './api.js';
import { bikeLabelDialog, mountBikeLabels } from './bike-label.js';
import { bikeOptions, options } from './rental-fields.js';
import { formatDateRange, formatDateTime, pickupOpensAt, stationById, stations, types } from './rentals.js';
import { escapeHtml, icon } from './views.js';
import { motionAllowed } from './motion.js';
import { moveBikeForm, showBikeTransfers, transferHistorySection } from './staff-bike-transfer.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';
import { fleetBikeState } from './fleet-status.js';
import { fleetActivityLoader, fleetActivityPanel } from './fleet-activity.js';
import { bikeNumber, isBikeNumber } from './bike-registration-data.js';
import { fleetMapView, mountFleetMap } from './fleet-map.js';

const states = {
  free: ['Свободны', 'Свободен', 'check'],
  riding: ['В прокате', 'В прокате', 'bike'],
  reserved: ['К выдаче', 'К выдаче', 'calendar'],
  planned: ['Бронь позже', 'Бронь позже', 'clock'],
  repair: ['В ремонте', 'В ремонте', 'tool'],
};

function repairWorkView(recent) {
  return `<section class="ops-panel fleet-workshop" aria-labelledby="fleet-workshop-title" data-fleet-workshop hidden>
    <header><span class="feature-icon">${icon('tool')}</span><h2 id="fleet-workshop-title">Ремонтная очередь</h2>
      <label>Порядок <select data-fleet-repair-order>${options([['oldest', 'Дольше в ремонте'], ['recent', 'Недавно добавлены']], recent ? 'recent' : 'oldest')}</select></label>
    </header>
    <dl><div><dt>В ремонте</dt><dd data-workshop-bikes></dd></div>
      <div><dt>Станций</dt><dd data-workshop-stations></dd></div>
      <div data-workshop-longest><dt>Дольше всего</dt><dd><button type="button" data-workshop-open>${icon('arrow')} <span></span></button><small></small></dd></div></dl>
  </section>`;
}

function releaseDialog() {
  return `<dialog id="fleet-release" class="rental-dialog fleet-release-dialog" aria-labelledby="fleet-release-title">
    <header><span class="feature-icon">${icon('tool')}</span><div><h2 id="fleet-release-title" tabindex="-1" autofocus>Возврат в парк</h2>
      <p data-release-bike></p></div></header>
    <div class="fleet-release-context"><p data-release-reason></p><small data-release-time></small></div>
    <form data-action="bikeRepair" class="form-grid">
      <input type="hidden" name="bikeId"><input type="hidden" name="since"><input type="hidden" name="operation" value="release">
      <p class="fleet-release-instructions">Убедитесь, что велосипед исправен. После подтверждения ремонт будет закрыт в журнале.</p>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="fleet-release-actions">
        <button type="button" class="button button-outline" data-cancel-release>Отмена</button>
        <button type="submit" class="button button-dark" aria-label="Подтвердить возврат в парк">${icon('check')} Подтвердить</button>
      </div>
      <button type="button" class="button button-outline" data-retry data-release-refresh>${icon('refresh')} Обновить данные о ремонте</button>
    </form>
  </dialog>`;
}

function registrationDialog(stationId) {
  return `<dialog class="rental-dialog" id="fleet-registration" aria-labelledby="fleet-registration-title">
    <header><span class="feature-icon">${icon('bike')}</span><div><h2 id="fleet-registration-title">Добавить велосипед</h2>
      <p>После добавления велосипед будет доступен для аренды на выбранной станции.</p></div></header>
    <form data-action="registerFleetBike" class="form-grid">
      <label for="fleet-frame-number">Номер на раме</label>
      <input id="fleet-frame-number" name="bikeId" required maxlength="64" placeholder="Например, VS-042"
        aria-describedby="fleet-frame-help" autocomplete="off" autocapitalize="none" spellcheck="false" autofocus>
      <small id="fleet-frame-help">Латинские буквы, цифры и дефис. Номер используется для старта без QR.</small>
      <label for="fleet-bike-type">Тип велосипеда</label>
      <select id="fleet-bike-type" name="typeId" required>${options([['', 'Выберите тип'], ...bikeOptions()])}</select>
      <label for="fleet-register-station">Станция</label>
      <select id="fleet-register-station" name="stationId" required>
        ${options([['', 'Выберите станцию'], ...stations.map(s => [s.id, s.name])], stationId)}</select>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="fleet-page-actions"><button class="button button-dark" type="submit">Добавить в парк</button>
        <button class="button button-outline" type="button" data-cancel-registration>Отмена</button></div>
    </form>
  </dialog>`;
}

export function staffBikesView(fleet, params, notice) {
  const status = params.get('status');
  const requestedBike = bikeNumber(params.get('bike'));
  const exactBike = isBikeNumber(requestedBike) ? requestedBike : '';
  const search = exactBike || params.get('q') || '';
  const repairBike = params.get('repair') === '1' ? search : '';
  const canRegister = fleet.canRegister && stations.length && Object.keys(types).length;
  const now = Date.now();
  return `<section class="container ops-page fleet-page" data-fleet-open-repair="${escapeHtml(repairBike)}">
    <header class="ops-shift-head fleet-head">
      <div class="ops-title ops-shift-title"><div><h1>Велосипеды</h1><p>Парк по станциям</p></div>
        <button class="button button-outline" type="button" data-retry aria-label="Обновить">${icon('refresh')} <span>Обновить</span></button></div>
      <div class="ops-shift-tools"><div class="fleet-page-actions fleet-page-toolbar" role="group" aria-label="Управление парком">
        ${canRegister ? `<button class="button button-primary" type="button" data-add-bike aria-label="Добавить велосипед" aria-haspopup="dialog" aria-controls="fleet-registration">
          ${icon('plus')} <span class="fleet-action-full">Добавить велосипед</span><span class="fleet-action-short" aria-hidden="true">Добавить</span></button>` : ''}
        <a class="button button-outline" href="/staff/stations">${icon('pin')}
          <span class="fleet-action-full">Управление станциями</span><span class="fleet-action-short">Станции</span></a>
        <a class="button button-outline" href="/staff/reports">${icon('tool')}
          <span class="fleet-action-full">Сообщения о неисправностях</span><span class="fleet-action-short">Обращения</span></a>
      </div><p class="ops-freshness" data-state="current">Данные на <time datetime="${new Date(now).toISOString()}">${formatDateTime(now)}</time></p></div>
    </header>
    ${notice ? `<p class="ops-notice" role="status" tabindex="-1" data-fleet-notice>${icon('check')} ${escapeHtml(notice)}</p>` : ''}
    ${fleet.canRepair ? '' : '<p class="fleet-note" role="status">Доступен просмотр парка. Для учёта ремонта требуется обновление базы Supabase.</p>'}
    <div class="ops-panel fleet-filters"><div class="fleet-tools"><label>Станция<select aria-label="Станция" data-fleet-station>
      ${options([['', 'Все станции'], ...stations.map(s => [s.id, s.name])], params.get('station'))}</select></label>
      <label>Тип<select aria-label="Фильтр по типу" data-fleet-type>${options([['', 'Все типы'], ...bikeOptions()], params.get('type'))}</select></label>
    <label class="fleet-number-filter">Номер велосипеда<input type="search" data-fleet-search placeholder="Поиск по номеру" value="${escapeHtml(search)}"
      ${exactBike ? 'aria-describedby="fleet-exact-hint" ' : ''}data-exact-frame="${escapeHtml(exactBike)}">
      <small id="fleet-exact-hint"${exactBike ? '' : ' hidden'}>Точный номер из открытой карточки</small></label>
    </div>
    <div class="ops-queue-filters fleet-tiles" role="group" aria-label="Фильтр по состоянию">${[['', ['Все', '', 'bike']], ...Object.entries(states)].map(([key, [label, , symbol]]) =>
      `<button type="button" data-fleet-state="${key}" aria-pressed="${(status || '') === key}">
        <span class="fleet-tile-label">${icon(symbol)} ${label}</span><strong></strong></button>`).join('')}</div>
    <div class="fleet-results"><span role="status" tabindex="-1" data-fleet-count></span><div>
      <button type="button" data-fleet-reset>Сбросить фильтры</button>
      <button type="button" class="button button-outline" data-fleet-labels aria-haspopup="dialog">${icon('scan')} QR для списка</button></div></div></div>
    ${repairWorkView(params.get('order') === 'recent')}
    ${fleetMapView(params.get('view') === 'map')}
    <div data-fleet-list></div>${bikeLabelDialog()}${fleet.canRepair ? releaseDialog() : ''}${canRegister ? registrationDialog(params.get('station')) : ''}</section>`;
}

function repairStaffName(staff) {
  return staff?.name || (staff?.id ? 'Сотрудник ' + staff.id : 'Сотрудник не записан');
}

function repairDuration(elapsed) {
  const minutes = Math.floor(Math.max(0, elapsed) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  const remainder = minutes % 60;
  const duration = [days && days + '\u00a0д', hours && hours + '\u00a0ч', remainder && remainder + '\u00a0мин'].filter(Boolean).join(' ');
  return duration || 'менее минуты';
}
function repairPeriod(since, returnedAt) {
  if (returnedAt == null || returnedAt < since) return 'С ' + formatDateTime(since);
  return formatDateRange(since, returnedAt) + ' · ' + repairDuration(returnedAt - since);
}
function repairEvent(label, staff, at) {
  return `<div><dt>${label}</dt><dd><strong>${escapeHtml(repairStaffName(staff))}</strong>
    <time datetime="${new Date(at).toISOString()}">${formatDateTime(at)}</time></dd></div>`;
}
function repairEntry({ since, note, returnedAt, sentBy, returnedBy }, open) {
  const active = returnedAt == null;
  return `<li><details class="repair-entry${active ? ' repair-active' : ''}"${open || active ? ' open' : ''}>
    <summary><span class="repair-entry-icon">${icon(active ? 'tool' : 'check')}</span>
      <span class="repair-title"><strong>${escapeHtml(note || 'Причина не указана')}</strong><small>${repairPeriod(since, returnedAt)}</small></span>
      <span class="repair-state">${active ? 'Ещё в ремонте' : 'Завершён'}</span><i class="history-chevron" aria-hidden="true"></i></summary>
    <dl>${repairEvent('Отправил в ремонт', sentBy, since)}
      ${active ? '' : repairEvent('Вернул в парк', returnedBy, returnedAt)}</dl>
  </details></li>`;
}

const repairPageSize = 5;
const repairSearchText = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
function showRepairEntries(panel, repairs, query) {
  const searchable = repairs.length > repairPageSize;
  panel.innerHTML = `${searchable ? `<div class="repair-tools"><label>${icon('search')} Причина или сотрудник
      <input type="search" placeholder="Найти в истории" value="${escapeHtml(query)}"></label>
      <span role="status" data-repair-matches></span></div>` : ''}
    <ol aria-label="Записи о ремонте"></ol>${searchable ? '<button type="button" class="repair-more" hidden>Показать ещё</button>' : ''}`;
  const list = panel.querySelector('ol');
  if (!searchable) {
    list.innerHTML = repairs.map((repair, i) => repairEntry(repair, i === 0)).join('');
    return;
  }
  const input = panel.querySelector('input');
  const count = panel.querySelector('[data-repair-matches]');
  const more = panel.querySelector('.repair-more');
  const records = repairs.map(row => ({ row, text: repairSearchText([
    row.note || 'Причина не указана', repairStaffName(row.sentBy), row.returnedAt == null ? '' : repairStaffName(row.returnedBy),
  ].join(' ')) }));
  let matches;
  function showNext(focusNew) {
    const start = list.childElementCount;
    list.insertAdjacentHTML('beforeend', matches.slice(start, start + repairPageSize)
      .map(({ row }, i) => repairEntry(row, start + i === 0)).join(''));
    const shown = list.childElementCount;
    more.hidden = shown === matches.length;
    count.textContent = matches.length ? `Показано ${shown} из ${matches.length}` : 'Совпадений нет';
    if (focusNew) list.children[start]?.querySelector('summary').focus();
  }
  function filter() {
    const words = repairSearchText(input.value).split(/\s+/).filter(Boolean);
    matches = records.filter(({ text }) => words.every(word => text.includes(word)));
    list.replaceChildren();
    showNext(false);
  }
  input.addEventListener('input', filter);
  more.addEventListener('click', () => showNext(true));
  filter();
}
async function loadRepairHistory(details, bikeId, query) {
  const panel = details.querySelector('[data-repair-entries]');
  const count = details.querySelector('[data-repair-count]');
  if (panel.getAttribute('aria-busy') === 'true') return;
  panel.setAttribute('aria-busy', 'true');
  panel.innerHTML = '<p class="repair-message" role="status">Загружаем историю…</p>';
  try {
    const repairs = await api.bikeRepairHistory(bikeId);
    if (!details.isConnected) return;
    count.textContent = String(repairs.length);
    count.hidden = false;
    if (repairs.length) showRepairEntries(panel, repairs, query);
    else panel.innerHTML = '<p class="repair-message" role="status">Для этого велосипеда пока нет записей о ремонте.</p>';
  } catch (error) {
    if (!details.isConnected) return;
    count.hidden = true;
    panel.innerHTML = '<p class="repair-message" role="status"></p>';
    panel.firstElementChild.textContent = error.message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Повторить';
    retry.addEventListener('click', () => {
      details.querySelector(':scope > summary').focus({ preventScroll: true });
      void loadRepairHistory(details, bikeId, query);
    });
    panel.append(' ', retry);
  } finally {
    panel.setAttribute('aria-busy', 'false');
  }
}

function bikeRow(bike, state, { canRepair, canTransfer }, href, now, { cardOpen, historyOpen, draft }) {
  const {id, bookingStatus, repairSince, repairNote} = bike;
  const [, label, symbol] = states[state];
  let detail = '';
  if (state === 'repair') detail = 'С ' + formatDateTime(repairSince) + ' · ' + repairDuration(now - repairSince) + (repairNote ? ' · ' + repairNote : '');
  if (bookingStatus === 'picked_up') detail = (bike.endsAt <= now ? 'Просрочен возврат · ' : 'Вернуть до ') + formatDateTime(bike.endsAt);
  if (bookingStatus === 'booked') detail = (state === 'planned' ? 'Выдача с ' + formatDateTime(pickupOpensAt(bike)) : 'Начало брони · ' + formatDateTime(bike.startsAt));
  const history = href('/staff/history?' + new URLSearchParams({bike:id}));
  const hiddenId = `<input type="hidden" name="bikeId" value="${escapeHtml(id)}">`;
  let action = '';
  if (canRepair && state === 'repair') {
    action = `<button type="button" class="button button-outline" data-fleet-release aria-haspopup="dialog" aria-controls="fleet-release">Вернуть в парк</button>`;
  } else if (canRepair && !bookingStatus) {
    const note = draft?.note ?? '';
    action = `<details class="fleet-repair-form"${draft?.open ? ' open' : ''}><summary>${icon('tool')} В ремонт</summary>
      <form data-action="bikeRepair">${hiddenId}<input type="hidden" name="operation" value="repair">
      <label for="repair-note-${escapeHtml(id)}">Неисправность</label>
      <span class="repair-length" aria-hidden="true">${note.length} / 240</span>
      <textarea rows="3" name="note" id="repair-note-${escapeHtml(id)}" maxlength="240" placeholder="Например, прокол заднего колеса" aria-describedby="repair-help-${escapeHtml(id)}">
${escapeHtml(note)}</textarea>
      <small id="repair-help-${escapeHtml(id)}">Описание необязательно. Во время ремонта велосипед недоступен для аренды.</small>
      <button type="submit" class="button button-dark">Отправить в ремонт</button>
      <p class="form-message" role="status"></p></form></details>`;
  }
  return `<li class="fleet-row" data-bike="${escapeHtml(id)}" data-kind="${state}">
    <details class="fleet-bike-card" name="fleet-bike-${escapeHtml(bike.stationId)}"${cardOpen ? ' open' : ''}>
    <summary><span class="fleet-id"><span class="fleet-bike-icon">${icon(types[bike.type]?.icon || 'bike')}</span>
      <span><strong>${escapeHtml(id.toUpperCase())}</strong><small>${escapeHtml(types[bike.type]?.name ?? bike.type)}</small></span></span>
      <span class="ops-status">${icon(symbol)}${label}</span><i class="history-chevron" aria-hidden="true"></i>
      ${detail ? `<small class="fleet-detail">${escapeHtml(detail)}</small>` : ''}</summary>
    <div class="fleet-bike-body"><div class="fleet-actions"><a href="${escapeHtml(history)}" aria-label="История велосипеда ${escapeHtml(id.toUpperCase())}">${icon('history')} История аренды</a>
      <a href="${escapeHtml(href('/staff/reports?' + new URLSearchParams({ bike:id })))}">${icon('tool')} Сообщения</a>
      <button class="fleet-label-button" type="button" data-bike-label aria-haspopup="dialog" aria-controls="frame-label">${icon('scan')} QR велосипеда</button>${action}</div>
    ${fleetActivityPanel()}
    ${canTransfer ? moveBikeForm(bike) : ''}
    <details class="repair-history" ${historyOpen ? 'open' : ''}>
      <summary>${icon('history')} <span>История ремонтов<span class="sr-only"> велосипеда ${escapeHtml(id.toUpperCase())}</span></span>
        <span class="repair-count" data-repair-count hidden></span><i class="history-chevron" aria-hidden="true"></i></summary>
      <div data-repair-entries></div>
    </details>
    ${canTransfer ? transferHistorySection(bike) : ''}
    ${bike.registeredAt != null ? `<p class="fleet-registration-audit">${icon('history')} <span>Добавлен в парк <time datetime="${new Date(bike.registeredAt).toISOString()}">${formatDateTime(bike.registeredAt)}</time>${bike.registeredBy ? ' · ' + escapeHtml(bike.registeredBy) : ''}</span></p>` : ''}
    </div></details></li>`;
}

function mountFleetRelease(list, dialog, bikes) {
  if (!dialog) return () => {};
  const form = dialog.querySelector('form');
  const feedback = form.querySelector('.form-message');
  list.addEventListener('click', event => {
    const trigger = event.target.closest('[data-fleet-release]');
    if (!trigger) return;
    const bike = bikes.get(trigger.closest('[data-bike]').dataset.bike);
    if (!bike || !Number.isFinite(bike.repairSince)) return;
    const station = stationById(bike.stationId);
    form.elements.bikeId.value = bike.id;
    form.elements.since.value = bike.repairSince;
    dialog.querySelector('[data-release-bike]').textContent = bike.id.toUpperCase() + (station ? ' · ' + station.name : '');
    dialog.querySelector('[data-release-reason]').textContent = bike.repairNote || 'Причина не указана';
    dialog.querySelector('[data-release-time]').textContent = 'В ремонте с ' + formatDateTime(bike.repairSince);
    feedback.textContent = '';
    dialog.showModal();
  });
  form.querySelector('[data-cancel-release]').addEventListener('click', () => {
    if (!form.dataset.busy) dialog.close();
  });
  dialog.addEventListener('cancel', event => { if (form.dataset.busy) event.preventDefault(); });
  return () => { if (dialog.open) dialog.close(); };
}

export function mountStaffBikes(root, fleet, href, focusBike) {
  let visibleBikes = [];
  const disposeLabels = mountBikeLabels(root, href, () => visibleBikes);
  const select = root.querySelector('[data-fleet-station]');
  const type = root.querySelector('[data-fleet-type]');
  const registration = root.querySelector('#fleet-registration');
  if (registration) {
    const form = registration.querySelector('form');
    root.querySelector('[data-add-bike]').addEventListener('click', () => {
      form.elements.stationId.value = select.value;
      registration.showModal();
    });
    registration.addEventListener('cancel', event => {
      if (form.dataset.busy) event.preventDefault();
    });
    form.querySelector('[data-cancel-registration]').addEventListener('click', () => {
      if (!form.dataset.busy) registration.close();
    });
    form.addEventListener('input', () => { form.querySelector('.form-message').textContent = ''; });
  }
  const search = root.querySelector('[data-fleet-search]');
  const exactHint = root.querySelector('#fleet-exact-hint');
  const buttons = [...root.querySelectorAll('[data-fleet-state]')];
  const list = root.querySelector('[data-fleet-list]');
  const reset = root.querySelector('[data-fleet-reset]');
  const labels = root.querySelector('[data-fleet-labels]');
  const workshop = root.querySelector('[data-fleet-workshop]');
  const order = workshop.querySelector('[data-fleet-repair-order]');
  const workshopLongest = workshop.querySelector('[data-workshop-longest]');
  const workshopOpen = workshopLongest.querySelector('button');
  const snapshot = Date.now();
  const loadActivity = fleetActivityLoader(href, snapshot);
  let status = buttons.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.fleetState ?? '';
  let exact = search.dataset.exactFrame;
  const sorted = fleet.bikes.toSorted((a, b) => a.id.localeCompare(b.id, 'ru', {numeric:true}));
  const byBikeId = new Map(sorted.map(bike => [bike.id, bike]));
  const disposeRelease = mountFleetRelease(list, root.querySelector('#fleet-release'), byBikeId);
  const olderFirst = sorted.toSorted((a, b) => (a.repairSince ?? snapshot) - (b.repairSince ?? snapshot));
  const expanded = new Set(window.history.state?.fleetExpanded ?? stations.slice(0, 1).map(s => s.id));
  const openHistories = new Set(window.history.state?.repairHistories ?? []);
  const openBikes = new Set(window.history.state?.fleetOpenBikes ?? [search.value.trim().toLowerCase()].filter(Boolean));
  const repairBike = root.querySelector('.fleet-page').dataset.fleetOpenRepair;
  if (byBikeId.has(repairBike)) {
    openBikes.add(repairBike);
    openHistories.add(repairBike);
  }
  const drafts = new Map();
  const historyQueries = new Map();
  if (focusBike) openBikes.add(focusBike);
  let mapOpen = Boolean(root.querySelector('[data-fleet-map]')?.open);
  const fleetMap = mountFleetMap(root, { states, select, list,
    onStation(id) { select.value = select.value === id ? '' : id; update(); },
    onToggle(open) { mapOpen = open; save(); },
  });

  function save() {
    const params = new URLSearchParams();
    if (select.value) params.set('station', select.value);
    if (type.value) params.set('type', type.value);
    if (status) params.set('status', status);
    if (status === 'repair' && order.value === 'recent') params.set('order', 'recent');
    if (exact) params.set('bike', exact);
    else if (search.value.trim()) params.set('q', search.value.trim());
    if (mapOpen) params.set('view', 'map');
    const path = '/staff/bikes' + (params.size ? '?' + params : '');
    root.dataset.route = path;
    window.history.replaceState({ ...window.history.state, fleetExpanded:[...expanded], repairHistories:[...openHistories], fleetOpenBikes:[...openBikes] }, '', href(path));
  }
  function draw() {
    const term = search.value.trim().toLowerCase();
    const counts = Object.fromEntries(['', ...Object.keys(states)].map(state => [state, 0]));
    const groups = new Map();
    const mapGroups = new Map();
    visibleBikes = [];
    const bikes = status === 'repair' ? (order.value === 'recent' ? olderFirst.toReversed() : olderFirst) : sorted;
    for (const bike of bikes) {
      if (type.value && type.value !== bike.type) continue;
      if (exact ? bike.id !== exact : term && !bike.id.toLowerCase().includes(term)) continue;
      const state = fleetBikeState(bike, snapshot);
      const matches = !status || status === state;
      if (matches) {
        if (!mapGroups.has(bike.stationId)) mapGroups.set(bike.stationId, { total: 0, states: {} });
        const stationCounts = mapGroups.get(bike.stationId);
        stationCounts.total++;
        stationCounts.states[state] = (stationCounts.states[state] ?? 0) + 1;
      }
      if (select.value && select.value !== bike.stationId) continue;
      counts[state]++;
      counts['']++;
      if (!matches) continue;
      visibleBikes.push(bike);
      if (!groups.has(bike.stationId)) groups.set(bike.stationId, { rows: [], counts: {} });
      const group = groups.get(bike.stationId);
      group.counts[state] = (group.counts[state] ?? 0) + 1;
      group.rows.push(bikeRow(bike, state, fleet, href, snapshot, {
        cardOpen: openBikes.has(bike.id), historyOpen: openHistories.has(bike.id), draft: drafts.get(bike.id),
      }));
    }
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(status === button.dataset.fleetState));
      button.querySelector('strong').textContent = counts[button.dataset.fleetState];
    }
    const filtered = Boolean(select.value || type.value || status || term);
    reset.hidden = !filtered;
    labels.disabled = visibleBikes.length === 0;
    const count = [...groups.values()].reduce((sum, group) => sum + group.rows.length, 0);
    root.querySelector('[data-fleet-count]').textContent = 'Велосипедов в списке: ' + count;
    workshop.hidden = status !== 'repair';
    if (!workshop.hidden) {
      const oldest = order.value === 'recent' ? visibleBikes.at(-1) : visibleBikes[0];
      workshop.querySelector('[data-workshop-bikes]').textContent = count;
      workshop.querySelector('[data-workshop-stations]').textContent = groups.size;
      workshopLongest.hidden = !oldest;
      if (oldest) {
        workshopOpen.dataset.workshopBike = oldest.id;
        workshopOpen.querySelector('span').textContent = oldest.id.toUpperCase();
        workshopLongest.querySelector('small').textContent = repairDuration(snapshot - oldest.repairSince);
      }
    }
    const listedStations = status === 'repair' ? [...groups.keys()].map(stationById).filter(Boolean) : stations;
    list.innerHTML = listedStations.filter(s => !select.value || s.id === select.value).map(s => {
      const { rows, counts } = groups.get(s.id) ?? { rows: [], counts: {} };
      if (!rows.length && (term || status || type.value)) return '';
      const displayed = Object.keys(states).filter(key => counts[key]);
      const countLabel = displayed.length === 1 ? states[displayed[0]][0] + ' ' + rows.length : 'Всего ' + rows.length;
      const breakdown = displayed.length > 1 ? displayed.map(key => `<span data-fleet-status="${key}">${states[key][0]} <b>${counts[key]}</b></span>`).join('') : '';
      const distribution = displayed.map(key => `<i data-fleet-status="${key}" style="flex-grow:${counts[key]}"></i>`).join('');
      const pause = stationPause(s, undefined, snapshot);
      return `<details class="fleet-station" data-station-id="${escapeHtml(s.id)}" ${filtered || expanded.has(s.id) ? 'open' : ''}>
        <summary>${icon('pin')}<span class="fleet-station-name"><strong>${escapeHtml(s.name)}</strong>${s.area ? `<small>${escapeHtml(s.area)}</small>` : ''}</span>
          <span class="fleet-station-count">${countLabel}</span><i class="history-chevron" aria-hidden="true"></i>
          ${breakdown ? `<span class="fleet-breakdown">${breakdown}</span>` : ''}
          ${pause ? `<span class="fleet-station-pause">${icon('clock')} ${escapeHtml(pauseMessage(pause))}</span>` : ''}
          ${distribution ? `<span class="fleet-distribution" aria-hidden="true">${distribution}</span>` : ''}</summary>
        ${rows.length ? `<ul>${rows.join('')}</ul>` : '<p class="fleet-no-bikes">На станции пока нет велосипедов.</p>'}</details>`;
    }).join('');
    if (!list.childElementCount) list.innerHTML = status === 'repair'
      ? '<p class="ops-empty">По этим фильтрам велосипедов в ремонте нет.</p>'
      : '<p class="ops-empty">Велосипеды не найдены.</p>';
    for (const card of list.querySelectorAll('.fleet-station[open] .fleet-bike-card[open]')) {
      void loadActivity(card, card.closest('[data-bike]').dataset.bike);
    }
    fleetMap?.update(mapGroups);
  }
  function update() {
    for (const editor of list.querySelectorAll('.fleet-repair-form')) {
      const note = editor.querySelector('textarea').value;
      const id = editor.closest('[data-bike]').dataset.bike;
      if (note) drafts.set(id, { note, open: editor.open });
      else drafts.delete(id);
    }
    save();
    draw();
  }
  list.addEventListener('input', event => {
    if (event.target.matches('textarea[name="note"]')) {
      event.target.form.querySelector('.repair-length').textContent = event.target.value.length + ' / ' + event.target.maxLength;
    } else if (event.target.matches('.repair-tools input')) {
      historyQueries.set(event.target.closest('[data-bike]').dataset.bike, event.target.value);
    }
  });
  select.addEventListener('change', update);
  order.addEventListener('change', update);
  type.addEventListener('change', update);
  search.addEventListener('input', () => {
    exact = '';
    exactHint.hidden = true;
    search.removeAttribute('aria-describedby');
    update();
  });
  for (const button of buttons) button.addEventListener('click', () => {
    status = status === button.dataset.fleetState ? '' : button.dataset.fleetState;
    update();
  });
  reset.addEventListener('click', () => {
    status = '';
    order.value = 'oldest';
    select.value = type.value = search.value = exact = '';
    exactHint.hidden = true;
    search.removeAttribute('aria-describedby');
    update();
    search.focus();
  });
  workshopOpen.addEventListener('click', () => {
    const card = list.querySelector(`[data-bike="${CSS.escape(workshopOpen.dataset.workshopBike)}"] .fleet-bike-card`);
    if (!card) return;
    card.open = true;
    const target = card.querySelector(':scope > summary');
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: motionAllowed() ? 'smooth' : 'instant' });
  });
  list.addEventListener('toggle', event => {
    const details = event.target;
    if (!details.isConnected) return;
    if (details.matches('.fleet-bike-card')) {
      const bikeId = details.closest('[data-bike]').dataset.bike;
      if (details.open) {
        openBikes.add(bikeId);
        if (details.closest('.fleet-station').open) void loadActivity(details, bikeId);
        const history = details.querySelector('.repair-history[open]');
        if (history && !history.querySelector('[data-repair-entries]').hasChildNodes()) {
          void loadRepairHistory(history, bikeId, historyQueries.get(bikeId) ?? '');
        }
      } else openBikes.delete(bikeId);
      save();
      return;
    }
    if (details.matches('.repair-history')) {
      const bikeId = details.closest('[data-bike]').dataset.bike;
      if (details.open) {
        openHistories.add(bikeId);
        if (details.closest('.fleet-bike-card').open) void loadRepairHistory(details, bikeId, historyQueries.get(bikeId) ?? '');
      } else openHistories.delete(bikeId);
      save();
      return;
    }
    if (details.matches('.fleet-move-history') && details.open) {
      void showBikeTransfers(details, details.closest('[data-bike]').dataset.bike);
      return;
    }
    if (!details.matches('.fleet-station')) return;
    if (details.open) for (const card of details.querySelectorAll('.fleet-bike-card[open]')) {
      void loadActivity(card, card.closest('[data-bike]').dataset.bike);
    }
    if (select.value || type.value || status || search.value.trim()) return;
    if (details.open) expanded.add(details.dataset.stationId);
    else expanded.delete(details.dataset.stationId);
    save();
  }, true);
  draw();
  if (focusBike) {
    const summary = list.querySelector(`[data-bike="${CSS.escape(focusBike)}"] .fleet-bike-card > summary`);
    (summary ?? root.querySelector('[data-fleet-notice], [data-fleet-count]')).focus();
  }
  return () => { disposeLabels(); disposeRelease(); fleetMap?.dispose(); };
}
