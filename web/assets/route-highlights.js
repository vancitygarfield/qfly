import { routesFromCatalog } from './route-catalog.js';
import { routeMetrics, routeScheme } from './route-scheme-view.js';
import { escapeHtml, icon } from './views.js';

export function homeRouteHighlights() {
  const routes = routesFromCatalog().slice(0, 3);
  if (!routes.length) return '';
  return `<section class="container home-routes" aria-labelledby="home-routes-title">
    <header><div><h2 id="home-routes-title">Маршруты для прогулки</h2><p>Круговые поездки с возвратом на станцию старта.</p></div>
      <a class="section-link" href="/routes">Все маршруты ${icon('arrow')}</a></header>
    <div class="home-route-list">${routes.map(route => `
      <a class="home-route-card" href="/routes?${new URLSearchParams({ route: route.id })}" data-scroll-reveal>
        <div class="home-route-map">${routeScheme(route, true)}</div>
        <div class="home-route-info"><h3>${escapeHtml(route.name)}</h3><p>${icon('pin')} ${escapeHtml(route.station.name)}</p>
          <div class="route-metrics">${routeMetrics(route)}</div>${icon('arrow')}</div>
      </a>`).join('')}</div>
  </section>`;
}
