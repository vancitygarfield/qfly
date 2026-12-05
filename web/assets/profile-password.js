import { escapeHtml, icon } from './views.js';

export function profilePassword(user, notice) {
  const input = (name, label, autocomplete, hint = '') =>
    `<label>${label}<input name="${name}" type="password" autocomplete="${autocomplete}" minlength="8" maxlength="128" ${hint} required></label>`;
  return `<section class="card profile-security" aria-labelledby="profile-security-title">
    <span class="feature-icon">${icon('lock')}</span>
    <div><h2 id="profile-security-title">Пароль</h2><p>Измените пароль, которым входите в аккаунт.</p></div>
    <button type="button" class="button button-outline" data-password-open aria-haspopup="dialog" aria-controls="profile-password-dialog">Изменить пароль</button>
    ${notice ? `<p class="profile-saved" tabindex="-1" role="status" data-password-notice>${icon('check')} ${escapeHtml(notice)}</p>` : ''}
  </section>
  <dialog class="rental-dialog profile-password-dialog" id="profile-password-dialog" aria-labelledby="password-title">
    <header><span class="feature-icon">${icon('lock')}</span><h2 id="password-title">Изменение пароля</h2></header>
    <form class="form-grid" data-action="changePassword">
      <input type="hidden" name="username" value="${escapeHtml(user.email)}" autocomplete="username">
      ${input('currentPassword', 'Текущий пароль', 'current-password', 'autofocus')}
      ${input('newPassword', 'Новый пароль', 'new-password', 'aria-describedby="password-length"')}
      <p class="password-hint" id="password-length">От 8 до 128 символов.</p>
      ${input('confirmPassword', 'Повторите новый пароль', 'new-password')}
      <label class="password-visibility"><input type="checkbox" data-password-visibility> Показать пароли</label>
      <p class="form-message" role="status" tabindex="-1"></p>
      <div class="password-actions">
        <button type="button" class="button button-outline" data-password-close>Отмена</button>
        <button type="submit" class="button button-dark">Сохранить пароль</button>
      </div>
    </form>
  </dialog>`;
}

export function mountProfilePassword(main) {
  const dialog = main.querySelector('.profile-password-dialog');
  if (!dialog) return;
  const open = main.querySelector('[data-password-open]');
  const form = dialog.querySelector('form');
  const fields = form.querySelectorAll('input[type="password"]');
  const visibility = form.querySelector('[data-password-visibility]');
  const message = form.querySelector('.form-message');

  open.addEventListener('click', () => {
    main.querySelector('[data-password-notice]')?.remove();
    open.focus({ preventScroll: true });
    dialog.showModal();
  });
  dialog.querySelector('[data-password-close]').addEventListener('click', () => {
    if (!form.dataset.busy) dialog.close();
  });
  dialog.addEventListener('cancel', event => {
    if (form.dataset.busy) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    form.reset();
    for (const field of fields) field.type = 'password';
    message.textContent = '';
  });
  visibility.addEventListener('change', () => {
    for (const field of fields) field.type = visibility.checked ? 'text' : 'password';
  });
}
