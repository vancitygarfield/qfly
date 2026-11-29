export const limits = Object.freeze({ weight: 4, distance: 15, battery: 20 });
export const tariff = Object.freeze({ base: 800, distance: 150, weight: 500 });

const currency = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 0 });
export const money = (amount) => `${currency.format(amount)} ₸`;
export const priceFor = (distance, weight) =>
  tariff.base + Math.round(distance * tariff.distance) + Math.round(weight * tariff.weight);
