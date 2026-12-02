import { brand } from './rentals.js';

export function mountAchievementSharing(root) {
  const history = root.querySelector('[data-achievement-history]');
  if (!history) return;
  let sharing = false;
  history.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-share-award]');
    if (!button || sharing) return;
    const row = button.closest('.achievement-history-row');
    const status = row.querySelector('[data-share-status]');
    const manual = row.querySelector('[data-share-manual]');
    const field = manual.querySelector('textarea');
    const award = button.dataset.shareAward;
    const text = `Моё достижение «${award}» в велопрокате «${brand}»! 🚲`;

    function revealText(select = false) {
      if (!row.isConnected) return;
      manual.hidden = false;
      field.value = text;
      if (select) {
        field.focus();
        field.select();
      }
    }

    sharing = true;
    status.textContent = '';
    manual.hidden = true;
    try {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: brand + ' · ' + award, text });
          return;
        } catch (error) {
          // AbortError also covers devices with no available share targets.
          if (error?.name === 'AbortError') {
            revealText();
            return;
          }
        }
      }
      if (!row.isConnected) return;
      try {
        await navigator.clipboard.writeText(text);
        status.textContent = 'Текст скопирован';
      } catch {
        revealText(true);
      }
    } finally {
      sharing = false;
    }
  });
}
