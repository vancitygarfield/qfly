const key = 'velostation-theme';
const colors = { dark: '#11221a', light: '#f3f6ef' };
const html = document.documentElement;
const meta = document.querySelector('meta[name="theme-color"]');

export function mountTheme(root) {
  const button = root.querySelector('[data-theme-toggle]');
  if (!button) return;

  function apply(mode) {
    const dark = mode !== 'light';
    if (dark) html.dataset.theme = 'dark';
    else delete html.dataset.theme;
    if (meta) meta.content = colors[dark ? 'dark' : 'light'];
    button.setAttribute('aria-pressed', String(dark));
  }

  button.addEventListener('click', () => {
    const mode = html.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(key, mode); } catch { /* Keep the selection for this page. */ }
    apply(mode);
  });
  const onStorage = event => { if (event.key === key || event.key == null) apply(event.newValue); };
  window.addEventListener('storage', onStorage);
  apply(html.dataset.theme ?? 'light');
  return () => window.removeEventListener('storage', onStorage);
}
