import { deliveryStages, money } from './delivery.js';
import { canAssign, isActive } from './flight.js';
import { escapeHtml } from './views.js';
import { routeMap } from './checkout.js';
import { cityMap } from './city-map.js';

const droneStatus = { idle: 'Свободен', assigned: 'Назначен', flying: 'В полёте' };
const nextAction = {
  pending: 'Начать вылет к отправителю',
  to_pickup: 'Подтвердить прибытие на погрузку',
  loading: 'Отправить к получателю',
  in_transit: 'Подтвердить прибытие к получателю',
};

const number = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 2 });
const coordinate = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 4 });
const date = new Intl.DateTimeFormat('ru-KZ', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Almaty',
});
const message = '<p class="form-message" role="status"></p>';
const dronePath = ({ id }) => `/admin/drones/${encodeURIComponent(id)}`;

function details(label, value) {
  return `<li><span>${label}</span><strong>${escapeHtml(value)}</strong></li>`;
}

function orderForm(order, action, label, primary = false) {
  return `<form data-action="${action}" class="dispatch-action">
    <input type="hidden" name="orderId" value="${escapeHtml(order.id)}">
    ${action === 'advance' ? `<input type="hidden" name="expectedStage" value="${order.status}">` : ''}
    <button class="button ${primary ? 'button-primary' : 'button-outline'}" type="submit">${label}</button>
    ${message}
  </form>`;
}

function assignForm(order, drones) {
  const eligibleDrones = drones.filter((drone) => drone.id === order.droneId || canAssign(drone, order));
  if (eligibleDrones.length === 0) return '<p class="muted">Нет свободного борта для этого маршрута и груза.</p>';

  const options = eligibleDrones.map((drone) => {
    const label = `${drone.callsign} · ${number.format(drone.maxWeight)} кг · ${drone.battery}%`;
    return `<option value="${escapeHtml(drone.id)}"${drone.id === order.droneId ? ' selected' : ''}>${escapeHtml(label)}</option>`;
  });
  return `<form data-action="assign" class="dispatch-action">
    <input type="hidden" name="orderId" value="${escapeHtml(order.id)}">
    <label>Дрон
      <select name="droneId" required>
        <option value="" disabled${order.droneId ? '' : ' selected'}>Выберите борт</option>
        ${options.join('')}
      </select>
    </label>
    <button class="button button-outline" type="submit">${order.droneId ? 'Сменить борт' : 'Назначить борт'}</button>
    ${message}
  </form>`;
}

function orderCard(order, drones) {
  const drone = drones.find(({ id }) => id === order.droneId);
  const time = new Date(order.createdAt);
  const timestamp = Number.isFinite(time.valueOf()) ? ` · ${date.format(time)}` : '';
  const metric = `${number.format(order.weight)} кг · ${number.format(order.distance)} км · ${money(order.price)}`;
  const activeAction = drone && nextAction[order.status];
  const pending = order.status === 'pending';
  return `<li class="dispatch-item">
    <div class="dispatch-title"><h3>Заказ № ${escapeHtml(order.id.slice(0, 8).toUpperCase())}</h3><strong>${deliveryStages[order.status]}</strong></div>
    <p>${escapeHtml(order.pickup.name)} → ${escapeHtml(order.dropoff.name)}</p>
    <p class="muted">${escapeHtml(metric + timestamp)}</p>
    ${drone ? `<p>Дрон <a href="${dronePath(drone)}">${escapeHtml(drone.callsign)}</a></p>` : ''}
    ${pending ? assignForm(order, drones) : ''}
    ${activeAction ? orderForm(order, 'advance', activeAction, true) : ''}
    ${pending ? orderForm(order, 'adminCancel', 'Отменить заказ') : ''}
  </li>`;
}

function droneCard(drone) {
  return `<li>
    <strong><a href="${dronePath(drone)}">${escapeHtml(drone.callsign)}</a></strong>
    <span>${escapeHtml(drone.model)} · ${escapeHtml(droneStatus[drone.status] ?? drone.status)}</span>
    <span>${escapeHtml(`${drone.battery}% · до ${number.format(drone.maxWeight)} кг · до ${number.format(drone.maxDistance)} км`)}</span>
  </li>`;
}

