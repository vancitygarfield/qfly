import { api, remoteOffline } from './api.js';

const pollingDelay = 4000;

function validSession(session) {
  if (session == null) return true;
  const origin = session?.course?.origin;
  return typeof session.revision === 'string' && Number.isSafeInteger(session.start) &&
    (session.paused == null || Number.isSafeInteger(session.paused) && session.paused >= session.start) &&
    Array.isArray(origin) && origin.length === 2 && origin.every(Number.isFinite) &&
    Math.abs(origin[0]) <= 90 && Math.abs(origin[1]) <= 180;
}

export function connectRideSimulation(card, id, { onSnapshot, onError, onSending }) {
  let visible = false;
  let disposed = false;
  let done = false;
  let reading = false;
  let sending = false;
  let revision = 0;
  let timer;

  function schedule() {
    clearTimeout(timer);
    if (!disposed && !done && visible && !document.hidden && !remoteOffline()) timer = setTimeout(request, pollingDelay);
  }

  async function request(command) {
    if (disposed || done || sending || (!command && reading)) return;
    if (remoteOffline()) {
      offline();
      return;
    }
    const token = ++revision;
    clearTimeout(timer);
    if (command) {
      sending = true;
      onSending(true);
    } else reading = true;
    let confirm = false;
    try {
      const snapshot = await api.rideSimulation(id, command);
      if (disposed || token !== revision || remoteOffline()) return;
      if (snapshot?.supported !== false && (!Number.isSafeInteger(snapshot?.serverTime) ||
          typeof snapshot.active !== 'boolean' || !validSession(snapshot.session))) {
        throw Error('Сервер не передал состояние симуляции.');
      }
      done = snapshot.supported === false || !snapshot.active;
      onSnapshot(snapshot);
    } catch (error) {
      if (disposed || token !== revision) return;
      confirm = Boolean(command);
      onError(error, confirm);
    } finally {
      if (command) {
        sending = false;
        if (!disposed) onSending(false);
      } else reading = false;
      if (confirm && !reading) void request();
      else schedule();
    }
  }
  function whenVisible() {
    clearTimeout(timer);
    if (remoteOffline()) offline();
    else if (visible && !document.hidden) void request();
  }
  function offline() {
    if (disposed || done || !remoteOffline()) return;
    clearTimeout(timer);
    onError(Error('Для общей симуляции нужна связь.'), false);
  }
  const observer = typeof IntersectionObserver === 'function' && new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    whenVisible();
  }, { rootMargin: '220px' });
  if (observer) observer.observe(card);
  else { visible = true; whenVisible(); }
  document.addEventListener('visibilitychange', whenVisible);
  window.addEventListener('offline', offline);
  window.addEventListener('online', whenVisible);
  return {
    request,
    destroy() {
      disposed = true;
      clearTimeout(timer);
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', whenVisible);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', whenVisible);
    },
  };
}
