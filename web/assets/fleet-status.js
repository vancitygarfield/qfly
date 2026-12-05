import { pickupOpensAt } from './rentals.js';

export const staffBikePath = (bike, params) => '/staff/bikes?' + new URLSearchParams({ bike, ...params });

export function fleetBikeState(bike, now) {
  if (bike.repairSince != null) return 'repair';
  if (bike.bookingStatus === 'picked_up') return 'riding';
  if (bike.bookingStatus === 'booked') return pickupOpensAt(bike) <= now ? 'reserved' : 'planned';
  return 'free';
}
