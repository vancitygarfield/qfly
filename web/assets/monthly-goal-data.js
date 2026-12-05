export const maxMonthlyGoalKm = 10_000;

export function readMonthlyGoalMeters(value) {
  if (value === null) return null;
  if (!Number.isInteger(value) || value % 1000 !== 0 || value < 1000 || value > maxMonthlyGoalKm * 1000) {
    throw Error('Укажите цель от 1 до 10 000 км целым числом.');
  }
  return value;
}
