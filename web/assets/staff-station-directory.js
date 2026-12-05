import { api } from './api.js';
import { fleetBikeState } from './fleet-status.js';
import { formatDateTime } from './rentals.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';
import { meetingNote, stationMeeting } from './station-meeting.js';
import { escapeHtml, icon } from './views.js';

export const stationsPath = '/staff/stations';
export const stationPage = id => stationsPath + '?' + new URLSearchParams({ station: id });

const views = { all: 'Все станции', active: 'Без паузы', paused: 'На паузе', hidden: 'Скрытые' };
const metrics = { total: 'В парке', reserved: 'К выдаче', riding: 'В прокате', repair: 'В ремонте' };
const searchKey = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim().replace(/\s+/g, ' ');
const keyOf = value => Object.hasOwn(views, value) ? value : 'all';

function stationLinks(station, canManage, canPause) {
  const query = new URLSearchParams({ station: station.id });
  return `<div class="staff-station-links">
    ${canManage ? `<a class="button button-outline" href="${escapeHtml(stationPage(station.id))}" aria-label="Редактировать станцию ${escapeHtml(station.name)}">${icon('tool')} Редактировать</a>` : ''}
    ${canPause && station.active ? `<a href="${escapeHtml(stationPage(station.id) + '&pause=1')}" aria-label="Пауза проката · ${escapeHtml(station.name)}">${icon('clock')} Пауза проката</a>` : ''}
    ${station.active ? `<a href="/staff/bikes?${query}" aria-label="Велосипеды · ${escapeHtml(station.name)}">${icon('bike')} Велосипеды</a>
      <a href="/stations?${query}" aria-label="На карте · ${escapeHtml(station.name)}">${icon('map')} На карте</a>` : ''}
  </div>`;
}

function stationFleet(station) {
  return `<dl class="staff-station-fleet" inert>${Object.entries(metrics).map(([key, title]) => {
    const query = new URLSearchParams({ station: station.id });
    if (key !== 'total') query.set('status', key);
    return `<div><dt>${title}</dt><dd><a href="/staff/bikes?${query}" aria-label="${title} · ${escapeHtml(station.name)}" data-station-metric="${key}">—</a></dd></div>`;
  }).join('')}</dl>`;
}

export function staffStationCard(station, canManage, canPause, selected = false) {
  const pause = stationPause(station);
  const state = pause ? 'paused' : station.active ? 'active' : 'hidden';
  const tag = selected ? 'article' : 'li';
  return `<${tag} class="card staff-station-card" data-managed-station="${escapeHtml(station.id)}" data-station-state="${state}">
    <div class="staff-station-heading"><span class="feature-icon">${icon('pin')}</span>
      <div><h2>${escapeHtml(station.name)}</h2><p data-station-address>${escapeHtml(station.area)}</p></div>
      <span class="staff-station-state" data-active="${station.active}" data-paused="${Boolean(pause)}">${pause ? 'Пауза' : station.active ? 'На карте' : 'Скрыта'}</span>
    </div>
    ${pause ? `<p class="station-pause-summary">${icon('clock')} ${escapeHtml(pauseMessage(pause))}</p>` : ''}
    ${stationFleet(station)}
    <div class="staff-station-details"><code>${escapeHtml(station.id)}</code>
      ${station.changedAt != null ? `<span>Изменена ${formatDateTime(station.changedAt)}${station.changedBy ? ' · ' + escapeHtml(station.changedBy) : ''}</span>` : ''}
      ${selected ? stationMeeting(station) : `<span class="staff-station-note">${meetingNote(station) ? 'Есть подсказка для выдачи' : 'Нет подсказки для выдачи'}</span>`}
    </div>
    ${stationLinks(station, canManage && !selected, canPause && !selected)}
  </${tag}>`;
}

export function staffStationDirectory(rows, params, canManage, canPause) {
  if (!rows.length) return '<p class="ops-empty">В каталоге пока нет станций.</p>';
  const active = keyOf(params.get('view'));
  const counts = { all: rows.length, active: 0, paused: 0, hidden: 0 };
  for (const station of rows) counts[stationPause(station) ? 'paused' : station.active ? 'active' : 'hidden']++;
  return `<div class="ops-panel station-directory-tools" data-station-directory data-directory-view="${active}">
    <div class="ops-queue-filters station-directory-views" role="group" aria-label="Статус станций">
      ${Object.entries(views).map(([value, label]) => `<button type="button" data-station-view-button="${value}" aria-pressed="${active === value}">
        <span>${label}</span><strong>${counts[value]}</strong></button>`).join('')}
    </div>
    <div class="station-directory-search"><label for="station-directory-query">Поиск станции</label>
      <input id="station-directory-query" type="search" placeholder="Название, адрес или код" maxlength="100" autocomplete="off">
    </div>
    <div class="station-directory-results"><span role="status" data-directory-count></span><button type="button" data-reset-directory hidden>Сбросить фильтры</button></div>
  </div>
  <p class="ops-empty" data-empty-directory hidden>Станции с такими параметрами не найдены.</p>
  <ul class="record-list staff-station-list">${rows.map(station => staffStationCard(station, canManage, canPause)).join('')}</ul>`;
}

