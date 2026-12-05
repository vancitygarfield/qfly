const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const bikePattern = /^[a-z0-9][a-z0-9-]*$/;

export function readBikeSwap({ from, to, startsAt, endsAt, requestId, reason = '' } = {}) {
  if (typeof requestId !== 'string' || !idPattern.test(requestId) ||
      typeof from !== 'string' || typeof to !== 'string' || !bikePattern.test(from) || !bikePattern.test(to) || from === to ||
      !Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) || startsAt >= endsAt) {
    throw Error('Проверьте выбранный велосипед и время брони.');
  }
  if (typeof reason !== 'string' || [...reason.trim()].length > 240) throw Error('Причина должна содержать не больше 240 символов.');
  return { from, to, startsAt, endsAt, requestId, reason: reason.trim() };
}

export function sameBikeSwap(previous, id, input, actor) {
  return previous.bookingId === id && previous.staffId === actor &&
    ['from', 'to', 'startsAt', 'endsAt', 'reason'].every(key => previous[key] === input[key]);
}
