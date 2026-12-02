export function schemeNavigation(surface) {
  let scale = 1;
  let x = 0;
  let y = 0;
  const pointers = new Map();

  function redraw() {
    const maxX = surface.clientWidth * ((scale - 1) / 2 + .2);
    const maxY = surface.clientHeight * ((scale - 1) / 2 + .2);
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    surface.style.setProperty('--map-offset', `${x}px, ${y}px`);
    surface.style.setProperty('--map-scale', scale);
  }

  function zoom(factor, anchorX = 0, anchorY = 0) {
    const next = Math.max(1, Math.min(3, scale * factor));
    x = anchorX - (anchorX - x) * next / scale;
    y = anchorY - (anchorY - y) * next / scale;
    scale = next;
    redraw();
  }

  function zoomAt(factor, clientX, clientY) {
    const bounds = surface.getBoundingClientRect();
    zoom(factor, clientX - bounds.left - bounds.width / 2, clientY - bounds.top - bounds.height / 2);
  }

  function gesture() {
    const [first, second] = pointers.values();
    if (!second) return { x: first.x, y: first.y, distance: 0 };
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      distance: Math.hypot(first.x - second.x, first.y - second.y),
    };
  }

  surface.addEventListener('wheel', (event) => {
    if (!event.deltaY) return;
    event.preventDefault();
    zoomAt(event.deltaY < 0 ? 1.2 : 1 / 1.2, event.clientX, event.clientY);
  }, { passive: false });

  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointers.size >= 2 || event.target.closest('button')) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    surface.setPointerCapture(event.pointerId);
  });

  surface.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const previous = gesture();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const next = gesture();
    x += next.x - previous.x;
    y += next.y - previous.y;
    if (next.distance && previous.distance) zoomAt(next.distance / previous.distance, next.x, next.y);
    else redraw();
  });

  for (const eventType of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface.addEventListener(eventType, (event) => pointers.delete(event.pointerId));
  }

  return (direction) => zoom(1.25 ** direction);
}
