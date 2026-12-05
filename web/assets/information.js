import { bikeBookingPath, bikeCardRate, bikeCards, bikeCompareButton, escapeHtml, icon, intro } from './views.js';
import { bookingGroupLimit, money, rentalDurations, types } from './rentals.js';
import { hourOptions, options, rentalHours } from './rental-fields.js';
import { quantityOf } from './booking-group-data.js';
import { animateUpdate } from './motion.js';

export function pricing(params) {
  const catalog = Object.values(types);
  if (!catalog.length || !rentalDurations.length) return `<section class="container page recovery-page"><div class="card recovery-card"><div class="recovery-copy">
    ${intro('Тарифы проката', 'Доступных тарифов пока нет.')}<a class="button button-outline" href="/">На главную</a></div></div></section>`;
  const selected = rentalHours(params.get('hours'));
  const quantity = quantityOf(params.get('quantity'), bookingGroupLimit);
  return `<section class="container page pricing-page">
    <header class="price-heading"><div><h1>Тарифы проката</h1><p>Узнайте стоимость поездки для себя или компании.</p></div>${bikeCompareButton()}</header>
    <div class="card price-controls">
      <fieldset class="price-period"><legend>Длительность поездки</legend><div class="period-options">
        ${hourOptions().map(([hours,label]) => `<label><input type="radio" name="priceHours" value="${hours}"${hours === selected ? ' checked' : ''}><span>${label}</span></label>`).join('')}
      </div></fieldset>
      ${bookingGroupLimit > 1 ? `<div class="price-quantity"><label for="price-quantity">Велосипедов</label>
        <select id="price-quantity" data-price-quantity>${options(Array.from({ length: bookingGroupLimit }, (_, index) => [index + 1, String(index + 1)]), quantity)}</select></div>` : ''}
    </div>
    ${bikeCards(selected, quantity)}
    ${bookingGroupLimit > 1 ? `<p class="price-group-note"${quantity > 1 ? '' : ' hidden'} data-price-group-note>${icon('calendar')} Все велосипеды в одной брони будут одного типа, на одной станции и на одно время.</p>` : ''}
    <span class="sr-only" role="status" data-price-feedback></span>
    <details class="card rate-table"><summary>Все тарифы за велосипед <i class="history-chevron" aria-hidden="true"></i></summary>
      <div class="rate-table-scroll" role="region" aria-label="Цены по длительности и типу велосипеда" tabindex="0"><table><thead><tr><th scope="col">Время</th>${catalog.map((type) => `<th scope="col">${escapeHtml(type.name)}</th>`).join('')}</tr></thead>
      <tbody>${rentalDurations.map((hours) => `<tr data-price-row="${hours}"${hours === selected ? ' aria-current="true"' : ''}><th scope="row">${hours} ч</th>${catalog.map((type) => `<td>${money(hours * type.price)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    </details>
  </section>`;
}

export function mountPricing(main, href) {
  const controls = main.querySelector('.price-controls');
  controls?.addEventListener('change', () => {
    const hours = rentalHours(controls.querySelector('[name="priceHours"]:checked')?.value);
    const quantity = quantityOf(controls.querySelector('[data-price-quantity]')?.value, bookingGroupLimit);
    const prices = [];
    for (const card of main.querySelectorAll('[data-bike-type]')) {
      const id = card.dataset.bikeType;
      const { amount, duration, unit } = bikeCardRate(types[id], hours, quantity);
      const rate = card.querySelector('.bike-rate');
      rate.querySelector('strong').textContent = amount;
      rate.querySelector('span').textContent = duration;
      const each = rate.querySelector('[data-bike-unit]');
      each.textContent = unit;
      each.hidden = !unit;
      card.querySelector('[data-bike-card-action]').setAttribute('href', href(bikeBookingPath(id, hours, quantity)));
      animateUpdate(rate);
      prices.push(types[id].name + ' — ' + amount + duration);
    }
    for (const row of main.querySelectorAll('[data-price-row]')) {
      if (Number(row.dataset.priceRow) === hours) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    }
    main.querySelector('[data-price-feedback]').textContent = prices.join(', ');
    const groupNote = main.querySelector('[data-price-group-note]');
    if (groupNote) groupNote.hidden = quantity === 1;
    const search = new URLSearchParams({ hours });
    if (quantity > 1) search.set('quantity', quantity);
    const path = '/pricing?' + search;
    window.history.replaceState(window.history.state, '', href(path));
    main.dataset.route = path;
  });
}
