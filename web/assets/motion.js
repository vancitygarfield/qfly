const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const feedbackAnimations = new WeakMap();
const easing = 'cubic-bezier(.22, .8, .25, 1)';

export const motionAllowed = () => !reducedMotion.matches;

export function animateUpdate(element) {
  feedbackAnimations.get(element)?.cancel();
  if (!motionAllowed()) return;
  const animation = element.animate([
    { opacity: .58, transform: 'translateY(5px)' },
    { opacity: 1, transform: 'translateY(0)' },
  ], { duration: 220, easing });
  feedbackAnimations.set(element, animation);
}

export function mountScrollReveal(root) {
  if (!motionAllowed() || typeof IntersectionObserver !== 'function') return () => {};
  const pending = new Set(Array.from(root.querySelectorAll('[data-scroll-reveal]'))
    .filter((element) => element.getBoundingClientRect().top >= window.innerHeight));
  if (pending.size === 0) return () => {};

  const observer = new IntersectionObserver((entries) => {
    let index = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !pending.has(target)) continue;
      show(target);
      if (motionAllowed()) {
        target.animate([
          { opacity: 0, transform: 'translateY(14px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 380, delay: Math.min(index++, 2) * 55, easing, fill: 'backwards' });
      }
    }
  }, { threshold: .08 });

  function show(element) {
    observer.unobserve(element);
    pending.delete(element);
    element.classList.remove('scroll-reveal-pending');
  }

  function showFocused(event) {
    const element = event.target.closest('[data-scroll-reveal]');
    if (pending.has(element)) show(element);
  }

  for (const element of pending) {
    element.classList.add('scroll-reveal-pending');
    observer.observe(element);
  }
  root.addEventListener('focusin', showFocused);
  return () => {
    observer.disconnect();
    root.removeEventListener('focusin', showFocused);
  };
}
