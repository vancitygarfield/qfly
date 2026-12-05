import { distanceKm, measurePath, stationLoop } from './geo.js';

export const simulationSamplePeriod = 2000;
export const simulationStaleAfter = 15000;
const lapTime = 120000;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const simulationPhase = session => !session ? 'idle' : session.paused == null ? 'running' : 'paused';
export const simulationCommands = { idle: 'start', running: 'pause', paused: 'resume' };

export function simulationCourse(station, routes, routeId) {
  const route = routes.find(item => item.station_id === station.id && (routeId == null || item.id === routeId));
  return { origin: [station.lat, station.lon], waypoints: route?.points ?? null };
}

export function simulationPoints({ origin: [lat, lon], waypoints }) {
  const station = { lat, lon };
  const points = stationLoop(station, waypoints);
  if (points.some(point => distanceKm([lat, lon], point) > .001)) return points;
  return stationLoop(station, [[lat + .0008, lon + .0022], [lat + .0024, lon + .0015],
    [lat + .002, lon - .0014], [lat + .0006, lon - .002]]);
}

export function pathSampler(points) {
  const path = measurePath(points);
  return elapsed => path.pointAt((elapsed % lapTime) / lapTime);
}

export function simulationPoint(session, now, previous = session.point) {
  const elapsed = Math.max(0, (session.paused ?? now) - session.start);
  const step = Math.floor(elapsed / simulationSamplePeriod) * simulationSamplePeriod;
  return step && (!previous || step > previous.elapsed) ? { at: session.start + step, elapsed: step } : previous;
}

export function readSimulationCommand(input) {
  const { action, requestId, expected = null } = input ?? {};
  if (!Object.values(simulationCommands).includes(action) || typeof requestId !== 'string' || !uuid.test(requestId) ||
      expected != null && (typeof expected !== 'string' || !uuid.test(expected))) {
    throw Error('Действие симуляции не распознано.');
  }
  return { action, requestId, expected };
}

export function changeSimulation(previous, input, getCourse, now) {
  if (previous?.revision === input.requestId) {
    if (previous.action === input.action) return previous;
    throw Error('Запрос уже использован для другого действия.');
  }
  if ((previous?.revision ?? null) !== input.expected || simulationCommands[simulationPhase(previous)] !== input.action) {
    throw Error('Симуляция уже изменилась. Проверьте текущее состояние.');
  }
  let next;
  if (!previous) next = { start: now, paused: null, point: null, course: getCourse() };
  else if (input.action === 'pause') next = { ...previous, paused: Math.max(now, previous.start), point: simulationPoint(previous, now) };
  else next = { ...previous, start: previous.start + Math.max(0, now - previous.paused), paused: null };
  return { ...next, revision: input.requestId, action: input.action };
}