export function adminView({ orders, drones }, navigation) {
  const activeOrders = orders.filter(isActive);
  const activeByDrone = new Map(activeOrders.map((order) => [order.droneId, order]));
  const fleet = drones.map((drone) => ({ drone, order: activeByDrone.get(drone.id) }));
  const waiting = activeOrders.filter(({ status }) => status === 'pending').length;
  const flying = drones.filter(({ status }) => status === 'flying').length;
  return `
    <section class="page-intro"><h1>Диспетчерская</h1><p class="lead">Назначайте борта, отслеживайте доставку и обновляйте параметры флота.</p></section>
    ${navigation}
    <div class="metric-strip dispatch-metrics" aria-label="Сводка диспетчерской">
      <div><strong>${waiting}</strong><span>Ожидают отправки</span></div>
      <div><strong>${activeOrders.length}</strong><span>Активные заказы</span></div>
      <div><strong>${flying} / ${drones.length}</strong><span>Бортов в полёте</span></div>
    </div>
    <section class="panel dispatch-map">
      <h2>Карта флота</h2>
      ${cityMap('flight', routeMap({ drones }), { flights: fleet })}
    </section>
    <div class="columns dispatch-columns">
      <section class="panel" aria-labelledby="queue-heading">
        <h2 id="queue-heading">Очередь доставок</h2>
        ${activeOrders.length ? `<ul class="clean-list">${activeOrders.map((order) => orderCard(order, drones)).join('')}</ul>` : '<p class="muted">Активных заказов пока нет.</p>'}
      </section>
      <section class="panel" aria-labelledby="fleet-heading">
        <h2 id="fleet-heading">Флот</h2>
        ${drones.length ? `<ul class="clean-list">${drones.map(droneCard).join('')}</ul>` : '<p class="muted">Дроны пока не добавлены.</p>'}
      </section>
    </div>`;
}

function droneSettings(drone, notice) {
  if (drone.status !== 'idle') return '<p class="muted">Настройки доступны, когда борт свободен.</p>';
  return `<form data-action="updateDrone" class="dispatch-settings">
    <input type="hidden" name="droneId" value="${escapeHtml(drone.id)}">
    <label>Грузоподъёмность, кг <input type="number" name="maxWeight" min="0.1" max="20" step="any" value="${escapeHtml(drone.maxWeight)}" required></label>
    <label>Дальность, км <input type="number" name="maxDistance" min="0.1" max="100" step="any" value="${escapeHtml(drone.maxDistance)}" required></label>
    <label>Множитель скорости <input type="number" name="speed" min="0.25" max="3" step="any" value="${escapeHtml(drone.speed)}" required></label>
    <label>Расход заряда, % на км <input type="number" name="drain" min="0" max="20" step="any" value="${escapeHtml(drone.drain)}" required></label>
    <button class="button button-primary" type="submit">Сохранить параметры</button>
    <p class="form-message success" role="status">${escapeHtml(notice)}</p>
  </form>`;
}

export function droneView(drone, orders, notice = '') {
  if (!drone) return `<section class="page-intro"><h1>Дрон не найден</h1><a class="button button-outline" href="/admin">К диспетчерской</a></section>`;

  const activeOrder = orders.find((order) => order.droneId === drone.id && isActive(order));
  const position = Number.isFinite(drone.lat) && Number.isFinite(drone.lon)
    ? `${coordinate.format(drone.lat)}° с. ш. · ${coordinate.format(drone.lon)}° в. д.`
    : 'Нет данных';
  return `
    <section class="page-intro">
      <p><a href="/admin">← Диспетчерская</a></p>
      <h1>${escapeHtml(drone.callsign)}</h1>
      <p class="lead">${escapeHtml(drone.model)} · ${escapeHtml(droneStatus[drone.status] ?? drone.status)}</p>
    </section>
    <div class="columns">
      <section class="panel" aria-labelledby="telemetry-heading">
        <h2 id="telemetry-heading">Телеметрия</h2>
        ${cityMap('flight', routeMap({ pickup: activeOrder?.pickup, dropoff: activeOrder?.dropoff, drones: [drone] }), {
          route: activeOrder, flights: [{ order: activeOrder, drone }],
        })}
        <ul class="clean-list">
          ${details('Заряд', `${drone.battery}%`)}
          ${details('Координаты', position)}
          ${details('Текущий заказ', activeOrder ? `Заказ ${activeOrder.id}` : 'Свободен')}
          ${activeOrder ? details('Маршрут', `${activeOrder.pickup.name} → ${activeOrder.dropoff.name}`) : ''}
        </ul>
      </section>
      <section class="panel" aria-labelledby="settings-heading">
        <h2 id="settings-heading">Параметры борта</h2>
        ${droneSettings(drone, notice)}
      </section>
    </div>`;
}
