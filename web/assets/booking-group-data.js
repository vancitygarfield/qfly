const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export const maxGroupSize = 4;
export const bookingGroupPath = /^\/booking\/group\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/;
export const groupPath = id => '/booking/group/' + encodeURIComponent(id);

export function quantityOf(value, max = maxGroupSize) {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= max ? quantity : 1;
}

export function readBookingGroup({ stationId, type, hours, startsAt, quantity, requestKey, startsNow, bikeId } = {}) {
  if (typeof requestKey !== 'string' || !idPattern.test(requestKey) || startsNow != null && startsNow !== false || bikeId != null ||
      !Number.isInteger(quantity) || quantityOf(quantity) < 2 || !Number.isSafeInteger(startsAt) || !Number.isInteger(hours) ||
      typeof stationId !== 'string' || typeof type !== 'string') {
    throw Error('Выберите от 2 до 4 велосипедов одной станции на один интервал.');
  }
  return { stationId, type, hours, startsAt, quantity, requestKey };
}

export function sameBookingGroup(record, data) {
  return ['stationId', 'type', 'hours', 'startsAt', 'quantity'].every(key => record[key] === data[key]);
}

export function bookingGroupResult({ id, stationId, type, hours, startsAt, quantity }, bookings) {
  return { id, stationId, type, hours, startsAt, quantity, bookings };
}
