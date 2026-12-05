import { schemeProjector } from './geo.js';
import { escapeHtml, icon } from './views.js';

export function routeMetrics(route, minutes = route.minutes) {
  return `<span>${icon('route')} ≈ ${route.distance} км</span><span>${icon('clock')} ≈ ${minutes} мин</span>`;
}

export function routeScheme(route, miniature = false) {
  const width = 560;
  const height = 354;
  const projected = route.points.map(schemeProjector(route.points, width, height));
  const [x, y] = projected[0];
  const line = projected.map(point => point.map(value => value.toFixed(1)).join(',')).join(' ');
  return `<svg class="route-scheme" viewBox="0 0 ${width} ${height}" aria-hidden="true">
    ${miniature ? '' : '<g data-map-context></g>'}
    <polyline class="route-trace" points="${line}" pathLength="1" vector-effect="non-scaling-stroke"/>
    <circle class="route-origin" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${miniature ? 23 : 12}"${miniature ? '' : ` data-map-caption="${escapeHtml(route.station.name)}"`}/>
    ${miniature ? '' : `<circle class="route-origin-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>
      <circle class="route-playhead" data-route-point cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" hidden/>`}
  </svg>`;
}
