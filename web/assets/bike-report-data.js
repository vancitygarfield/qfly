import { bikeById } from './rentals.js';

export const bikeReportReasons = {
  brakes: 'Тормоза',
  tires: 'Колёса или шины',
  drivetrain: 'Цепь или педали',
  electric: 'Электропомощь',
  other: 'Другая проблема',
};
export const reportNoteLimit = 240;
export const reportPageSize = 20;
export const reportStates = { all: 'Все', open: 'К проверке', reviewed: 'Проверено' };
export const staffReportStates = { open: 'К проверке', unassigned: 'Без исполнителя', mine: 'Мои в работе', reviewed: 'Проверено', all: 'Все' };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const reportBikePath = (bikeId, bookingId) =>
  '/bikes/report?' + new URLSearchParams({ bike: bikeId, ...(bookingId ? { booking: bookingId } : {}) });

export function readReportHistory(params, staff) {
  const bikeId = params.get('bike') || null;
  const requested = params.get('state');
  const state = Object.hasOwn(staff ? staffReportStates : reportStates, requested) ? requested : staff && !bikeId ? 'open' : 'all';
  const match = /^(\d+)\.([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(params.get('before') ?? '');
  const time = Number(match?.[1]);
  const cursor = Number.isSafeInteger(time) ? { time, id: match[2] } : null;
  return { bikeId, state, cursor };
}

export function reportHistoryQuery({ bikeId, state, cursor }) {
  const query = new URLSearchParams({ state });
  if (bikeId) query.set('bike', bikeId);
  if (cursor) query.set('before', cursor.time + '.' + cursor.id);
  return query;
}

export function readBikeReport(data) {
  if (!bikeById(data.bikeId)) throw Error('Велосипед не найден.');
  if (!Object.hasOwn(bikeReportReasons, data.reason)) throw Error('Выберите, что нужно проверить.');
  const note = typeof data.note === 'string' ? data.note.trim() : '';
  if (note.length > reportNoteLimit) throw Error('Описание слишком длинное.');
  const bookingId = data.bookingId || null;
  if (bookingId && (typeof bookingId !== 'string' || !/^[a-f0-9-]{36}$/.test(bookingId))) {
    throw Error('Бронь не найдена.');
  }
  return { bikeId: data.bikeId, bookingId, reason: data.reason, note };
}

export function readReportedRepair(data) {
  if (typeof data.id !== 'string' || !uuid.test(data.id)) {
    throw Error('Сообщение не найдено.');
  }
  const note = data.note == null ? '' : data.note;
  if (typeof note !== 'string' || note.trim().length > reportNoteLimit) {
    throw Error('Описание неисправности должно быть не длиннее ' + reportNoteLimit + ' символов.');
  }
  return { id: data.id, note: note.trim() };
}

export function readReportAssignment(data) {
  const { id, action, requestId, expected = null } = data ?? {};
  if (typeof id !== 'string' || !uuid.test(id)) throw Error('Сообщение не найдено.');
  if (!['claim', 'transfer', 'release'].includes(action) || typeof requestId !== 'string' || !uuid.test(requestId) ||
      expected != null && (typeof expected !== 'string' || !uuid.test(expected))) {
    throw Error('Не удалось распознать действие. Обновите очередь.');
  }
  return { id, action, requestId, expected };
}

export function reportAssignment(report, input, actor, now = Date.now()) {
  if (report.assignmentRevision === input.requestId) {
    if (report.assignmentActor === actor.id && report.assignmentAction === input.action) return report;
    throw Error('Запрос уже использован для другого действия.');
  }
  if (report.closedAt != null) throw Error('Обращение уже проверено.');
  if (input.expected !== (report.assignmentRevision ?? null)) {
    throw Error('Исполнитель уже изменился. Обновите очередь.');
  }
  const own = report.assignedTo === actor.id;
  if (input.action === 'claim' && report.assignedTo || input.action === 'transfer' && (!report.assignedTo || own) ||
      input.action === 'release' && !own) throw Error('Действие недоступно. Обновите очередь.');
  const release = input.action === 'release';
  return { ...report, assignedAt: release ? null : Math.max(now, report.createdAt),
    assignedTo: release ? null : actor.id, assignedName: release ? null : actor.name || '',
    assignmentRevision: input.requestId, assignmentActor: actor.id, assignmentAction: input.action };
}

export function requireReportWork(report, actor) {
  if (report.assignedTo && report.assignedTo !== actor.id) {
    throw Error('Обращение у другого сотрудника. Сначала передайте его себе.');
  }
}

export function staffReportRecord({ assignmentActor, assignmentAction, userId, repairStartedAt = null,
  assignedAt = null, assignedTo = null, assignedName = null, assignmentRevision = null, ...report }) {
  return { ...report, repairStartedAt, assignedAt, assignedTo, assignedName, assignmentRevision };
}