export function stationFleetStatus() {
  return `<div class="station-fleet-status" data-station-fleet-status><span role="status">Загружаем данные парка…</span>
    <button type="button" class="button button-outline" data-refresh-station-fleet hidden>${icon('refresh')} Повторить загрузку показателей</button></div>`;
}

export function mountStaffStationDirectory(main, href) {
  const cards = Array.from(main.querySelectorAll('[data-managed-station]'));
  if (!cards.length) return;
  const fleetStatus = main.querySelector('[data-station-fleet-status]');
  const message = fleetStatus.querySelector('[role="status"]');
  const retry = fleetStatus.querySelector('button');
  let disposed = false;

  async function loadFleet() {
    retry.hidden = true;
    message.textContent = 'Загружаем данные парка…';
    try {
      const { bikes } = await api.staffFleet();
      if (disposed) return;
      const now = Date.now();
      const grouped = new Map();
      for (const bike of bikes) {
        if (!grouped.has(bike.stationId)) grouped.set(bike.stationId, { total: 0, reserved: 0, riding: 0, repair: 0 });
        const counts = grouped.get(bike.stationId);
        counts.total++;
        const state = fleetBikeState(bike, now);
        if (Object.hasOwn(counts, state)) counts[state]++;
      }
      for (const card of cards) {
        const counts = grouped.get(card.dataset.managedStation);
        for (const metric of card.querySelectorAll('[data-station-metric]')) {
          const value = counts?.[metric.dataset.stationMetric] ?? 0;
          metric.textContent = value;
          metric.setAttribute('aria-label', metric.getAttribute('aria-label') + ' · ' + value);
        }
        card.querySelector('.staff-station-fleet').inert = false;
      }
      message.textContent = 'Парк проверен ' + formatDateTime(now) + ' по Астане.';
    } catch {
      if (disposed) return;
      retry.hidden = false;
      message.textContent = 'Данные парка временно недоступны.';
    }
  }
  retry.addEventListener('click', () => void loadFleet());
  void loadFleet();

  const directory = main.querySelector('[data-station-directory]');
  if (directory) {
    const search = directory.querySelector('input');
    const buttons = [...directory.querySelectorAll('[data-station-view-button]')];
    const reset = directory.querySelector('[data-reset-directory]');
    const count = directory.querySelector('[data-directory-count]');
    const empty = main.querySelector('[data-empty-directory]');
    const terms = cards.map(card => searchKey(`${card.dataset.managedStation} ${card.querySelector('h2').textContent} ${card.querySelector('[data-station-address]').textContent}`));
    let state = directory.dataset.directoryView;
    if (typeof history.state?.stationQuery === 'string') search.value = history.state.stationQuery;
    function show(remember = false) {
      const query = searchKey(search.value).split(' ').filter(Boolean);
      let visible = 0;
      cards.forEach((card, index) => {
        card.hidden = (state !== 'all' && card.dataset.stationState !== state) || !query.every(word => terms[index].includes(word));
        if (!card.hidden) visible++;
      });
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.stationViewButton === state)));
      reset.hidden = state === 'all' && !search.value;
      count.textContent = `Показано ${visible} из ${cards.length}`;
      empty.hidden = visible > 0;
      if (!remember) return;
      const path = state === 'all' ? stationsPath : stationsPath + '?' + new URLSearchParams({ view: state });
      history.replaceState({ ...history.state, stationQuery: search.value }, '', href(path));
      main.dataset.route = path;
    }
    search.addEventListener('input', () => show(true));
    directory.addEventListener('click', event => {
      const button = event.target.closest('[data-station-view-button]');
      if (button) {
        state = button.dataset.stationViewButton;
        show(true);
      } else if (event.target.closest('[data-reset-directory]')) {
        state = 'all';
        search.value = '';
        show(true);
        search.focus();
      }
    });
    show();
  }
  return () => { disposed = true; };
}
