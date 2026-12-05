export const pauseDurations = [
  [30, '30 минут'], [60, '1 час'], [120, '2 часа'], [240, '4 часа'], [720, '12 часов'], [1440, '24 часа'],
];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function readStationPause(data) {
  const { id, action, requestId, expected = null } = data ?? {};
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(id) || !['pause', 'resume'].includes(action) ||
      typeof requestId !== 'string' || !uuid.test(requestId) ||
      expected != null && (typeof expected !== 'string' || !uuid.test(expected))) {
    throw Error('Не удалось распознать запрос. Обновите страницу.');
  }
  const minutes = action === 'pause' ? Number(data.minutes) : 0;
  const reason = action === 'pause' && typeof data.reason === 'string' ? data.reason.trim() : '';
  if (action === 'pause') {
    if (!pauseDurations.some(([duration]) => duration === minutes)) throw Error('Выберите длительность паузы.');
    if (!reason || [...reason].length > 160) throw Error('Введите сообщение для клиентов до 160 символов.');
  }
  return { id, action, requestId, expected, minutes, reason };
}

export function stationPauseChange(input, station, latest, previous, staff, now = Date.now()) {
  if (previous) {
    if (previous.staffId === staff.id && ['id', 'action', 'minutes', 'reason'].every(key => previous[key] === input[key])) return previous;
    throw Error('Запрос уже использован для другого действия.');
  }
  if (!station?.active) throw Error('Станция недоступна.');
  if (input.expected !== (latest?.requestId ?? null)) {
    throw Error('Статус станции уже изменился. Откройте актуальные данные.');
  }
  return { ...input, changedAt: now, until: input.action === 'pause' ? now + input.minutes * 60_000 : null,
    staffId: staff.id, staffName: staff.name || '' };
}

export function pausedCatalog(catalog, latest) {
  if (!latest.size) return catalog;
  return { ...catalog, stations: catalog.stations.map(station => {
    const event = latest.get(station.id);
    return event ? { ...station, pause_until: event.until, pause_reason: event.reason || null } : station;
  }) };
}

export function stationPause(station, latest, at = Date.now()) {
  if (!station || !Number.isFinite(at)) return null;
  const pause = latest != null ? (Object.hasOwn(latest, station.id) ? latest[station.id] : null)
    : { until: station.pause_until, reason: station.pause_reason };
  return Number.isSafeInteger(pause?.until) && pause.until > at ? pause : null;
}

export function stationPauses(stations, at) {
  return Object.fromEntries(stations.flatMap(station => {
    const pause = stationPause(station, null, at);
    return pause ? [[station.id, pause]] : [];
  }));
}
