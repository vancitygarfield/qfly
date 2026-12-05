import { money, rentalDurations, types } from './rentals.js';
import { options } from './rental-fields.js';
import { icon } from './views.js';

export const cyclingSpeed = 14;
const paces = [10, cyclingSpeed, 18].map(speed => [speed, speed + ' км/ч']);
const stops = [[0, 'Без остановок'], [10, '10 минут'], [20, '20 минут'], [30, '30 минут'], [45, '45 минут']];

export function readCyclingPlan(search) {
  return {
    speed: paces.find(([speed]) => speed === Number(search.get('pace')))?.[0] ?? cyclingSpeed,
    stops: stops.find(([pause]) => pause === Number(search.get('stops')))?.[0] ?? 0,
  };
}

export const routeMinutes = (length, speed = cyclingSpeed) => Math.ceil(length / speed * 12) * 5;

export function planRoute(length, plan) {
  const moving = routeMinutes(length, plan.speed);
  const total = moving + plan.stops;
  const hours = rentalDurations.find(duration => duration * 60 >= total);
  const prices = Object.values(types).map(type => type.price);
  const cost = hours && prices.length ? 'от ' + money(hours * Math.min(...prices)) : '';
  return { moving, total, hours, cost };
}

export function routeTariffLabel(hours) {
  return hours ? `${hours} ч` : rentalDurations.length ? 'Тариф короче плана' : 'Тарифы недоступны';
}

export function routePlanView(planned, plan) {
  return `<section class="route-budget" aria-labelledby="route-budget-title">
    <h3 id="route-budget-title">План поездки ${icon('clock')}</h3>
    <div class="route-budget-controls">
      <div><label for="route-pace">Темп движения</label><select id="route-pace" data-route-pace>${options(paces, plan.speed)}</select></div>
      <div><label for="route-stops">Остановки</label><select id="route-stops" data-route-stops>${options(stops, plan.stops)}</select></div>
    </div>
    <dl class="route-budget-results"><div><dt>В движении</dt><dd data-plan-moving>${planned.moving} мин</dd></div>
      <div><dt>Всего по плану</dt><dd data-plan-total>${planned.total} мин</dd></div>
      <div><dt>Тариф по времени</dt><dd><span data-route-tariff>${routeTariffLabel(planned.hours)}</span><small data-plan-cost${planned.cost ? '' : ' hidden'}>${planned.cost}</small></dd></div></dl>
    <div class="route-daylight" data-route-daylight hidden>${icon('sun')} <p><strong></strong><small></small></p></div>
    <p class="sr-only" role="status" data-plan-feedback></p>
  </section>`;
}
