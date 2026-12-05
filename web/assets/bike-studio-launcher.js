export function mountBikeStudioLauncher(main) {
  if (!main.querySelector('[data-bike-inspect], [data-bike-compare]')) return () => {};
  let studio;
  let loading = false;
  let feedback;

  async function open(event) {
    const trigger = event.target.closest('[data-bike-inspect], [data-bike-compare]');
    if (!trigger || loading) return;
    if (studio) { studio.open(trigger); return; }
    loading = true;
    trigger.setAttribute('aria-busy', 'true');
    feedback?.remove();
    try {
      const { createBikeStudio } = await import('./bike-studio.js');
      if (!trigger.isConnected || main.inert) return;
      studio = createBikeStudio(main);
      studio.open(trigger);
    } catch {
      if (!trigger.isConnected) return;
      feedback = document.createElement('p');
      feedback.className = 'studio-open-error';
      feedback.setAttribute('role', 'status');
      feedback.textContent = 'Не удалось загрузить обзор. Обновите страницу и попробуйте снова.';
      (trigger.closest('.bike-visual, .bike-heading-actions, .price-heading') ?? trigger).after(feedback);
    } finally {
      trigger.removeAttribute('aria-busy');
      loading = false;
    }
  }

  main.addEventListener('click', open);
  return () => { main.removeEventListener('click', open); studio?.dispose(); };
}
