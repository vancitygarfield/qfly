import { animateUpdate } from './motion.js';
import { stationById } from './rentals.js';
import { distanceLabel, stationStockLabel } from './station-alternatives.js';

const stationTerm = text => text.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/\s+/g, ' ');
const collator = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });

export function mountStationDirectory(root, { stationStock, stationPaused, hasStock, stockIsCurrent, favorites, distances, quantity }) {
  const list = root.querySelector('.station-list');
  const rows = Array.from(list.children, item => {
    const card = item.querySelector('.station-card');
    const station = stationById(card.dataset.station);
    return { item, card, station, term: stationTerm([station.name, station.area].filter(Boolean).join(' ')),
      distance: card.querySelector('[data-station-distance]'), status: card.querySelector('[data-station-count]') };
  }).sort((a, b) => collator.compare(a.station.name, b.station.name));
  const search = root.querySelector('[data-station-search]');
  const onlyFree = root.querySelector('[data-station-stock-filter]');
  const onlyFavorites = root.querySelector('[data-station-favorite-filter]');
  const order = root.querySelector('[data-station-order]');
  const byStock = order.querySelector('[value="stock"]');
  const byDistance = order.querySelector('[value="distance"]');
  const status = root.querySelector('[data-station-search-status]');
  const empty = root.querySelector('[data-station-search-empty]');
  const emptyMessage = empty.querySelector('p');
  const saved = window.history.state?.stationDirectory;
  search.value = typeof saved?.search === 'string' ? saved.search : '';
  onlyFree.checked = saved?.onlyFree === true;
  if (onlyFavorites) onlyFavorites.checked = saved?.onlyFavorites === true;
  let previousOrder = saved?.order === 'stock' ? 'stock' : 'name';
  order.value = previousOrder;

  function paint() {
    const focused = document.activeElement;
    const stockKnown = hasStock();
    const current = stockIsCurrent();
    const activeDistances = distances();
    // Keep the last selection while stock is being checked again.
    byStock.disabled = !stockKnown;
    byDistance.hidden = byDistance.disabled = !activeDistances;
    if (!activeDistances && order.value === 'distance') order.value = previousOrder;
    onlyFree.disabled = !stockKnown;
    const query = stationTerm(search.value);
    const availableOnly = onlyFree.checked && stockKnown;
    onlyFree.nextElementSibling.textContent = stockKnown && !current ? 'Были свободные' : 'Есть свободные';
    const savedOnly = onlyFavorites?.checked;
    const savedStations = favorites();
    const needed = quantity();
    let visible = 0;
    const stock = new Map();
    for (const { card, station, item, term, distance, status: count } of rows) {
      const paused = stationPaused(station);
      const available = stationStock(station.id);
      stock.set(station.id, paused ? 0 : available ?? -1);
      item.hidden = !term.includes(query) || Boolean(savedOnly && !savedStations.has(station.id)) || Boolean(availableOnly && stock.get(station.id) < needed);
      if (!item.hidden) visible++;
      distance.textContent = activeDistances ? '≈ ' + distanceLabel(activeDistances.get(station.id)) : '';
      count.textContent = paused ? 'Пауза проката' : stationStockLabel(available, needed, !current);
      card.classList.toggle('is-unavailable', paused || current && (available ?? needed) < needed);
      card.classList.toggle('has-cached-stock', !current && available != null && !paused);
      card.classList.toggle('has-unknown-stock', available == null && !paused);
    }
    const text = query || availableOnly || savedOnly ? `Показано ${visible} из ${rows.length}` : '';
    if (status.textContent !== text) status.textContent = text;
    empty.hidden = Boolean(visible);
    emptyMessage.textContent = savedOnly && !savedStations.size ? 'В избранном пока нет станций.' : 'По этим условиям станции не найдены.';
    if (list.contains(focused) && focused.closest('[hidden]')) {
      (savedOnly ? onlyFavorites : availableOnly ? onlyFree : search).focus({ preventScroll: true });
    }

    if (order.value === 'stock' && !stockKnown) return;
    const sorted = order.value === 'name' ? rows : [...rows].sort((a, b) => order.value === 'distance'
      ? activeDistances.get(a.station.id) - activeDistances.get(b.station.id)
      : stock.get(b.station.id) - stock.get(a.station.id));
    sorted.forEach(({ item }, index) => {
      const current = list.children[index];
      if (current !== item) list.insertBefore(item, current);
    });
    if (list.contains(focused) && focused !== document.activeElement && !focused.closest('[hidden]')) focused.focus({ preventScroll: true });
  }

  function save() {
    const stationDirectory = { search: search.value, onlyFree: onlyFree.checked, onlyFavorites: onlyFavorites?.checked, order: previousOrder };
    window.history.replaceState({ ...window.history.state, stationDirectory }, '');
  }

  function updateFilters() {
    save();
    paint();
  }
  search.addEventListener('change', save);
  search.addEventListener('input', paint);
  onlyFree.addEventListener('change', updateFilters);
  onlyFavorites?.addEventListener('change', updateFilters);
  order.addEventListener('change', () => {
    if (order.value !== 'distance') previousOrder = order.value;
    updateFilters();
    animateUpdate(list);
  });
  empty.querySelector('[data-station-search-reset]').addEventListener('click', () => {
    search.value = '';
    onlyFree.checked = false;
    if (onlyFavorites) onlyFavorites.checked = false;
    updateFilters();
    search.focus();
  });

  return { paint, showClosest() { order.value = 'distance'; paint(); } };
}
