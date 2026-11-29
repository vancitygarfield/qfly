import { deliveryStages, formatDistance, money } from './delivery.js';
import { routeMap } from './checkout.js';
import { etaMinutes, isActive } from './flight.js';
import { escapeHtml, icon } from './views.js';
import { cityMap } from './city-map.js';

const dateFormat = new Intl.DateTimeFormat('ru-KZ', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty',
});

export function orderList(orders) {
  const delivered = orders.filter((order) => order.status === 'delivered').length;
  const active = orders.filter(isActive).length;
  return `
    <section class="metric-strip pricing-strip dashboard-metrics" aria-label="Статистика доставок">
      <div>${icon('package')}<strong>${orders.length}</strong><span>Всего заказов</span></div><div>${icon('navigation')}<strong>${active}</strong><span>В процессе</span></div><div>${icon('shield')}<strong>${delivered}</strong><span>Доставлено</span></div>
    </section>
    <section class="panel">
      <div class="section-heading"><h2>История доставок</h2><a class="button button-primary" href="/order/new">Новая доставка</a></div>
      ${orders.length ? `<ul class="clean-list order-list">${orders.map((order) => `
        <li><a href="/order/${encodeURIComponent(order.id)}"><strong>${escapeHtml(order.pickup.name)} → ${escapeHtml(order.dropoff.name)}</strong>
          <span>${dateFormat.format(new Date(order.createdAt))} · ${money(order.price)}</span></a>
          <span class="status-pill">${deliveryStages[order.status]}</span></li>`).join('')}</ul>` :
        '<p class="muted">Здесь появятся ваши заказы после оформления первой доставки.</p>'}
    </section>`;
}

function timeline(status) {
  if (status === 'cancelled') return '';
  const stages = Object.entries(deliveryStages).filter(([key]) => key !== 'cancelled');
  const current = stages.findIndex(([key]) => key === status);
  return `<ol class="timeline">${stages.map(([key, label], index) => `<li class="${index <= current ? 'reached' : ''}"
    ${key === status ? 'aria-current="step"' : ''}>${label}</li>`).join('')}</ol>`;
}

export function tracking(order) {
  const id = escapeHtml(order.id);
  const drone = order.drone;
  const eta = drone ? etaMinutes(order, drone) : null;
  const flights = drone ? [{ order, drone }] : [];
  return `<header class="page-intro">
      <a class="back-link" href="/dashboard">← Мои доставки</a><p class="eyebrow">${icon('crosshair')} Сеанс телеметрии · ${escapeHtml(order.id.slice(0, 8).toUpperCase())}</p>
      <h1>Отслеживание доставки</h1><p class="lead">${escapeHtml(order.pickup.name)} → ${escapeHtml(order.dropoff.name)}</p>
    </header>
    <div class="columns">
      <section class="panel">
        <div class="section-heading"><h2>Ход доставки</h2><span class="status-pill">${deliveryStages[order.status]}</span></div>
        ${timeline(order.status)}
        ${order.status === 'arrived' ? `<form class="form-stack" data-action="confirmOrder">
          <input type="hidden" name="orderId" value="${id}">
          <p>Код получения <strong data-delivery-pin>${escapeHtml(order.pin)}</strong></p>
          <label>PIN<input name="pin" autocomplete="off" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required></label>
          <button class="button button-primary" type="submit">Подтвердить получение</button>
          <p class="form-message" role="status"></p>
        </form>` : ''}
        ${order.status === 'pending' ? `<form data-action="cancelOrder">
          <input type="hidden" name="orderId" value="${id}"><button class="button button-outline" type="submit">Отменить доставку</button>
          <p class="form-message" role="status"></p>
        </form>` : ''}
        ${['delivered', 'cancelled'].includes(order.status) ? '' : '<button class="button button-outline section-actions" data-retry>Обновить статус</button>'}
        <p class="form-message" data-tracking-status role="status"></p>
      </section>
      <section class="panel">
        <h2>Площадки и борт</h2>
        ${cityMap('flight', routeMap({ pickup: order.pickup, dropoff: order.dropoff, drones: drone ? [drone] : [] }), { route: order, flights })}
        <ul class="clean-list">
          <li><strong>Отправление</strong><span>${escapeHtml(order.pickup.name)} · ${escapeHtml(order.pickup.address)}</span></li>
          <li><strong>Выдача</strong><span>${escapeHtml(order.dropoff.name)} · ${escapeHtml(order.dropoff.address)}</span></li>
          <li><strong>${formatDistance(order.distance)} · ${order.weight.toLocaleString('ru-KZ')} кг</strong><span>${money(order.price)}</span></li>
          ${isActive(order) ? `<li><strong>Борт</strong><span>${drone ? `${escapeHtml(drone.callsign)} · заряд ${drone.battery}%` : 'Ожидает назначения'}</span>
            ${eta === null ? '' : `<span>Расчётное время этапа: ${eta} мин</span>`}</li>` : ''}
        </ul>
      </section>
    </div>`;
}
