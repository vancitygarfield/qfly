export const radians = (degrees) => degrees * Math.PI / 180;

export function distanceKm([lat, lon], [nextLat, nextLon]) {
  const sinLat = Math.sin(radians(nextLat - lat) / 2);
  const sinLon = Math.sin(radians(nextLon - lon) / 2);
  const value = sinLat ** 2 + Math.cos(radians(lat)) * Math.cos(radians(nextLat)) * sinLon ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(value)));
}
