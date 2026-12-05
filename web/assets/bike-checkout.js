import { api } from './api.js';
import { bikeById, bikePath, brand, dateKey, formatDate, formatTime, money, otherStationBikes, pickupOpensAt, rentalDurations, types } from './rentals.js';
import { hourOptions } from './rental-fields.js';
import { bikeInspectButton, bikeStudioPoster, escapeHtml, icon, intro } from './views.js';
import { reportBikePath } from './bike-report-data.js';
import { stationPause } from './station-pause-data.js';
import { pauseMessage } from './station-pause-view.js';
import { stationMeeting } from './station-meeting.js';

export function bikeCheckoutView(bike, user, notice, preferredHours) {
  const type = types[bike.type];
  const scanAgain = new URLSearchParams({ mode: 'scan', station: bike.station.id, type: bike.type });
  if (rentalDurations.includes(preferredHours)) scanAgain.set('hours', preferredHours);
  return `<section class="container page narrow checkout-page" data-checkout-page>
    <a class="back-link ride-back" href="/booking/new?${scanAgain}">${icon('arrow')} Сканировать другой QR</a>
    ${intro('Выберите тариф', user ? 'Нажмите на тариф, чтобы сразу начать поездку.' : 'После выбора тарифа войдите в аккаунт, чтобы начать поездку.')}
    <form id="bike-checkout" class="card form-card form-grid" data-action="startRide">
      <input type="hidden" name="bikeId" value="${escapeHtml(bike.id)}">
      <input type="hidden" name="stationId" value="${escapeHtml(bike.station.id)}">
      <div class="rental-bike"><div class="checkout-bike-photo">${bikeStudioPoster(bike.type) || icon(type.icon)}</div>
        <div class="checkout-bike-identity"><span class="checkout-frame">${escapeHtml(bike.id.toUpperCase())}</span>
          <h2>${escapeHtml(type.name)}</h2><a class="checkout-station-name" href="/stations?${new URLSearchParams({ station:bike.station.id, mode:'now', type:bike.type })}">${icon('pin')} ${escapeHtml(bike.station.name)}</a></div>
        ${bikeInspectButton(bike.type)}</div>
      ${stationMeeting(bike.station)}
      <p class="form-message" tabindex="-1" role="status">${escapeHtml(notice)}</p>
      <p class="scan-status" role="status" data-bike-availability>Проверяем доступные тарифы…</p>
      <a class="button button-dark schedule-bike" data-own-booking hidden></a>
      <div class="checkout-tariff-hint" data-checkout-tariff-hint hidden>${icon('clock')} <span>Ориентир возврата, если начать сейчас</span></div>
      <div class="tariff-grid" hidden>
        ${hourOptions().map(([hours, label]) => `<button class="tariff-face quick-tariff" type="submit" name="hours" value="${hours}"${hours === preferredHours ? ' data-preferred-tariff' : ''} disabled>
          <span class="tariff-duration">${icon('clock')} ${label}</span><strong>${money(type.price * hours)}</strong>
          <span class="checkout-return-estimate" data-checkout-estimate hidden>Возврат <time></time></span>
          ${hours === preferredHours ? '<small class="preferred-tariff-label">Выбранная длительность</small>' : ''}
          <span class="quick-tariff-action">${user ? 'Начать поездку' : 'Войти и начать'} ${icon('arrow')}</span>
        </button>`).join('')}
      </div>
      <details class="checkout-alternatives" hidden>
        <summary>${icon('bike')} Другие велосипеды на станции<i class="history-chevron" aria-hidden="true"></i></summary>
        <div class="checkout-alternatives-body">
          <button type="button" class="button button-dark" data-find-bike>${icon('search')} <span>Найти свободные</span></button>
          <p data-other-status role="status"></p><ul class="checkout-alternative-list" aria-label="Свободные велосипеды"></ul>
          <a href="/stations?${new URLSearchParams({ mode:'now', station: bike.station.id, type: bike.type })}">${icon('map')} Посмотреть станции на карте</a>
        </div>
      </details>
      <button type="button" class="button button-outline schedule-bike" data-retry-tariffs hidden>Проверить ещё раз</button>
      <a class="button button-outline schedule-bike" data-schedule href="/booking/new?${new URLSearchParams({mode:'schedule', bike:bike.id})}">Забронировать на другое время</a>
      <a class="bike-report-link" href="${escapeHtml(reportBikePath(bike.id))}">${icon('tool')} Сообщить о неисправности</a>
    </form>
  </section>`;
}

function availableHours(result) {
  const slots = result?.slots;
  if (!Array.isArray(slots) || !slots.length || !slots.every(slot =>
    rentalDurations.includes(slot?.hours) && typeof slot.available === 'boolean')) {
    throw Error('Не удалось проверить тарифы. Повторите попытку.');
  }
  return new Set(slots.filter(slot => slot.available).map(slot => slot.hours));
}

