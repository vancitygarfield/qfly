import { formatTripDistance, hasTripDistance } from './rentals.js';

const definitions = [
  { id: 'first-ride', title: 'Первая поездка', symbol: 'bike', metric: 'completed', goal: 1 },
  { id: 'ten-rides', title: '10 поездок', symbol: 'calendar', metric: 'completed', goal: 10 },
  { id: 'hundred-km', title: '100 км пробега', symbol: 'route', metric: 'meters', goal: 100_000, format: formatTripDistance },
];

export function tripSummary(bookings) {
  const summary = { completed: 0, timed: 0, elapsed: 0, measured: 0, meters: 0, priced: 0, tariffTotal: 0 };
  for (const { status, pickedUpAt, returnedAt, distanceMeters, total } of bookings) {
    if (status !== 'returned') continue;
    summary.completed++;
    if (Number.isFinite(pickedUpAt) && Number.isFinite(returnedAt) && returnedAt >= pickedUpAt) {
      summary.timed++;
      summary.elapsed += returnedAt - pickedUpAt;
    }
    if (hasTripDistance(distanceMeters)) {
      summary.measured++;
      summary.meters += distanceMeters;
    }
    if (Number.isSafeInteger(total) && total >= 0) {
      summary.priced++;
      summary.tariffTotal += total;
    }
  }
  return summary;
}

export function tripMilestones(summary) {
  return definitions.map(({ metric, ...milestone }) => {
    const total = summary[metric];
    return { ...milestone, total, earned: total >= milestone.goal };
  });
}

export function tripAchievementHistory(bookings) {
  const completedTrips = bookings.filter(({ status }) => status === 'returned').map(({ returnedAt, distanceMeters }) => ({
    returnedAt: Number.isFinite(returnedAt) && Math.abs(returnedAt) <= 8.64e15 ? returnedAt : null,
    meters: hasTripDistance(distanceMeters) ? distanceMeters : 0,
  }));
  // Returns recorded before timestamp tracking still count toward milestones.
  completedTrips.sort((a, b) => (a.returnedAt ?? -Infinity) - (b.returnedAt ?? -Infinity));
  const totals = { completed: 0, meters: 0 };
  const history = [];
  for (const { returnedAt, meters } of completedTrips) {
    const previous = { ...totals };
    totals.completed++;
    totals.meters += meters;
    for (const { id, title, symbol, metric, goal } of definitions) {
      if (previous[metric] < goal && totals[metric] >= goal) history.push({ id, title, symbol, earnedAt: returnedAt });
    }
    if (history.length === definitions.length) break;
  }
  return history.sort((a, b) => (b.earnedAt ?? -Infinity) - (a.earnedAt ?? -Infinity));
}
