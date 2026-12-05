import { formatDateTime } from './rentals.js';
import { stationCoordinate } from './station-management-data.js';
import { mapStage, mountMapViewport } from './street-maps.js';
import { escapeHtml, icon } from './views.js';
import { options } from './rental-fields.js';
import { pauseDurations, stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';
import { meetingNote, stationMeeting } from './station-meeting.js';
import { mountStaffStationDirectory, staffStationCard, staffStationDirectory, stationFleetStatus, stationPage, stationsPath } from './staff-station-directory.js';

const astana = [51.1283, 71.4305];

function pausePanel(station, reveal) {
  const pause = stationPause(station);
  const common = `<input type="hidden" name="id" value="${escapeHtml(station.id)}">
    <input type="hidden" name="expected" value="${escapeHtml(station.pauseRevision)}">`;
  const feedback = `<p class="form-message" role="status" tabindex="-1"></p>
    <a class="station-load-current" href="${escapeHtml(stationPage(station.id) + '&pause=1')}" data-pause-reload hidden>Открыть актуальный статус</a>`;
  return `<details class="card staff-pause-panel"${pause || reveal ? ' open' : ''}>
    <summary${reveal ? ' data-station-pause-focus' : ''}><span class="feature-icon">${icon('clock')}</span><span><strong>Пауза проката</strong>
      <small>${pause ? escapeHtml(pauseMessage(pause)) : 'Пауза выключена'}</small></span>
      <i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="staff-pause-body">
      <p>Пауза закрывает станцию для новых стартов. Срок отсчитывается с момента сохранения. Выдача по действующим броням и возврат остаются доступны.</p>
      <form class="form-grid" data-action="stationPause">
        ${common}<input type="hidden" name="action" value="pause">
        <label>Длительность<select name="minutes">${options(pauseDurations, 60)}</select></label>
        <label>Сообщение для клиентов<input name="reason" maxlength="160" value="${escapeHtml(pause?.reason)}"
          placeholder="Например, обслуживание велопарка" required></label>
        ${feedback}
        <button class="button button-dark" type="submit">${pause ? 'Задать новую паузу' : 'Приостановить прокат'}</button>
      </form>
      ${pause ? `<form class="form-grid" data-action="stationPause">${common}<input type="hidden" name="action" value="resume">
        ${feedback}<button class="button button-outline" type="submit">${icon('check')} Возобновить прокат</button></form>` : ''}
      ${station.pauseChangedAt != null ? `<p class="station-pause-audit">${icon('history')} Изменено ${formatDateTime(station.pauseChangedAt)}
        ${station.pauseChangedBy ? ' · ' + escapeHtml(station.pauseChangedBy) : ''}</p>` : ''}
    </div></details>`;
}

function stationEditor(station, center, canDescribe) {
  return `<section class="card staff-station-editor" aria-labelledby="station-editor-title">
    <h2 id="station-editor-title" tabindex="-1" data-station-editor-title>${station ? 'Редактирование станции' : 'Новая станция'}</h2>
    <form class="form-grid staff-station-form" data-action="saveStation" data-center-lat="${center[0]}" data-center-lon="${center[1]}">
      <input type="hidden" name="action" value="${station ? 'edit' : 'add'}">
      <input type="hidden" name="expected" value="${escapeHtml(station?.revision)}">
      <div class="form-grid station-editor-fields">
        ${station ? `<input type="hidden" name="id" value="${escapeHtml(station.id)}">` :
          `<label>Код станции<input name="id" maxlength="64" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Например, central-park"></label>
          <small class="station-editor-hint">Код используется в ссылках. Латинские буквы, цифры и дефис.</small>`}
        <label>Название<input name="name" required maxlength="100" value="${escapeHtml(station?.name)}"></label>
        <label>Адрес или ориентир<input name="area" required maxlength="180" value="${escapeHtml(station?.area)}"></label>
        ${canDescribe ? `<div class="station-editor-instructions"><label for="station-meeting-note">Как найти станцию <small>(необязательно)</small></label>
          <textarea id="station-meeting-note" name="meetingNote" maxlength="240" rows="3" aria-describedby="station-meeting-hint"
            placeholder="Например, стойка проката справа от главного входа">${escapeHtml(station?.meeting_note)}</textarea>
          <p class="station-editor-hint" id="station-meeting-hint">Подсказка видна всем на карте, в билете и при возврате.</p></div>` : ''}
      </div>
      <div class="form-grid station-editor-fields">
        <div class="split-fields station-coordinate-fields">
          <label>Широта<input name="lat" required inputmode="decimal" maxlength="24" value="${escapeHtml(station?.lat)}"></label>
          <label>Долгота<input name="lon" required inputmode="decimal" maxlength="24" value="${escapeHtml(station?.lon)}"></label>
        </div>
        <div class="staff-station-map" data-station-editor-map>
          ${mapStage({ label: 'Выбор точки станции', schemeLabel: 'Ввод точки станции', schemeBadge: '', interactiveScheme: false,
            scheme: '<p class="station-map-placeholder">Точку можно задать широтой и долготой.</p>' })}
          <p class="station-editor-hint">Нажмите на карту или перетащите метку, чтобы уточнить точку.</p>
        </div>
      </div>
      <details class="station-editor-preview" data-station-preview>
        <summary>${icon('screen')} <span>Как станцию увидит клиент</span><i class="history-chevron" aria-hidden="true"></i></summary>
        <div class="station-preview-content"><div><h3 data-preview-name>${escapeHtml(station?.name || 'Название станции')}</h3>
          <p data-preview-address>${escapeHtml(station?.area || 'Адрес или ориентир')}</p></div>
          ${stationMeeting(station, true)}
          <p data-preview-no-note${meetingNote(station) ? ' hidden' : ''}>В билете и при возврате будет указан адрес станции.</p>
        </div>
      </details>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="fleet-page-actions">
        <button class="button button-dark" type="submit">${icon(station ? 'check' : 'plus')} ${station ? 'Сохранить изменения' : 'Добавить станцию'}</button>
        <a class="button button-outline" href="${stationsPath}">К списку</a>
        ${station ? `<a class="station-load-current" href="${escapeHtml(stationPage(station.id))}" data-station-reload hidden>Открыть актуальные данные</a>` : ''}
      </div>
    </form>
  </section>`;
}

export function staffStationsView({ canManage, canPause, canDescribe, stations }, params, notice) {
  const id = params.get('station');
  const selected = stations.find(station => station.id === id);
  const add = canManage && params.get('new') === '1';
  const showEditor = canManage && (selected || add);
  const origin = selected ?? stations.find(station => station.active);
  const editing = Boolean(selected || add);
  return `<section class="container ops-page staff-stations-page">
    <header class="ops-shift-head staff-stations-head">
      <div class="ops-title ops-shift-title"><div><h1>Станции проката</h1>
        <p>${editing ? 'Выдача, возврат и подсказки для клиентов' : 'Статус работы и парк на каждой станции'}</p></div>
        ${editing ? '' : `<button type="button" class="button button-outline" data-retry aria-label="Обновить">${icon('refresh')} <span>Обновить</span></button>`}</div>
      <div class="fleet-page-actions staff-stations-actions">
        ${editing ? `<a class="button button-outline" href="${stationsPath}">${icon('arrow')} К списку станций</a>` : ''}
        ${canManage && !editing ? `<a class="button button-primary" href="${stationsPath}?new=1">${icon('plus')} Новая станция</a>` : ''}
        <a class="button button-outline" href="/staff/bikes">${icon('bike')} Парк велосипедов</a>
      </div>
    </header>
    ${notice ? `<p class="ops-notice" role="status" tabindex="-1" data-station-admin-notice>${icon('check')} ${escapeHtml(notice)}</p>` : ''}
    ${id && !selected ? '<p class="ops-empty" role="status">Станция не найдена. Проверьте код или выберите станцию из списка.</p>' : ''}
    ${canManage ? '' : '<p class="fleet-note" role="status">Станции можно просмотреть. Редактирование станет доступно после обновления базы.</p>'}
    ${editing ? `<div class="station-management-layout">
      ${showEditor ? stationEditor(add ? undefined : selected, origin ? [origin.lat, origin.lon] : astana, canDescribe) : ''}
      ${selected && !add ? `<aside class="station-management-aside">${staffStationCard(selected, canManage, canPause, true)}${stationFleetStatus()}
        ${canPause && selected.active ? pausePanel(selected, params.get('pause') === '1') : ''}</aside>` : ''}</div>` :
      `${stations.length ? stationFleetStatus() : ''}${staffStationDirectory(stations, params, canManage, canPause)}`}
  </section>`;
}

export function mountStaffStations(root, href) {
  const disposeEditor = mountStaffStationEditor(root);
  const disposeDirectory = mountStaffStationDirectory(root, href);
  return () => {
    disposeEditor?.();
    disposeDirectory?.();
  };
}

function mountStaffStationEditor(root) {
  const widget = root.querySelector('[data-station-editor-map]');
  if (!widget) return;
  const form = widget.closest('form');
  const { lat, lon } = form.elements;
  const preview = form.querySelector('[data-station-preview]');
  const previewName = preview.querySelector('[data-preview-name]');
  const previewAddress = preview.querySelector('[data-preview-address]');
  const previewNote = preview.querySelector('[data-station-meeting]');
  const noNote = preview.querySelector('[data-preview-no-note]');
  function showPreview() {
    previewName.textContent = form.elements.name.value.trim() || 'Название станции';
    previewAddress.textContent = form.elements.area.value.trim() || 'Адрес или ориентир';
    const note = form.elements.meetingNote?.value.trim() || '';
    previewNote.querySelector('p').textContent = note;
    previewNote.hidden = !note;
    noNote.hidden = Boolean(note);
  }
  form.addEventListener('input', showPreview);
  showPreview();
  const center = [Number(form.dataset.centerLat), Number(form.dataset.centerLon)];
  let leaflet;
  let map;
  let marker;

  function point() {
    const latitude = stationCoordinate(lat.value, 90);
    const longitude = stationCoordinate(lon.value, 180);
    return latitude == null || longitude == null ? null : [latitude, longitude];
  }
  function drawMarker(recenter = false) {
    if (!map) return;
    const next = point();
    if (!next) {
      marker?.remove();
      marker = undefined;
      return;
    }
    if (marker) marker.setLatLng(next);
    else {
      marker = leaflet.marker(next, { draggable: true, title: 'Точка станции',
        icon: leaflet.divIcon({ className: 'station-pin is-selected', html: icon('pin'), iconSize: [36, 36] }) }).addTo(map);
      marker.on('dragend', () => {
        if (form.dataset.busy) drawMarker();
        else choose(marker.getLatLng());
      });
    }
    if (recenter) map.panTo(next, { animate: false });
  }
  function choose({ lat: latitude, lng: longitude }) {
    if (form.dataset.busy) return;
    lat.value = latitude.toFixed(6);
    lon.value = leaflet.Util.wrapNum(longitude, [-180, 180], true).toFixed(6);
    drawMarker();
  }
  const updateFromFields = () => drawMarker(true);
  lat.addEventListener('change', updateFromFields);
  lon.addEventListener('change', updateFromFields);
  const viewport = mountMapViewport(widget, (L, instance) => {
    leaflet = L;
    map = instance;
    map.setView(point() ?? center, 15);
    drawMarker();
    map.on('click', event => choose(event.latlng));
  }, () => { map = undefined; marker = undefined; }, {
    onEngineChange() { requestAnimationFrame(() => map?.invalidateSize({ pan: false })); },
  });
  return () => {
    lat.removeEventListener('change', updateFromFields);
    lon.removeEventListener('change', updateFromFields);
    viewport.destroy();
  };
}
