import { escapeHtml, icon } from './views.js';

export function passwordRecoveryView({ setting = false, email, next, notice }) {
  const signIn = '/auth/login' + (next ? '?' + new URLSearchParams({ next }) : '');
  const title = setting ? 'Новый пароль' : 'Восстановить пароль';
  const copy = setting ? email ? 'Укажите новый пароль для аккаунта.' : 'Ссылка действует в браузере, где вы её запросили. Если она устарела, запросите новую.'
    : 'Укажите email вашего аккаунта.';
  let body;
  if (setting && email) {
    body = `<form data-action="saveRecoveredPassword" class="form-grid">
      <input name="username" type="text" autocomplete="username" value="${escapeHtml(email)}" hidden>
      <label>Новый пароль<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required aria-describedby="recovery-password-tip"></label>
      <p id="recovery-password-tip" class="password-hint">От 8 до 128 символов.</p>
      <label>Повторите пароль<input name="repeat" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label>
      <button class="button button-primary" type="submit">Сохранить пароль ${icon('check')}</button>
      <p class="form-message" tabindex="-1" role="status"></p>
    </form><form data-action="cancelPasswordRecovery" class="recovery-cancel">
      <button class="button button-outline" type="submit">Вернуться ко входу</button><p class="form-message" tabindex="-1" role="status"></p>
    </form>`;
  } else if (setting) {
    body = `<div class="recovery-actions"><a class="button button-primary" href="/auth/recover">Запросить ссылку</a>
      <a class="button button-outline" href="${escapeHtml(signIn)}">Ко входу</a></div>`;
  } else {
    body = `<form data-action="requestPasswordRecovery" class="form-grid">
      <label>Email<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
      <p class="password-hint">Откройте ссылку из письма в этом же браузере.</p>
      <button class="button button-primary" type="submit">Отправить ссылку ${icon('arrow')}</button>
      <p class="form-message" tabindex="-1" role="status"></p>
    </form><p class="auth-alternate"><a href="${escapeHtml(signIn)}">Ко входу</a></p>`;
  }
  return `<section class="container page auth-page">
    <header class="auth-heading"><h1>${title}</h1><p>${copy}</p></header>
    <div class="auth-layout"><div class="card form-card auth-form">
      ${notice ? `<p class="auth-notice" role="status" tabindex="-1" data-recovery-notice>${escapeHtml(notice)}</p>` : ''}${body}
    </div></div></section>`;
}
