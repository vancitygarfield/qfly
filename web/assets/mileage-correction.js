import { readTripDistance } from './rentals.js';

export const mileageNoteLimit = 240;
const requestIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function readMileageCorrection({ requestId, expected, distanceKm, reason }) {
  if (typeof requestId !== 'string' || !requestIdPattern.test(requestId) ||
      expected != null && expected !== '' && (typeof expected !== 'string' || !requestIdPattern.test(expected))) {
    throw Error('Не удалось распознать исправление. Обновите карточку.');
  }
  if (distanceKm === undefined) throw Error('Введите пробег или оставьте поле пустым.');
  const comment = typeof reason === 'string' ? reason.trim() : '';
  if (!comment || comment.length > mileageNoteLimit) throw Error('Укажите причину исправления до 240 символов.');
  return { requestId, expected: expected || null, meters: readTripDistance(distanceKm), reason: comment };
}

export function mileageCorrection(booking, latest, input, staff, now = Date.now()) {
  if (booking?.status !== 'returned') throw Error('Пробег можно исправить после возврата велосипеда.');
  const { requestId, expected, meters, reason } = input;
  if (latest?.id === requestId && latest.staffId === staff.id && latest.meters === meters && latest.reason === reason) return;
  if ((latest?.id ?? null) !== expected) throw Error('Пробег уже изменили. Обновите карточку.');
  if (requestId === latest?.id) throw Error('Повторите исправление с новым запросом.');
  const previousMeters = booking.distanceMeters ?? null;
  if (meters === previousMeters) throw Error('Указанный пробег совпадает с текущим.');
  return { id: requestId, previousMeters, meters, reason, changedAt: now, staffId: staff.id, staffName: staff.name || '' };
}
