import { escapeHtml, icon } from './views.js';

const confirmationKey = 'velostation-email-confirmation';
const maxAge = 30 * 60_000;
export const resendDelay = 60_000;

export function getEmailConfirmation() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(confirmationKey));
    const now = Date.now();
    const validSent = stored?.lastSent === null || Number.isSafeInteger(stored?.lastSent) &&
      stored.createdAt <= stored.lastSent && stored.lastSent <= now;
    if (typeof stored?.email === 'string' && Number.isSafeInteger(stored.createdAt) &&
        stored.createdAt <= now && now - stored.createdAt < maxAge && validSent) return stored;
    clearEmailConfirmation();
  } catch { /* The sign-in form works without this tab's storage. */ }
  return null;
}

export function saveEmailConfirmation(email, { sent, previous } = {}) {
  const now = Date.now();
  try {
    sessionStorage.setItem(confirmationKey, JSON.stringify({ email, createdAt: previous?.createdAt ?? now, lastSent: sent ? now : null }));
  } catch { /* Use the original email link when the browser blocks session storage. */ }
}

export function clearEmailConfirmation() {
  try { sessionStorage.removeItem(confirmationKey); } catch { /* No stored address needs cleanup. */ }
}

export function emailConfirmationView({ next, pending, notice }) {
  const suffix = next ? '?' + new URLSearchParams({ next }) : '';
  return `<section class="container page auth-page email-confirm-page">
    <div class="card email-confirm-card"><header><span class="feature-icon">${icon('mail')}</span>
      <h1 tabindex="-1">Подтвердите почту</h1>
      ${pending ? `<p>Откройте ссылку из письма для <strong>${escapeHtml(pending.email)}</strong>. Если письма нет, проверьте спам.</p>`
        : '<p>Откройте ссылку из письма, затем войдите в аккаунт.</p>'}
    </header>
    <div class="email-confirm-body">
      ${next ? '<p>После входа мы вернём вас к выбранному действию.</p>' : ''}
      ${notice ? `<p class="auth-notice" data-email-confirm-notice tabindex="-1" role="status">${escapeHtml(notice)}</p>` : ''}
      <a class="button button-dark" href="/auth/login${escapeHtml(suffix)}">${icon('arrow')} К входу</a>
      ${pending ? `<form data-action="resendSignup" data-confirm-sent="${pending.lastSent ?? ''}" class="form-grid">
        <button type="submit" class="button button-outline" aria-describedby="email-confirm-delay">${icon('refresh')} Отправить письмо ещё раз</button>
        <p id="email-confirm-delay"></p><p class="form-message" role="status" tabindex="-1"></p>
      </form>` : ''}
      <a class="email-confirm-edit" href="/auth/register${escapeHtml(suffix)}">Указать другой адрес</a>
    </div></div>
  </section>`;
}

export function mountEmailConfirmation(root) {
  const form = root.querySelector('[data-confirm-sent]');
  if (!form) return;
  const button = form.querySelector('button');
  const wait = form.querySelector('#email-confirm-delay');
  const earliest = Number(form.dataset.confirmSent) + resendDelay;
  let timer;
  function tick() {
    clearTimeout(timer);
    const remaining = Math.max(0, Math.ceil((earliest - Date.now()) / 1000));
    button.setAttribute('aria-disabled', String(remaining > 0));
    wait.textContent = remaining ? 'Повторная отправка через ' + remaining + ' с' : '';
    if (remaining && !document.hidden) timer = setTimeout(tick, 1000);
  }
  form.addEventListener('submit', event => {
    if (Date.now() >= earliest) return;
    event.preventDefault();
    event.stopPropagation();
  });
  document.addEventListener('visibilitychange', tick);
  tick();
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', tick);
  };
}
