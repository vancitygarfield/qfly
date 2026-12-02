import { api } from './api.js';
import { money, types } from './rentals.js';
import { hourOptions } from './rental-fields.js';
import { escapeHtml, icon, intro } from './views.js';

export function bikeCheckoutView(bike, user, notice) {
  const type = types[bike.type];
  return `<section class="container page narrow">
    <a class="back-link" href="/booking/new">Сканировать другой QR</a>
    ${intro('Выберите тариф', user ? 'Поездка начнётся после выбора.' : 'Выберите тариф. Поездка начнётся после входа.')}
    <form id="bike-checkout" class="card form-card form-grid" data-action="startRide">
      <input type="hidden" name="bikeId" value="${bike.id}">
      <div class="rental-bike"><span class="feature-icon">${icon(type.icon)}</span>
        <div><h2>${escapeHtml(type.name)}</h2><p>${escapeHtml(bike.station.name)} · ${bike.id.toUpperCase()}</p></div></div>
      <div class="tariff-grid">
        ${hourOptions().map(([hours, label]) => `<button class="tariff-face quick-tariff" type="submit" name="hours" value="${hours}" disabled>
          <span>${label}</span><strong>${money(type.price * hours)}</strong>
          <span class="quick-tariff-action">${user ? 'Начать поездку' : 'Войти и начать'}</span>
        </button>`).join('')}
      </div>
      <p class="form-message" role="status">${escapeHtml(notice)}</p>
      <p class="scan-status" role="status" data-bike-availability>Проверяем доступные тарифы…</p>
      <button type="button" class="button button-outline schedule-bike" data-retry-tariffs hidden>Проверить ещё раз</button>
      <a class="button button-outline schedule-bike" href="/booking/new?mode=schedule&amp;bike=${bike.id}">Забронировать на другое время</a>
    </form>
  </section>`;
}

export function mountBikeCheckout(root) {
  const form = root.querySelector('#bike-checkout');
  if (!form) return;
  const id = form.elements.bikeId.value;
  const retry = form.querySelector('[data-retry-tariffs]');
  const status = form.querySelector('[data-bike-availability]');
  const tariffs = form.querySelectorAll('button[name=hours]');
  let revision = 0;

  async function refresh() {
    const token = ++revision;
    retry.hidden = true;
    status.textContent = 'Проверяем доступные тарифы…';
    for (const tariff of tariffs) tariff.disabled = true;
    try {
      const { slots } = await api.bikeTariffs(id);
      if (token !== revision || !form.isConnected) return;
      for (const tariff of tariffs) {
        tariff.disabled = !slots.some(({ hours, available }) => hours === Number(tariff.value) && available);
      }
      status.textContent = slots.some(({ available }) => available) ? '' : 'Этот велосипед сейчас занят.';
    } catch (error) {
      if (token !== revision || !form.isConnected) return;
      status.textContent = error.message;
      retry.hidden = false;
    }
  }
  form.addEventListener('velostation:refresh', refresh);
  retry.addEventListener('click', refresh);
  void refresh();
}
