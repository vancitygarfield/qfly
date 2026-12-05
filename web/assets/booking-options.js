import { api } from './api.js';
import { distanceKm } from './geo.js';
import { formatTime, stationById } from './rentals.js';
import { distanceLabel } from './station-alternatives.js';
import { escapeHtml, icon } from './views.js';

export function bookingOptionsView() {
  return `<section class="schedule-options" data-booking-options aria-labelledby="schedule-options-title" hidden>
    <h2 id="schedule-options-title">Подбор времени</h2>
    <div class="schedule-options-controls">
      <label>Где искать<select data-option-scope>
        <option value="station">На выбранной станции</option><option value="nearby">На этой и ближайших станциях</option></select></label>
      <button type="button" class="button button-outline" data-search-slots>${icon('calendar')} Найти другое время</button>
    </div>
    <p data-slot-feedback role="status"></p>
    <ul class="suggested-slots" aria-label="Доступные варианты"></ul>
    <button type="button" class="button button-outline" data-option-next-day hidden>Проверить следующий день</button>
  </section>`;
}

function choiceView(choice, query, href, stationName) {
  const other = choice.stationId !== query.stationId;
  const time = formatTime(choice.startsAt) + '–' + formatTime(choice.endsAt);
  const stock = query.bikeId && !other ? 'Выбранный велосипед' : 'Свободно ' + choice.count;
  const label = escapeHtml(stationName + ' · ' + time + ' · ' + stock);
  const content = `<strong>${time}</strong><small>${stock}</small>`;
  if (query.bikeId && other) {
    const hrefQuery = new URLSearchParams({ mode: 'schedule', station: choice.stationId, type: query.type,
      hours: query.hours, start: choice.startsAt });
    return `<a class="slot-choice" href="${escapeHtml(href('/booking/new?' + hrefQuery))}" aria-label="${label}">${content}</a>`;
  }
  return `<button type="button" class="slot-choice" aria-label="${label}" data-pick-slot="${choice.startsAt}"
    data-pick-station="${escapeHtml(choice.stationId)}">${content}</button>`;
}

function choicesView(rows, query, href) {
  const selected = stationById(query.stationId);
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.stationId)) groups.set(row.stationId, []);
    groups.get(row.stationId).push(row);
  }
  return [...groups].map(([id, choices]) => {
    const station = stationById(id);
    const distance = selected && id !== query.stationId ? ' · ' + distanceLabel(distanceKm([selected.lat, selected.lon], [station.lat, station.lon])) : '';
    return `<li class="slot-group"><strong>${escapeHtml(station.name)}${distance ? `<small>${distance}</small>` : ''}</strong>
      <div>${choices.map(choice => choiceView(choice, query, href, station.name)).join('')}</div></li>`;
  }).join('');
}

export function mountBookingOptions(form, href, onChoose) {
  const panel = form.querySelector('[data-booking-options]');
  const scope = panel.querySelector('[data-option-scope]');
  const search = panel.querySelector('[data-search-slots]');
  const list = panel.querySelector('ul');
  const feedback = panel.querySelector('[data-slot-feedback]');
  const nextDay = panel.querySelector('[data-option-next-day]');
  const date = form.elements.date;
  let query;
  let key;
  let revision = 0;
  let searched = false;
  let suggestionTimer;
  let selection;

  function markSelection() {
    for (const button of list.querySelectorAll('[data-pick-slot]')) {
      const current = button.dataset.pickStation === selection.stationId && Number(button.dataset.pickSlot) === selection.startsAt;
      if (current) button.setAttribute('aria-current', 'time');
      else button.removeAttribute('aria-current');
    }
  }

  function reset() {
    ++revision;
    clearTimeout(suggestionTimer);
    suggestionTimer = undefined;
    list.replaceChildren();
    feedback.textContent = '';
    nextDay.hidden = true;
    search.disabled = false;
  }

  async function find(focus) {
    clearTimeout(suggestionTimer);
    suggestionTimer = undefined;
    if (!query?.day || form.dataset.busy || !form.isConnected) return;
    const current = ++revision;
    const input = { ...query, scope: scope.value };
    searched = true;
    list.replaceChildren();
    nextDay.hidden = true;
    search.disabled = true;
    feedback.textContent = 'Ищем свободное время…';
    try {
      const result = await api.rentalTimeOptions(input);
      if (current !== revision || !form.isConnected) return;
      if (!Array.isArray(result?.options)) throw Error('Не удалось подобрать время.');
      const rows = result.options.filter(option => stationById(option.stationId)?.active &&
        Number.isSafeInteger(option.startsAt) && option.startsAt > Date.now() &&
        option.endsAt === option.startsAt + input.hours * 3_600_000 &&
        Number.isSafeInteger(option.count) && option.count >= input.quantity);
      list.innerHTML = choicesView(rows, input, href);
      markSelection();
      const day = date.selectedOptions[0]?.textContent;
      feedback.textContent = result.partial ? 'Часть интервалов не удалось проверить.' : rows.length
        ? 'Варианты на ' + day : 'На ' + day + ' свободных интервалов нет.';
      nextDay.hidden = Boolean(rows.length || result.partial) || date.selectedIndex >= date.options.length - 1;
      if (focus && (document.activeElement === search || document.activeElement === document.body)) {
        (list.querySelector('button,a') ?? (!nextDay.hidden ? nextDay : search)).focus({ preventScroll: true });
      }
    } catch {
      if (current === revision && form.isConnected) feedback.textContent = 'Не удалось подобрать время. Попробуйте ещё раз.';
    } finally {
      if (current === revision) search.disabled = false;
    }
  }

  search.addEventListener('click', () => void find(true));
  scope.addEventListener('change', () => {
    if (searched) void find(false);
  });
  nextDay.addEventListener('click', () => {
    if (date.selectedIndex >= date.options.length - 1) return;
    date.selectedIndex++;
    date.dispatchEvent(new Event('change', { bubbles: true }));
    search.focus({ preventScroll: true });
    void find(false);
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('[data-pick-slot]');
    if (!button || form.dataset.busy) return;
    const time = Number(button.dataset.pickSlot);
    if (time <= Date.now()) {
      button.disabled = true;
      feedback.textContent = 'Этот интервал уже начался. Обновите варианты.';
      return;
    }
    onChoose(button.dataset.pickStation, time);
  });

  return {
    sync({ stationId, type, hours, bikeId, startsAt, quantity = 1 }) {
      selection = { stationId, startsAt };
      const input = { stationId, type, hours, bikeId, quantity, day: date.value };
      const next = JSON.stringify(input);
      if (next === key) { markSelection(); return; }
      key = next;
      query = input;
      panel.hidden = !input.day;
      searched = false;
      reset();
    },
    suggest() {
      if (!searched && suggestionTimer == null && query?.day) suggestionTimer = setTimeout(() => void find(false), 220);
    },
    dispose() { ++revision; clearTimeout(suggestionTimer); },
  };
}
