import { radians } from './geo.js';
import { dateKey, formatTime, startSlots } from './rentals.js';

const minute = 60_000;
const dayLength = 24 * 60 * minute;
const solarHorizon = Math.cos(radians(90.833));

// NOAA Global Monitoring Laboratory, General Solar Position Calculations.
// https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF
function sunlightAtUtcDay(midnight, lat, lon) {
  const year = new Date(midnight).getUTCFullYear();
  const firstDay = Date.UTC(year, 0, 1);
  const nextYear = Date.UTC(year + 1, 0, 1);
  const angle = 2 * Math.PI * (midnight - firstDay) / (nextYear - firstDay);
  const timeCorrection = 229.18 * (0.000075 + 0.001868 * Math.cos(angle) - 0.032077 * Math.sin(angle) -
    0.014615 * Math.cos(2 * angle) - 0.040849 * Math.sin(2 * angle));
  const declination = 0.006918 - 0.399912 * Math.cos(angle) + 0.070257 * Math.sin(angle) -
    0.006758 * Math.cos(2 * angle) + 0.000907 * Math.sin(2 * angle) - 0.002697 * Math.cos(3 * angle) + 0.00148 * Math.sin(3 * angle);
  const latitude = radians(lat);
  const horizon = solarHorizon / (Math.cos(latitude) * Math.cos(declination)) - Math.tan(latitude) * Math.tan(declination);
  if (Math.abs(horizon) >= 1) return null;
  const noon = 720 - 4 * lon - timeCorrection;
  const halfDay = Math.acos(horizon) * (180 / Math.PI) * 4;
  return { sunrise: midnight + (noon - halfDay) * minute, sunset: midnight + (noon + halfDay) * minute };
}

export function daylight(station, time) {
  const { lat, lon } = station ?? {};
  if (![lat, lon, time].every(Number.isFinite) || Math.abs(time) > 8.64e15 || Math.abs(lat) >= 90 || Math.abs(lon) > 180) return null;
  const day = dateKey(time);
  const midnight = Date.parse(day + 'T00:00:00Z');
  const candidates = [midnight, midnight - dayLength, midnight + dayLength].map(date => sunlightAtUtcDay(date, lat, lon)).filter(Boolean);
  const sunrise = candidates.find(item => dateKey(item.sunrise) === day)?.sunrise;
  const sunset = candidates.find(item => dateKey(item.sunset) === day)?.sunset;
  return sunrise < sunset ? { sunrise, sunset } : null;
}

export function bookingDaylight(station, start, end) {
  if (!start) return null;
  const sun = daylight(station, start);
  if (!sun) return null;
  if (end < sun.sunrise) return { title: 'Поездка до рассвета', text: 'Рассвет около ' + formatTime(sun.sunrise) };
  if (start >= sun.sunset) return { title: 'Поездка после заката', text: 'Закат около ' + formatTime(sun.sunset) };
  if (start < sun.sunrise) return { title: 'Выдача до рассвета', text: 'Рассвет около ' + formatTime(sun.sunrise) };
  if (end > sun.sunset) return { title: 'Возврат после заката', text: 'Закат около ' + formatTime(sun.sunset) };
  return { text: 'Закат около ' + formatTime(sun.sunset) };
}

export function routeDaylight(station, plan, now = Date.now()) {
  const sun = daylight(station, now);
  if (!sun) return null;
  const afterSunset = now >= sun.sunset;
  const title = afterSunset ? 'Сегодня солнце уже село' : 'Сегодня закат около ' + formatTime(sun.sunset);
  const lastSlot = plan.hours && startSlots(plan.hours, now).findLast(time => time >= sun.sunrise && time + plan.total * minute <= sun.sunset);
  if (lastSlot) return { title, note: 'Самый поздний старт по плану — ' + formatTime(lastSlot) };
  return { title, note: afterSunset || !plan.hours ? '' : 'Для этого плана сегодня нет времени до заката.' };
}
