export const limits = Object.freeze({ weight: 4, distance: 15, battery: 20 });
export const tariff = Object.freeze({ base: 800, distance: 150, weight: 500 });

const currency = new Intl.NumberFormat('ru-KZ', { maximumFractionDigits: 0 });
export const money = (amount) => `${currency.format(amount)} ₸`;
export const priceFor = (distance, weight) =>
  tariff.base + Math.round(distance * tariff.distance) + Math.round(weight * tariff.weight);

export const places = [
  { id: 'baiterek', name: 'Байтерек', address: 'Бульвар Нуржол', lat: 51.1283, lon: 71.4305 },
  { id: 'khan', name: 'Хан Шатыр', address: 'Проспект Туран, 37', lat: 51.1324, lon: 71.4039 },
  { id: 'lovers', name: 'Парк влюблённых', address: 'Проспект Туран', lat: 51.1299, lon: 71.4081 },
  { id: 'expo', name: 'EXPO', address: 'Проспект Мәңгілік Ел, 55', lat: 51.0907, lon: 71.4186 },
  { id: 'garden', name: 'Ботанический сад', address: 'Улица Орынбор', lat: 51.1049, lon: 71.4182 },
  { id: 'arena', name: 'Астана Арена', address: 'Проспект Туран, 48', lat: 51.1078, lon: 71.4029 },
  { id: 'riverside', name: 'Набережная', address: 'Улица Кенесары', lat: 51.1600, lon: 71.4208 },
  { id: 'school', name: 'Дворец школьников', address: 'Проспект Бауыржан Момышұлы, 5', lat: 51.1394, lon: 71.4632 },
  { id: 'rail', name: 'Астана Нұрлы Жол', address: 'Улица Ахмет Байтурсынулы', lat: 51.1115, lon: 71.5166 },
  { id: 'airport', name: 'Аэропорт, наземная площадка', address: 'Проспект Қабанбай батыр, 119', lat: 51.0244, lon: 71.4613 },
  { id: 'station', name: 'Вокзал Астана-1', address: 'Улица Гёте, 1', lat: 51.1950, lon: 71.4118 },
];

export function findPlace(id) {
  return places.find((place) => place.id === id);
}

export function distanceBetween(pickup, dropoff) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const lat = radians(dropoff.lat - pickup.lat);
  const lon = radians(dropoff.lon - pickup.lon);
  const h = Math.sin(lat / 2) ** 2 + Math.cos(radians(pickup.lat)) *
    Math.cos(radians(dropoff.lat)) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export const formatDistance = (distance) => `${distance.toLocaleString('ru-KZ', { maximumFractionDigits: 1 })} км`;

export const deliveryStages = Object.freeze({
  pending: 'Ожидает отправки',
  to_pickup: 'Борт летит за посылкой',
  loading: 'Погрузка',
  in_transit: 'Посылка в пути',
  arrived: 'Готова к выдаче',
  delivered: 'Получена',
  cancelled: 'Отменена',
});

export function routeQuote({ pickupId, dropoffId, weight }) {
  const pickup = findPlace(pickupId);
  const dropoff = findPlace(dropoffId);
  if (!pickup || !dropoff) throw Error('Выберите обе площадки из каталога.');
  if (pickup.id === dropoff.id) throw Error('Выберите разные площадки отправления и выдачи.');
  if (!Number.isFinite(weight) || weight < .1 || weight > limits.weight) {
    throw Error(`Укажите вес от 0,1 до ${limits.weight} кг.`);
  }
  const distance = distanceBetween(pickup, dropoff);
  if (distance > limits.distance) throw Error(`Длина маршрута превышает ${limits.distance} км.`);
  return { pickup, dropoff, weight, distance, price: priceFor(distance, weight) };
}
