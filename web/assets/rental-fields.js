import { dateKey, formatDate, formatTime, money, rentalDurations, startSlots, types } from './rentals.js';
import { escapeHtml } from './views.js';

export const bikeOptions = () => Object.entries(types).map(([id, bike]) => [id, bike.name]);
const plural = new Intl.PluralRules('ru');
const hourEndings = { one: 'час', few: 'часа', many: 'часов', other: 'часа' };
export const hourOptions = () => rentalDurations.map((hours) => [hours, hours + ' ' + hourEndings[plural.select(hours)]]);
export const rentalHours = (value) => rentalDurations.includes(Number(value)) ? Number(value) : rentalDurations[0];
export const bikeType = (value) => Object.hasOwn(types, value) ? value : Object.keys(types)[0];

export function options(items, selected) {
  return items.map(([value, label]) =>
    `<option value="${escapeHtml(value)}"${String(value) === String(selected) ? ' selected' : ''}>${escapeHtml(label)}</option>`
  ).join('');
}

export function tariffCards(type, selected) {
  return `<fieldset class="tariff-fieldset">
    <legend>Выберите тариф</legend>
    <div class="tariff-grid">
      ${hourOptions().map(([hours, label]) => `<label class="tariff-option">
        <input type="radio" name="hours" value="${hours}" required${hours === selected ? ' checked' : ''}>
        <span class="tariff-face"><span>${label}</span><strong data-tariff-price="${hours}">${money(types[type].price * hours)}</strong></span>
      </label>`).join('')}
    </div>
  </fieldset>`;
}

export function mountRentalPeriod(form, preferredStart, { chooseTime = false } = {}) {
  const { date, startsAt, hours } = form.elements;
  let slots;

  function fillTimes(selected) {
    const times = slots.filter((time) => dateKey(time) === date.value).map((time) => [time, formatTime(time)]);
    if (chooseTime) times.unshift(['', 'Выберите время']);
    startsAt.innerHTML = options(times, selected);
  }

  function fillDays(selected) {
    slots = startSlots(Number(hours.value));
    const days = new Map(slots.map((time) => [dateKey(time), formatDate(time)]));
    const selectedDate = Number.isSafeInteger(selected) && Math.abs(selected) <= 8.64e15 ? dateKey(selected) : date.value;
    date.innerHTML = options([...days], selectedDate);
    fillTimes(selected);
  }

  form.addEventListener('change', (event) => {
    if (event.target.name === 'hours') fillDays(startsAt.value ? Number(startsAt.value) : undefined);
    if (event.target === date) fillTimes();
  });
  fillDays(preferredStart);
  return {
    read() {
      if (startsAt.value && Number(startsAt.value) <= Date.now()) fillDays();
      return { startsAt: Number(startsAt.value), hours: Number(hours.value) };
    },
    selectStart(time) { fillDays(time); },
  };
}
