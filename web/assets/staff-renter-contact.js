import { api } from './api.js';
import { escapeHtml, icon } from './views.js';

export function renterEmailAddress(value) {
  const email = typeof value === 'string' ? value.trim() : '';
  const href = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/u.test(email)
    ? 'mailto:' + encodeURIComponent(email).replace('%40', '@') : null;
  return { email, href };
}

export function renterContactPanel(id) {
  return `<details class="renter-contact" data-renter-contact="${escapeHtml(id)}">
    <summary>${icon('user')} <span>Контакт арендатора</span><i class="history-chevron" aria-hidden="true"></i></summary>
    <div class="renter-contact-result" data-contact-result aria-live="polite"></div>
    <p class="renter-contact-status" data-contact-status role="status"></p>
  </details>`;
}

export function mountStaffRenterContacts(root) {
  const requests = new WeakMap();

  async function load(panel) {
    const token = Symbol();
    requests.set(panel, token);
    const result = panel.querySelector('[data-contact-result]');
    const status = panel.querySelector('[data-contact-status]');
    const current = () => panel.isConnected && panel.open && requests.get(panel) === token;
    result.replaceChildren();
    status.textContent = 'Загружаем контакт…';
    try {
      const contact = await api.staffRiderContact(panel.dataset.renterContact);
      if (!current()) return;
      if (contact.riderName === undefined && contact.riderEmail === undefined) {
        status.textContent = 'Контакт арендатора недоступен.';
        return;
      }
      const { email, href } = renterEmailAddress(contact.riderEmail);
      result.innerHTML = `<div class="renter-contact-person">
        <strong>${escapeHtml(contact.riderName || 'Имя не указано')}</strong>
        ${href ? `<a href="${escapeHtml(href)}">${escapeHtml(email)}</a>` : `<span>${escapeHtml(email || 'Почта не указана')}</span>`}
        </div>${href ? `<button class="button button-outline" type="button" data-copy-renter="${escapeHtml(email)}">Скопировать почту</button>` : ''}`;
      status.textContent = '';
    } catch {
      if (!current()) return;
      status.textContent = 'Не удалось загрузить контакт.';
      result.innerHTML = `<button class="button button-outline" type="button" data-retry-renter>${icon('refresh')} Повторить</button>`;
    }
  }

  root.addEventListener('toggle', event => {
    const panel = event.target;
    if (!panel.matches('[data-renter-contact]')) return;
    if (panel.open) void load(panel);
    else {
      requests.delete(panel);
      panel.querySelector('[data-contact-result]').replaceChildren();
      panel.querySelector('[data-contact-status]').textContent = '';
    }
  }, true);

  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-retry-renter], [data-copy-renter]');
    if (!button) return;
    const panel = button.closest('[data-renter-contact]');
    if (button.hasAttribute('data-retry-renter')) {
      panel.querySelector('summary').focus({ preventScroll: true });
      void load(panel);
      return;
    }
    const status = panel.querySelector('[data-contact-status]');
    let message = 'Почта скопирована.';
    try {
      await navigator.clipboard.writeText(button.dataset.copyRenter);
    } catch {
      message = 'Выделите адрес, чтобы скопировать его вручную.';
    }
    if (button.isConnected && panel.open) status.textContent = message;
  });
}