export function mountBikeCheckout(root, href, user) {
  const form = root.querySelector('#bike-checkout');
  if (!form) return;
  const id = form.elements.bikeId.value;
  const retry = form.querySelector('[data-retry-tariffs]');
  const status = form.querySelector('[data-bike-availability]');
  const tariffs = form.querySelectorAll('button[name=hours]');
  const page = form.closest('[data-checkout-page]');
  const title = page.querySelector('h1');
  const lead = page.querySelector('.lead');
  const instructions = lead.textContent;
  const grid = form.querySelector('.tariff-grid');
  const alternatives = form.querySelector('.checkout-alternatives');
  const find = alternatives.querySelector('[data-find-bike]');
  const findLabel = find.querySelector('span');
  const otherStatus = alternatives.querySelector('[data-other-status]');
  const otherBikes = alternatives.querySelector('.checkout-alternative-list');
  const nearbyMap = alternatives.querySelector('a');
  const schedule = form.querySelector('[data-schedule]');
  const ownLink = form.querySelector('[data-own-booking]');
  const estimateHint = form.querySelector('[data-checkout-tariff-hint]');
  const bike = bikeById(id);
  const preferredHours = Number(form.querySelector('[data-preferred-tariff]')?.value);
  const hoursLabels = new Map(hourOptions());
  let revision = 0;
  let checkedAt = 0;
  let pauseTimer;
  let returnClock;
  let returnTimer;

  function estimateReturns() {
    if (!returnClock) {
      estimateHint.hidden = true;
      for (const estimate of form.querySelectorAll('[data-checkout-estimate]')) estimate.hidden = true;
      return;
    }
    const now = returnClock.at + Math.max(0, performance.now() - returnClock.loaded);
    const today = dateKey(now);
    const nextDay = dateKey(now + 86_400_000);
    estimateHint.hidden = false;
    for (const tariff of tariffs) {
      const ends = now + Number(tariff.value) * 3_600_000;
      const estimate = tariff.querySelector('[data-checkout-estimate]');
      const clock = estimate.querySelector('time');
      clock.dateTime = new Date(ends).toISOString();
      const day = dateKey(ends);
      const label = (day === today ? '' : day === nextDay ? 'завтра ' : formatDate(ends) + ' ') + formatTime(ends);
      if (clock.textContent !== label) clock.textContent = label;
      estimate.hidden = tariff.hidden;
    }
  }

  async function refresh() {
    const token = ++revision;
    clearTimeout(pauseTimer);
    clearInterval(returnTimer);
    returnClock = undefined;
    estimateReturns();
    const restoreFocus = retry === document.activeElement;
    retry.hidden = true;
    ownLink.hidden = true;
    alternatives.hidden = true;
    otherStatus.textContent = '';
    otherBikes.replaceChildren();
    find.hidden = find.disabled = false;
    findLabel.textContent = 'Найти свободные';
    form.dataset.availability = 'pending';
    status.textContent = 'Проверяем доступные тарифы…';
    for (const tariff of tariffs) tariff.disabled = true;
    try {
      const result = await api.bikeTariffs(id);
      const hours = availableHours(result);
      const pause = stationPause(bike.station, result.pauses);
      if (token !== revision || !form.isConnected) return;
      let own;
      if (!hours.size && user?.role === 'customer') {
        try {
          const mine = (await api.bookings()).filter(row => row.bikeId === id);
          const now = Date.now();
          own = mine.find(row => row.status === 'picked_up') ??
            mine.find(row => row.status === 'booked' && pickupOpensAt(row) <= now && now < row.endsAt);
        } catch { /* Availability and other bikes can still be shown. */ }
        if (token !== revision || !form.isConnected) return;
      }
      for (const tariff of tariffs) {
        tariff.hidden = tariff.disabled = !hours.has(Number(tariff.value));
      }
      const ready = hours.size > 0;
      form.dataset.availability = ready ? 'available' : 'unavailable';
      title.textContent = ready ? 'Выберите тариф' : pause ? 'Прокат на паузе' : 'Поездка сейчас недоступна';
      lead.textContent = ready ? instructions : 'Подберите другой велосипед или запланируйте поездку на этой станции.';
      status.textContent = ready ? (hours.size < tariffs.length ? 'Показаны тарифы, доступные сейчас.' : '')
        : pause ? pauseMessage(pause) : 'Этот велосипед сейчас недоступен.';
      if (pause && !ready) {
        lead.textContent = 'Выберите другую станцию или запланируйте поездку после возобновления проката.';
        find.hidden = true;
        if (!own) pauseTimer = setTimeout(refresh, Math.max(150, pause.until - Date.now() + 150));
      }
      grid.hidden = !ready;
      if (ready && Number.isSafeInteger(result.startsAt)) {
        returnClock = { at:result.startsAt, loaded:performance.now() };
        estimateReturns();
        returnTimer = setInterval(estimateReturns, 15_000);
      }
      retry.hidden = ready;
      alternatives.hidden = false;
      if (!ready) alternatives.open = true;
      schedule.hidden = Boolean(own);
      if (own) {
        const riding = own.status === 'picked_up';
        title.textContent = riding ? 'У вас уже идёт поездка' : 'Ваша бронь готова к выдаче';
        lead.textContent = riding ? 'Этот велосипед уже в вашей аренде.' : 'Покажите сотруднику билет, чтобы получить велосипед.';
        status.textContent = '';
        ownLink.textContent = riding ? 'Вернуться к поездке' : 'Открыть билет с QR';
        ownLink.href = href('/booking/' + encodeURIComponent(own.id));
        ownLink.hidden = false;
        alternatives.hidden = true;
      }
      schedule.href = href('/booking/new?' + new URLSearchParams(ready ? { mode:'schedule', bike:id } :
        { mode:'schedule', station:bike.station.id, type:bike.type }));
      document.title = title.textContent + ' · ' + brand;
      if (restoreFocus) (own ? ownLink : ready ? grid.querySelector(':enabled') : find.hidden ? nearbyMap : find)?.focus();
    } catch (error) {
      if (token !== revision || !form.isConnected) return;
      status.textContent = error.message;
      form.dataset.availability = 'error';
      title.textContent = 'Проверка тарифа';
      document.title = title.textContent + ' · ' + brand;
      lead.textContent = 'Повторите проверку, чтобы узнать, можно ли начать поездку.';
      grid.hidden = true;
      retry.hidden = false;
      if (restoreFocus) retry.focus();
    } finally {
      if (token === revision) checkedAt = Date.now();
    }
  }
  find.addEventListener('click', async () => {
    const token = revision;
    find.disabled = true;
    otherStatus.textContent = 'Проверяем велосипеды на станции…';
    otherBikes.replaceChildren();
    const candidates = otherStationBikes(bike);
    const matches = [];
    const limit = 3;
    let failed = false;
    for (let i = 0; i < candidates.length && matches.length < limit; i += 3) {
      const batch = candidates.slice(i, i + 3);
      const results = await Promise.allSettled(batch.map(async row => availableHours(await api.bikeTariffs(row.id))));
      if (token !== revision || !form.isConnected) return;
      results.forEach((result, index) => {
        if (result.status === 'rejected') { failed = true; return; }
        if (!result.value.size) return;
        const preferred = result.value.has(preferredHours);
        const hours = preferred ? preferredHours : rentalDurations.find(value => result.value.has(value));
        matches.push({ ...batch[index], hours, preferred });
      });
    }
    if (matches.length) {
      otherBikes.innerHTML = matches.slice(0, limit).map(match => {
        const type = types[match.type_id];
        const number = escapeHtml(match.id.toUpperCase());
        const target = bikePath(match.id) + (match.preferred ? '&hours=' + match.hours : '');
        return `<li><div><strong>${number}</strong><span>${escapeHtml(type.name)}</span>
            <span>${hoursLabels.get(match.hours)} · ${money(type.price * match.hours)}</span></div>
          <a class="button button-outline" href="${escapeHtml(href(target))}" aria-label="Тарифы велосипеда ${number}">Тарифы ${icon('arrow')}</a></li>`;
      }).join('');
      otherStatus.textContent = failed ? 'Сверьте номер на раме. Часть велосипедов пока не удалось проверить.'
        : 'Сверьте номер свободного велосипеда на раме.';
      findLabel.textContent = 'Обновить список';
    } else {
      otherStatus.textContent = failed ? 'Часть велосипедов не удалось проверить. Попробуйте поиск ещё раз.'
        : 'На этой станции сейчас нет других свободных велосипедов.';
    }
    const focusResult = document.activeElement === find || document.activeElement === document.body;
    find.disabled = false;
    if (focusResult) (otherBikes.querySelector('a') ?? find).focus({ preventScroll: true });
  });
  form.addEventListener('velostation:refresh', refresh);
  retry.addEventListener('click', refresh);
  const checkOnReturn = () => {
    if (!document.hidden && !root.inert && !form.dataset.busy && (!find.disabled || find.hidden) &&
        form.dataset.availability !== 'pending' && Date.now() - checkedAt >= 15000) void refresh();
  };
  const restore = event => { if (event.persisted) checkOnReturn(); };
  document.addEventListener('visibilitychange', checkOnReturn);
  window.addEventListener('pageshow', restore);
  void refresh();
  return () => {
    revision++;
    clearTimeout(pauseTimer);
    clearInterval(returnTimer);
    document.removeEventListener('visibilitychange', checkOnReturn);
    window.removeEventListener('pageshow', restore);
  };
}
