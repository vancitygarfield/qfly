export function trackNavigationViewport(root) {
  const history = window.history;
  const positions = new Map();
  let serial = 0;
  let entry = identifyEntry();
  let pending = false;
  let waiting;

  function identifyEntry() {
    const key = history.state?.velostationEntry;
    if (key) return key;
    const id = performance.timeOrigin.toString(36) + '-' + ++serial;
    history.replaceState({ ...history.state, velostationEntry: id }, '');
    return id;
  }

  function linksTo(path) {
    return Array.from(root.querySelectorAll('a[href]')).filter(link => link.getAttribute('href') === path);
  }

  function parentsOf(link) {
    const parents = [];
    for (let node = link.parentElement; node && node !== root; node = node.parentElement) parents.push(node);
    return parents;
  }

  function remember(link) {
    if (pending) return;
    const position = positions.get(entry) ?? {};
    position.y = window.scrollY;
    if (link) {
      const path = link.getAttribute('href');
      const containers = parentsOf(link).map(node => [node.scrollLeft, node.scrollTop]);
      position.link = { path, id: link.id, index: linksTo(path).indexOf(link), containers };
    }
    positions.set(entry, position);
  }

  function start(restore = false) {
    stopWaiting();
    entry = identifyEntry();
    pending = { position: restore && positions.get(entry) };
  }

  function stopWaiting() {
    waiting?.disconnect();
    waiting = undefined;
  }

  function restoreLink(main, saved) {
    if (!saved) return;
    const identified = saved.id ? main.querySelector('#' + CSS.escape(saved.id)) : null;
    const anchor = identified ?? linksTo(saved.path)[saved.index];
    if (!anchor) return;
    function focus() {
      if (!anchor.isConnected || !anchor.hasAttribute('href') || !anchor.getClientRects().length) return false;
      stopWaiting();
      parentsOf(anchor).forEach((node, index) => {
        const savedPosition = saved.containers[index];
        if (savedPosition && (savedPosition[0] || savedPosition[1])) {
          node.scrollTo({ left: savedPosition[0], top: savedPosition[1], behavior: 'instant' });
        }
      });
      anchor.focus({ preventScroll: true });
      return true;
    }
    // A station action may be enabled after the stock request completes.
    if (!focus() && saved.id) {
      waiting = new MutationObserver(focus);
      waiting.observe(anchor, { attributes: true, attributeFilter: ['href', 'hidden'] });
    }
  }

  function complete(main) {
    stopWaiting();
    if (!pending) return;
    const transition = pending;
    requestAnimationFrame(() => {
      if (transition !== pending || !main.isConnected) return;
      pending = false;
      const position = transition.position;
      // Rental and staff views can explicitly focus a restored record.
      if (position && !main.contains(document.activeElement)) {
        window.scrollTo({ top: position.y, behavior: 'instant' });
        restoreLink(main, position.link);
      }
      remember();
    });
  }

  for (const event of ['focusin', 'pointerdown', 'keydown']) root.addEventListener(event, stopWaiting, true);
  window.addEventListener('scroll', () => remember(), { passive: true });
  return { remember, start, complete };
}
