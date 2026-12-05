export function stationDirections({ lat, lon }, travelMode) {
  const url = new URL('https://www.google.com/maps/dir/');
  url.search = new URLSearchParams({ api: '1', destination: lat + ',' + lon,
    ...(travelMode ? { travelmode: travelMode } : {}) }).toString();
  return url.href;
}

export function stationMapPoint({ lat, lon }) {
  const url = new URL('https://www.openstreetmap.org/');
  url.search = new URLSearchParams({ mlat: lat, mlon: lon }).toString();
  url.hash = `map=17/${lat}/${lon}`;
  return url.href;
}
