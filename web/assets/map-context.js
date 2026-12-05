let geography;

export const isNearAstana = ([lat, lon]) => lat > 51.055 && lat < 51.2 && lon > 71.343 && lon < 71.5;

export function mapContextSvg(width, height) {
  return `<svg class="map-context-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><g data-map-context></g></svg>`;
}

function drawPaths(features, project, width, height, bleed) {
  return features.map(feature => {
    const points = feature.map(project);
    const inside = (axis, limit) => points.some(point => point[axis] >= -bleed) && points.some(point => point[axis] <= limit + bleed);
    if (!inside(0, width) || !inside(1, height)) return '';
    const line = points.map(point => point.map(value => value.toFixed(1)).join(',')).join('L');
    return 'M' + line;
  }).join('');
}

export async function drawMapContext(target, project, width, height, bleed = 0) {
  if (!target) return;
  try {
    geography ??= import('./astana-geography.js');
    const layers = await geography;
    const stage = target.closest('.map-stage');
    if (!target.isConnected || !stage) return;
    target.innerHTML = ['parks', 'banks', 'channels', 'streets', 'roads'].map(layer => {
      const path = drawPaths(layers[layer], project, width, height, bleed);
      return path ? `<path class="map-context-${layer}" d="${path}" vector-effect="non-scaling-stroke"/>` : '';
    }).join('');
    stage.toggleAttribute('data-local-context', target.childElementCount > 0);
    if (!stage.querySelector('.map-context-credit')) {
      stage.insertAdjacentHTML('beforeend', '<a class="map-context-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" title="Картографические данные ODbL">© OpenStreetMap</a>');
    }
  } catch {
    geography = undefined;
    // The route, stations and zoom remain available on the plain scheme.
  }
}
