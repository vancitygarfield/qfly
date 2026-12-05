const editable = 'textarea, input:not([type]), input[type="text"], input[type="email"], input[type="password"], input[type="number"], input[type="tel"], input[type="url"], input[type="search"]';

export function keepDialogAboveKeyboard(root) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const touchScreen = window.matchMedia('(any-pointer: coarse)');
  let moved;
  let frame;

  function reset() {
    if (!moved) return;
    moved.removeAttribute('data-keyboard-inset');
    moved.style.removeProperty('--keyboard-space');
    moved.style.removeProperty('--keyboard-inset');
    moved = undefined;
  }

  function update() {
    frame = undefined;
    const field = document.activeElement;
    const dialog = field?.matches(editable) && !field.readOnly && !field.disabled
      ? field.closest('.rental-dialog[open]') : null;
    // During pinch zoom the visible viewport shrinks for a different reason.
    if (!dialog || !touchScreen.matches || Math.abs(viewport.scale - 1) > .05 || window.innerHeight - viewport.height < 100) {
      reset();
      return;
    }
    if (moved !== dialog) reset();
    moved = dialog;
    dialog.style.setProperty('--keyboard-space', Math.floor(viewport.height) + 'px');
    dialog.style.setProperty('--keyboard-inset', Math.max(0, Math.ceil(window.innerHeight - viewport.height - viewport.offsetTop)) + 'px');
    dialog.setAttribute('data-keyboard-inset', '');

    const fieldBox = field.getBoundingClientRect();
    const dialogBox = dialog.getBoundingClientRect();
    const margin = 12;
    if (fieldBox.bottom > dialogBox.bottom - margin) dialog.scrollTop += fieldBox.bottom - dialogBox.bottom + margin;
    else if (fieldBox.top < dialogBox.top + margin) dialog.scrollTop += fieldBox.top - dialogBox.top - margin;
  }

  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(update);
  }

  root.addEventListener('focusin', schedule);
  root.addEventListener('focusout', schedule);
  root.addEventListener('close', schedule, true);
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
}
