const displayMode = matchMedia('(display-mode: standalone)');
const appleHomeScreen = typeof navigator.standalone === 'boolean';
const changeEvent = 'velostation:install-change';
let availablePrompt;
let installed = displayMode.matches || navigator.standalone === true;

function changed() { window.dispatchEvent(new Event(changeEvent)); }

window.addEventListener('beforeinstallprompt', event => {
  if (typeof event.prompt !== 'function') return;
  event.preventDefault();
  availablePrompt = event;
  changed();
});
window.addEventListener('appinstalled', () => { installed = true; availablePrompt = undefined; changed(); });
displayMode.addEventListener('change', () => { if (displayMode.matches) installed = true; changed(); });

export function mountAppInstall(root) {
  const button = root.querySelector('[data-app-install]');
  if (!button) return;
  const dialog = root.querySelector('[data-install-guide]');
  const directions = dialog.querySelector('[data-install-directions]');
  let pending = false;

  function sync() {
    const hide = installed || (!availablePrompt && !appleHomeScreen);
    button.hidden = hide && !pending;
    if (installed && dialog.open) dialog.close();
    if (button.hidden && document.activeElement === button) root.querySelector('.footer a:not(.wordmark)')?.focus({ preventScroll: true });
  }

  function guide() {
    directions.textContent = appleHomeScreen
      ? 'В меню «Поделиться» выберите «На экран Домой», затем нажмите «Добавить».'
      : 'Если в меню браузера есть «Установить приложение», воспользуйтесь этой командой.';
    dialog.showModal();
  }

  button.addEventListener('click', async () => {
    if (pending || installed) return;
    if (!availablePrompt) { guide(); return; }
    const prompt = availablePrompt;
    availablePrompt = undefined;
    pending = true;
    button.setAttribute('aria-disabled', 'true');
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice?.outcome === 'accepted') installed = true;
    } catch {
      if (dialog.isConnected) guide();
    } finally {
      pending = false;
      button.removeAttribute('aria-disabled');
      changed();
    }
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  window.addEventListener(changeEvent, sync);
  sync();
  return () => {
    window.removeEventListener(changeEvent, sync);
    if (dialog.open) dialog.close();
  };
}
