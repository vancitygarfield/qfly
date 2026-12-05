import { brand } from './rentals.js';
import { shareOrCopy } from './sharing.js';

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

    sharing = true;
    status.textContent = '';
    manual.hidden = true;
    try {
      const result = await shareOrCopy({ title: brand + ' · ' + award, text }, text);
      if (!row.isConnected) return;
      if (result === 'copied') status.textContent = 'Текст скопирован';
      if (result === 'manual' || result === 'cancelled') {
        manual.hidden = false;
        field.value = text;
        if (result === 'manual') {
          field.focus();
          field.select();
        }
      }
    } finally {
      sharing = false;
    }
  });
}
