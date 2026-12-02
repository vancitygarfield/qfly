-- Demonstration catalog from the Velostation prototype. Replace with verified inventory before launch.
insert into public.velo_bike_types (id, name, description, price, icon, sort_order) values
  ('city', 'Городской', 'Для парковых дорожек и поездок по городу.', 1500, 'bike', 0),
  ('electric', 'Электровелосипед', 'С электропомощью для длинных поездок.', 3000, 'bolt', 1);

insert into public.velo_stations (id, name, area, lat, lon, sort_order) values
  ('baiterek', 'Байтерек', 'Бульвар Нуржол', 51.1283, 71.4305, 0),
  ('lovers', 'Парк влюблённых', 'Проспект Туран', 51.1299, 71.4081, 1),
  ('riverside', 'Набережная', 'Правый берег Ишима', 51.16, 71.4208, 2),
  ('garden', 'Ботанический сад', 'Улица Орынбор', 51.1049, 71.4182, 3),
  ('expo', 'EXPO', 'Проспект Мәңгілік Ел', 51.0907, 71.4186, 4);

insert into public.velo_bikes (id, station_id, type_id) values
  ('baiterek-city-1', 'baiterek', 'city'),
  ('baiterek-city-2', 'baiterek', 'city'),
  ('baiterek-city-3', 'baiterek', 'city'),
  ('baiterek-city-4', 'baiterek', 'city'),
  ('baiterek-city-5', 'baiterek', 'city'),
  ('baiterek-city-6', 'baiterek', 'city'),
  ('baiterek-city-7', 'baiterek', 'city'),
  ('baiterek-city-8', 'baiterek', 'city'),
  ('baiterek-electric-1', 'baiterek', 'electric'),
  ('baiterek-electric-2', 'baiterek', 'electric'),
  ('baiterek-electric-3', 'baiterek', 'electric'),
  ('lovers-city-1', 'lovers', 'city'),
  ('lovers-city-2', 'lovers', 'city'),
  ('lovers-city-3', 'lovers', 'city'),
  ('lovers-city-4', 'lovers', 'city'),
  ('lovers-city-5', 'lovers', 'city'),
  ('lovers-city-6', 'lovers', 'city'),
  ('lovers-electric-1', 'lovers', 'electric'),
  ('lovers-electric-2', 'lovers', 'electric'),
  ('riverside-city-1', 'riverside', 'city'),
  ('riverside-city-2', 'riverside', 'city'),
  ('riverside-city-3', 'riverside', 'city'),
  ('riverside-city-4', 'riverside', 'city'),
  ('riverside-city-5', 'riverside', 'city'),
  ('riverside-city-6', 'riverside', 'city'),
  ('riverside-city-7', 'riverside', 'city'),
  ('riverside-city-8', 'riverside', 'city'),
  ('riverside-city-9', 'riverside', 'city'),
  ('riverside-city-10', 'riverside', 'city'),
  ('riverside-electric-1', 'riverside', 'electric'),
  ('riverside-electric-2', 'riverside', 'electric'),
  ('riverside-electric-3', 'riverside', 'electric'),
  ('garden-city-1', 'garden', 'city'),
  ('garden-city-2', 'garden', 'city'),
  ('garden-city-3', 'garden', 'city'),
  ('garden-city-4', 'garden', 'city'),
  ('garden-city-5', 'garden', 'city'),
  ('garden-city-6', 'garden', 'city'),
  ('garden-city-7', 'garden', 'city'),
  ('garden-electric-1', 'garden', 'electric'),
  ('garden-electric-2', 'garden', 'electric'),
  ('expo-city-1', 'expo', 'city'),
  ('expo-city-2', 'expo', 'city'),
  ('expo-city-3', 'expo', 'city'),
  ('expo-city-4', 'expo', 'city'),
  ('expo-city-5', 'expo', 'city'),
  ('expo-electric-1', 'expo', 'electric'),
  ('expo-electric-2', 'expo', 'electric'),
  ('expo-electric-3', 'expo', 'electric'),
  ('expo-electric-4', 'expo', 'electric');

insert into public.velo_routes (id, station_id, name, description, points, sort_order) values
  ('river', 'riverside', 'Круг вдоль Ишима', 'Короткая петля у набережной.', '[[51.1588,71.4209],[51.1578,71.4177],[51.1578,71.4146],[51.1591,71.4117],[51.161,71.4096],[51.1626,71.4099],[51.1632,71.4143],[51.1629,71.4176],[51.162,71.421]]', 0),
  ('parks', 'lovers', 'Парки левого берега', 'От Парка влюблённых до окрестностей Ботанического сада и обратно.', '[[51.1269,71.409],[51.1216,71.4078],[51.1146,71.4076],[51.1084,71.4125],[51.1059,71.4148],[51.1074,71.4232],[51.1135,71.4232],[51.1181,71.4178],[51.1265,71.4158],[51.1311,71.4118]]', 1),
  ('expo', 'expo', 'Круг у EXPO', 'Южная петля со стартом у выставочного комплекса.', '[[51.0892,71.4226],[51.093,71.4302],[51.0974,71.4307],[51.1013,71.4271],[51.1034,71.4194],[51.1015,71.4125],[51.0973,71.4122],[51.093,71.4148]]', 2);

update public.velo_settings set demo_catalog = true where id;
