import { maxGroupSize } from './booking-group-data.js';

const types = {
  city: { name: 'Городской', description: 'Для парковых дорожек и поездок по городу.', price: 1500, icon: 'bike' },
  electric: { name: 'Электровелосипед', description: 'С электропомощью для длинных поездок.', price: 3000, icon: 'bolt' },
};
const stations = [
  { id: 'baiterek', name: 'Байтерек', area: 'Бульвар Нуржол', lat: 51.1283, lon: 71.4305, stock: { city: 8, electric: 3 } },
  { id: 'lovers', name: 'Парк влюблённых', area: 'Проспект Туран', lat: 51.1299, lon: 71.4081, stock: { city: 6, electric: 2 } },
  { id: 'riverside', name: 'Набережная', area: 'Правый берег Ишима', lat: 51.1600, lon: 71.4208, stock: { city: 10, electric: 3 } },
  { id: 'garden', name: 'Ботанический сад', area: 'Улица Орынбор', lat: 51.1049, lon: 71.4182, stock: { city: 7, electric: 2 } },
  { id: 'expo', name: 'EXPO', area: 'Проспект Мәңгілік Ел', lat: 51.0907, lon: 71.4186, stock: { city: 5, electric: 4 } },
];
const routes = [
  {
    id: 'river', stationId: 'riverside', name: 'Круг вдоль Ишима',
    description: 'Короткая петля у набережной.',
    points: [[51.1588,71.4209], [51.1578,71.4177], [51.1578,71.4146], [51.1591,71.4117],
      [51.1610,71.4096], [51.1626,71.4099], [51.1632,71.4143], [51.1629,71.4176], [51.1620,71.4210]],
  },
  {
    id: 'parks', stationId: 'lovers', name: 'Парки левого берега',
    description: 'От Парка влюблённых до окрестностей Ботанического сада и обратно.',
    points: [[51.1269,71.4090], [51.1216,71.4078], [51.1146,71.4076], [51.1084,71.4125],
      [51.1059,71.4148], [51.1074,71.4232], [51.1135,71.4232], [51.1181,71.4178], [51.1265,71.4158], [51.1311,71.4118]],
  },
  {
    id: 'expo', stationId: 'expo', name: 'Круг у EXPO',
    description: 'Южная петля со стартом у выставочного комплекса.',
    points: [[51.0892,71.4226], [51.0930,71.4302], [51.0974,71.4307], [51.1013,71.4271],
      [51.1034,71.4194], [51.1015,71.4125], [51.0973,71.4122], [51.0930,71.4148]],
  },
];

export const demoCatalog = {
  settings: { timeZone: 'Asia/Almaty', opensHour: 8, closesHour: 21, bookingDays: 7, durations: [1, 2, 3, 4], bookingGroupLimit: maxGroupSize, demo: true },
  types: Object.entries(types).map(([id, type]) => ({ id, ...type })),
  stations: stations.map(({ stock, ...station }) => ({ ...station, active: true })),
  bikes: stations.flatMap(({ id, stock }) => Object.entries(stock).flatMap(([type, count]) =>
    Array.from({ length: count }, (_, index) => ({ id: `${id}-${type}-${index + 1}`, station_id: id, type_id: type })))),
  routes: routes.map(({ stationId, ...route }) => ({ ...route, station_id: stationId })),
};
