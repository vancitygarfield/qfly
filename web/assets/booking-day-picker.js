import { dateKey } from './rentals.js';
import { escapeHtml } from './views.js';

const weekday = new Intl.DateTimeFormat('ru', { timeZone: 'UTC', weekday: 'short' });

export function bookingDayPickerView() {
  return `<fieldset class="booking-days" data-booking-days hidden>
    <legend>Дата выдачи</legend><div class="booking-day-strip" data-day-choices></div>
  </fieldset>`;
}

export function mountBookingDayPicker(form) {
  const picker = form.querySelector('[data-booking-days]');
  const strip = picker.querySelector('[data-day-choices]');
  const date = form.elements.date;
  let rendered = '';
  let selectedDate;

  function sync() {
    const days = [...date.options];
    picker.hidden = !days.length;
    const today = dateKey(Date.now());
    const tomorrow = dateKey(Date.now() + 86_400_000);
    const key = [today, ...days.map(option => option.value)].join(' ');
    if (rendered !== key) {
      rendered = key;
      strip.innerHTML = days.map(({ value, textContent }) => {
        const label = value === today ? 'Сегодня' : value === tomorrow ? 'Завтра' : weekday.format(new Date(value + 'T12:00:00Z'));
        return `<label class="booking-day"><input type="radio" name="calendarDay" value="${escapeHtml(value)}" aria-label="${escapeHtml(label + ', ' + textContent)}">
          <span><small>${escapeHtml(label)}</small><strong>${escapeHtml(textContent)}</strong></span></label>`;
      }).join('');
    }
    for (const radio of strip.querySelectorAll('input')) radio.checked = radio.value === date.value;
    if (selectedDate !== date.value) {
      selectedDate = date.value;
      const selected = strip.querySelector('input:checked')?.parentElement;
      if (selected) {
        const view = strip.getBoundingClientRect();
        const item = selected.getBoundingClientRect();
        if (item.right > view.right) strip.scrollLeft += item.right - view.right + 4;
        if (item.left < view.left) strip.scrollLeft += item.left - view.left - 4;
      }
    }
  }

  strip.addEventListener('change', event => {
    event.stopPropagation();
    if (form.dataset.busy) { sync(); return; }
    date.value = event.target.value;
    date.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return sync;
}
