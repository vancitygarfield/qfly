import { formatDateTime, formatTripDistance, hasTripDistance } from './rentals.js';
import { mileageNoteLimit } from './mileage-correction.js';
import { escapeHtml, icon } from './views.js';

const labelDistance = meters => hasTripDistance(meters) ? formatTripDistance(meters) : 'Не записан';
function correctionTime(at) {
  const time = new Date(at);
  return `<time datetime="${time.toISOString()}">${formatDateTime(at)}:${String(time.getUTCSeconds()).padStart(2, '0')}</time> по Астане`;
}

export function staffMileageView(booking, history) {
  const meters = history?.supported ? history.distanceMeters : booking.distanceMeters;
  const corrections = history?.corrections ?? [];
  const input = hasTripDistance(meters) ? String(meters / 1000).replace('.', ',') : '';
  return `<section class="handover-distance" aria-label="Пробег поездки">
    <p class="handover-mileage">${icon('route')} Пробег <strong>${labelDistance(meters)}</strong></p>
    ${history?.supported ? `<details class="mileage-edit">
      <summary>${icon('tool')} Исправить пробег <i class="history-chevron" aria-hidden="true"></i></summary>
      <form data-action="correctMileage" class="form-grid mileage-form">
        <input type="hidden" name="id" value="${escapeHtml(booking.id)}">
        <input type="hidden" name="expected" value="${escapeHtml(corrections[0]?.id)}">
        <label>Новый пробег, км
          <input name="distanceKm" value="${input}" inputmode="decimal" autocomplete="off" placeholder="Например, 4,5">
          <small>Оставьте поле пустым, чтобы убрать значение.</small></label>
        <label>Причина исправления
          <textarea name="reason" required rows="2" maxlength="${mileageNoteLimit}" placeholder="Например, уточнили по одометру"></textarea></label>
        <div class="record-actions">
          <button type="submit" class="button button-dark">Сохранить пробег</button>
          <button type="button" class="button button-outline mileage-refresh" data-retry>Обновить данные</button>
        </div>
        <p class="form-message" role="status" tabindex="-1"></p>
      </form>
    </details>` : history?.error ? `<div class="mileage-unavailable">
      <p>Не удалось загрузить исправления пробега.</p>
      <button type="button" class="button button-outline" data-retry>Проверить ещё раз</button></div>` : ''}
    ${corrections.length ? `<section class="mileage-audit" aria-labelledby="mileage-audit-title">
      <h3 id="mileage-audit-title">История исправлений</h3>
      <ol>${corrections.map(row => `<li>
        <div><strong>${labelDistance(row.previousMeters)} → ${labelDistance(row.meters)}</strong>
          <small>${correctionTime(row.changedAt)} · ${escapeHtml(row.staffName || 'Сотрудник без имени')}</small></div>
        <p>${escapeHtml(row.reason)}</p>
      </li>`).join('')}</ol>
      ${corrections.length === 50 ? '<small>Показаны последние 50 исправлений.</small>' : ''}
    </section>` : ''}
  </section>`;
}
