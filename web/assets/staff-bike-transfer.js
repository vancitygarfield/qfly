import { api } from './api.js';
import { options } from './rental-fields.js';
import { formatDateTime, stationById, stations } from './rentals.js';
import { escapeHtml, icon } from './views.js';

const stationName = id => stationById(id)?.name ?? id;

export function moveBikeForm(bike) {
  if (bike.bookingStatus || bike.repairSince != null || stations.length < 2) return '';
  return `<details class="fleet-move-form">
    <summary>${icon('pin')} <span>Перенести велосипед</span><i class="history-chevron" aria-hidden="true"></i></summary>
    <form data-action="moveBike" class="form-grid">
      <input type="hidden" name="bikeId" value="${escapeHtml(bike.id)}">
      <input type="hidden" name="from" value="${escapeHtml(bike.stationId)}">
      <input type="hidden" name="expected" value="${escapeHtml(bike.transferId)}">
      <label>Новая станция<select name="to" required>${options([['','Выберите станцию'],
        ...stations.filter(station => station.id !== bike.stationId).map(station => [station.id, station.name])], '')}</select></label>
      <p>Подтвердите перенос, когда велосипед уже находится на новой станции.</p>
      <button type="submit" class="button button-dark">Перенести на станцию</button>
      <p class="form-message" role="status" tabindex="-1"></p>
    </form>
  </details>`;
}

export function transferHistorySection(bike) {
  return `<details class="fleet-move-history">
    <summary>${icon('history')} <span>История перемещений<span class="sr-only"> велосипеда ${escapeHtml(bike.id.toUpperCase())}</span></span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div data-transfer-history></div>
  </details>`;
}

export async function showBikeTransfers(details, bikeId) {
  const panel = details.querySelector('[data-transfer-history]');
  if (panel.getAttribute('aria-busy') === 'true') return;
  panel.setAttribute('aria-busy', 'true');
  panel.innerHTML = '<p role="status">Загружаем перемещения…</p>';
  try {
    const transfers = await api.bikeTransferHistory(bikeId);
    if (!details.isConnected) return;
    panel.innerHTML = transfers.length ? `<ol aria-label="Перемещения">${transfers.map(row => `<li>
      <strong>${escapeHtml(stationName(row.from))} → ${escapeHtml(stationName(row.to))}</strong>
      <small><time datetime="${new Date(row.movedAt).toISOString()}">${formatDateTime(row.movedAt)}</time> по Астане · ${escapeHtml(row.staffName || 'Сотрудник без имени')}</small>
    </li>`).join('')}</ol>${transfers.length === 50 ? '<small>Показаны последние 50 перемещений.</small>' : ''}`
      : '<p>У велосипеда пока нет перемещений.</p>';
  } catch (error) {
    if (!details.isConnected) return;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = error.message;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Повторить';
    retry.addEventListener('click', () => {
      details.querySelector('summary').focus({ preventScroll: true });
      void showBikeTransfers(details, bikeId);
    });
    panel.replaceChildren(status, retry);
  } finally { panel.removeAttribute('aria-busy'); }
}
