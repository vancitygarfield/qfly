export function schemeNavigation(surface, onMove, onDrag) {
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
    onMove?.();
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

  function centerOn(bounds, point) {
    x += (bounds.left + bounds.right - point.left - point.right) / 2;
    y += (bounds.top + bounds.bottom - point.top - point.bottom) / 2;
    redraw();
  }

  function reset() {
    scale = 1;
    x = 0;
    y = 0;
    redraw();
  }

  surface.addEventListener('wheel', (event) => {
    if (!event.deltaY) return;
    event.preventDefault();
    zoomAt(event.deltaY < 0 ? 1.2 : 1 / 1.2, event.clientX, event.clientY);
  }, { passive: false });

  const arrowOffsets = { ArrowLeft: [56, 0], ArrowRight: [-56, 0], ArrowUp: [0, 56], ArrowDown: [0, -56] };
  surface.addEventListener('keydown', event => {
    if (event.target !== surface || event.altKey || event.ctrlKey || event.metaKey) return;
    const offset = Object.hasOwn(arrowOffsets, event.key) && arrowOffsets[event.key];
    if (offset) {
      x += offset[0];
      y += offset[1];
      onDrag?.();
      redraw();
    } else if (event.key === '+' || event.key === '=') zoom(1.25);
    else if (event.key === '-') zoom(1 / 1.25);
    else if (event.key === 'Home') { onDrag?.(); reset(); }
    else return;
    event.preventDefault();
  });

  surface.addEventListener('pointerdown', (event) => {
    const onButton = Boolean(event.target.closest('button'));
    if (event.button !== 0 || pointers.size >= 2 || onButton && event.pointerType !== 'touch') return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, onButton });
    if (pointers.size === 2) {
      for (const id of pointers.keys()) surface.setPointerCapture(id);
    } else if (!onButton) surface.setPointerCapture(event.pointerId);
  });

  surface.addEventListener('pointermove', (event) => {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    if (pointer.onButton && !surface.hasPointerCapture(event.pointerId)) {
      // Keep a tap on the marker, but give a touch drag to the map.
      if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6) return;
      surface.setPointerCapture(event.pointerId);
    }
    const previous = gesture();
    pointers.set(event.pointerId, { ...pointer, x: event.clientX, y: event.clientY });
    const next = gesture();
    const dx = next.x - previous.x;
    const dy = next.y - previous.y;
    x += dx;
    y += dy;
    if (dx || dy) onDrag?.();
    if (next.distance && previous.distance) zoomAt(next.distance / previous.distance, next.x, next.y);
    else redraw();
  });

  for (const eventType of ['pointerup', 'pointercancel']) {
    surface.addEventListener(eventType, (event) => pointers.delete(event.pointerId));
  }
  surface.addEventListener('lostpointercapture', (event) => {
    if (event.target === surface) pointers.delete(event.pointerId);
  });

  return {
    zoom: direction => zoom(1.25 ** direction),
    reset,
    center(pin) { centerOn(surface.getBoundingClientRect(), pin.getBoundingClientRect()); },
    reveal(pin) {
      const region = surface.getBoundingClientRect();
      const point = pin.getBoundingClientRect();
      if (point.left >= region.left && point.right <= region.right && point.top >= region.top && point.bottom <= region.bottom) return;
      centerOn(region, point);
    },
  };
}
