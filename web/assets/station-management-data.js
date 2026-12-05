const codePattern = /^[a-z0-9][a-z0-9-]*$/;
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function stationCoordinate(value, limit) {
  const normalized = typeof value === 'string' ? value.trim().replace(',', '.') : value;
  const number = typeof normalized === 'number' ? normalized
    : typeof normalized === 'string' && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized) ? Number(normalized) : NaN;
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

export function readStationChange(data) {
  const action = data?.action;
  const id = text(data?.id).toLowerCase();
  const name = text(data?.name);
  const area = text(data?.area);
  const meetingNote = data?.meetingNote == null ? undefined : text(data.meetingNote);
  const lat = stationCoordinate(data?.lat, 90);
  const lon = stationCoordinate(data?.lon, 180);
  const expected = data?.expected ?? null;
  const requestId = data?.requestId;
  if (!['add', 'edit'].includes(action) || typeof requestId !== 'string' || !uuidPattern.test(requestId) ||
      expected != null && (typeof expected !== 'string' || !uuidPattern.test(expected))) {
    throw Error('Не удалось распознать запрос. Обновите страницу.');
  }
  if (!codePattern.test(id) || action === 'add' && id.length > 64) {
    throw Error('Введите код станции до 64 символов из латинских букв, цифр и дефисов.');
  }
  if (!name || [...name].length > 100) throw Error('Введите название станции до 100 символов.');
  if (!area || [...area].length > 180) throw Error('Введите адрес или ориентир до 180 символов.');
  if (meetingNote != null && (typeof data.meetingNote !== 'string' || [...meetingNote].length > 240)) {
    throw Error('Инструкция должна содержать не больше 240 символов.');
  }
  if (lat == null || lon == null) throw Error('Проверьте широту и долготу. Можно выбрать точку на карте.');
  return { action, id, name, area, lat, lon, meetingNote, requestId, expected };
}

export function stationChange(input, current, latest, replay, actor) {
  if (replay) {
    const sameNote = input.meetingNote == null || input.meetingNote === (replay.meetingNote ?? '');
    if (replay.staffId === actor.id && sameNote && ['action', 'id', 'name', 'area', 'lat', 'lon'].every(key => replay[key] === input[key])) return replay;
    throw Error('Запрос уже использован для другой записи.');
  }
  if (input.action === 'add' && current) throw Error('Станция с таким кодом уже есть.');
  if (input.action === 'edit' && !current) throw Error('Станция не найдена.');
  if (input.action === 'edit' && input.expected !== (latest?.requestId ?? null)) {
    throw Error('Станцию уже изменили. Откройте актуальные данные, чтобы внести правки.');
  }
  return { ...input, meetingNote: input.meetingNote ?? current?.meeting_note ?? '',
    changedAt: Date.now(), staffId: actor.id, staffName: actor.name || '' };
}

export function updatedStationCatalog(catalog, changes) {
  if (!changes.size) return catalog;
  const stations = new Map(catalog.stations.map(station => [station.id, station]));
  for (const { id, name, area, lat, lon, meetingNote } of changes.values()) {
    const previous = stations.get(id);
    stations.set(id, { active: true, ...previous, id, name, area, lat, lon, meeting_note: meetingNote ?? previous?.meeting_note ?? '' });
  }
  return { ...catalog, stations: [...stations.values()] };
}

export function staffStationRecords(catalog, changes, pauses) {
  return catalog.stations.map(({ id, name, area, meeting_note, lat, lon, active, pause_until, pause_reason }) => {
    const change = changes.get(id);
    const pause = pauses?.get(id);
    return { id, name, area, meeting_note, lat, lon, active, revision: change?.requestId ?? null,
      changedAt: change?.changedAt ?? null, changedBy: change?.staffName ?? null,
      pause_until, pause_reason, pauseRevision: pause?.requestId ?? null,
      pauseChangedAt: pause?.changedAt ?? null, pauseChangedBy: pause?.staffName ?? null };
  });
}
