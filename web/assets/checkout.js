import { findPlace, formatDistance, limits, money, places, routeQuote } from './delivery.js';
import { escapeHtml, icon } from './views.js';
import { cityMap, mapPosition as position } from './city-map.js';

const draftKey = 'qfly-checkout-draft';

export function routeMap({ pickup, dropoff, drones = [], interactive = false, showPlaces = false }) {
  let line = '';
  if (pickup && dropoff) {
    const start = position(pickup);
    const end = position(dropoff);
    const dx = end.x - start.x;
    const dy = (end.y - start.y) / 1.62;
    line = `<span class="map-route" style="left:${start.x}%;top:${start.y}%;width:${Math.hypot(dx, dy)}%;transform:rotate(${Math.atan2(dy, dx)}rad)"></span>`;
  }
  const nodes = (interactive || showPlaces ? places : [pickup, dropoff].filter(Boolean)).map((place) => {
    const { x, y } = position(place);
    const kind = place.id === pickup?.id ? ' pickup' : place.id === dropoff?.id ? ' dropoff' : '';
    const label = escapeHtml(place.name);
    const attributes = `class="map-point${kind}" style="left:${x}%;top:${y}%" title="${label}"`;
    const letter = kind === ' pickup' ? 'А' : kind === ' dropoff' ? 'Б' : '';
    return interactive
      ? `<button type="button" ${attributes} aria-label="${label}" data-point="${place.id}">${letter}</button>`
      : `<span ${attributes}>${letter}</span>`;
  }).join('');
  const aircraft = drones.map((drone) => {
    const current = position(drone);
    return `<span class="map-point aircraft" data-flight-marker="${escapeHtml(drone.id)}" style="left:${current.x}%;top:${current.y}%" title="${escapeHtml(drone.callsign)}">${icon('navigation')}</span>`;
  }).join('');
  return `<div class="route-map" ${interactive ? 'role="group" aria-label="Выбор площадки на схеме Астаны"' : 'aria-hidden="true"'}>
    <span class="map-river"></span>${line}${nodes}${aircraft}
  </div>`;
}

function pointFromInput(value) {
  const input = value.trim().toLocaleLowerCase('ru-KZ');
  return places.find((place) => [place.name, place.address].some(
    (label) => label.toLocaleLowerCase('ru-KZ') === input));
}

function readDraft() {
  try { return JSON.parse(sessionStorage.getItem(draftKey)) ?? {}; }
  catch { return {}; }
}

export function clearDraft() {
  sessionStorage.removeItem(draftKey);
}

export function checkout(user) {
  const draft = readDraft();
  return `
    <header class="page-intro order-intro"><p class="eyebrow"><span class="live-dot"></span> Q'FLY · Маршрут и стоимость</p><h1>Новая доставка</h1><p class="lead">Выберите две площадки и укажите вес посылки.</p></header>
    <div class="columns order-columns">
      <form id="checkout" class="panel form-stack route-form" data-action="createOrder">
        <h2>${icon('route')} Маршрут и посылка</h2>
        <label>Откуда забрать<input id="pickup" name="pickup" list="delivery-places" placeholder="Например, Байтерек" value="${escapeHtml(draft.pickup)}" autocomplete="off" required></label>
        <label>Куда доставить<input id="dropoff" name="dropoff" list="delivery-places" placeholder="Например, EXPO" value="${escapeHtml(draft.dropoff)}" autocomplete="off" required></label>
        <datalist id="delivery-places">${places.map((place) => `<option value="${escapeHtml(place.name)}">${escapeHtml(place.address)}</option>`).join('')}</datalist>
        <label>Вес посылки, кг<input name="weight" type="number" min="0.1" max="${limits.weight}" step="0.1" value="${escapeHtml(draft.weight ?? 1)}" required></label>
        ${user ? '<button class="button button-primary" type="submit" disabled>Оформить доставку</button>' : '<a class="button button-outline" href="/auth/login?next=%2Forder%2Fnew">Войти, чтобы оформить</a>'}
        <p class="form-message" role="status"></p>
      </form>
      <section class="panel">
        <h2>${icon('crosshair')} Схема площадок</h2>
        <p class="muted small">Отметьте точки на схеме или выберите их из подсказок.</p>
        <div data-map-wrap>${cityMap('checkout', routeMap({ interactive: true }))}</div>
        <div class="quote" data-quote aria-live="polite"></div>
      </section>
    </div>`;
}

export function readOrderForm(form) {
  const data = new FormData(form);
  return {
    pickupId: pointFromInput(String(data.get('pickup') ?? ''))?.id,
    dropoffId: pointFromInput(String(data.get('dropoff') ?? ''))?.id,
    weight: Number(data.get('weight')),
  };
}

export function bindCheckout(root) {
  const form = root.querySelector('#checkout');
  if (!form) return;
  const map = root.querySelector('[data-city-map="checkout"]');
  const fallback = map.querySelector('[data-map-fallback]');
  const quote = root.querySelector('[data-quote]');
  const submit = form.querySelector('button[type=submit]');
  let activeField = 'pickup';

  function update() {
    const data = readOrderForm(form);
    const pickup = findPlace(data.pickupId);
    const dropoff = findPlace(data.dropoffId);
    fallback.innerHTML = routeMap({ pickup, dropoff, interactive: true });
    map.dispatchEvent(new CustomEvent('qfly:route', { detail: { pickup, dropoff } }));
    if (submit) submit.disabled = true;
    try {
      const { distance, price } = routeQuote(data);
      quote.innerHTML = `<div><span>Расстояние</span><strong>${formatDistance(distance)}</strong></div>
        <div><span>Стоимость</span><strong>${money(price)}</strong></div>`;
      if (submit) submit.disabled = Boolean(form.dataset.busy);
    } catch (error) {
      quote.textContent = error.message;
    }
  }

  form.addEventListener('focusin', (event) => {
    if (['pickup', 'dropoff'].includes(event.target.name)) activeField = event.target.name;
  });
  form.addEventListener('input', () => {
    sessionStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(new FormData(form))));
    update();
  });
  function choosePoint(id) {
    const point = findPlace(id);
    if (!point) return;
    form.elements[activeField].value = point.name;
    activeField = activeField === 'pickup' ? 'dropoff' : 'pickup';
    form.dispatchEvent(new Event('input'));
  }
  map.addEventListener('qfly:point', (event) => choosePoint(event.detail));
  fallback.addEventListener('click', (event) => {
    const button = event.target.closest('[data-point]');
    if (!button) return;
    choosePoint(button.dataset.point);
    fallback.querySelector(`[data-point="${button.dataset.point}"]`).focus();
  });
  update();
}
