import { breakpointQuery } from './design-system/runtime.js?v=20261026-drafting-card-size';

const transientSelector = [
  '[role="dialog"]', '[role="menu"]', '[role="listbox"]',
  '[data-workspace-dropdown]', '.editor-flyover', '.draft-sources-popover',
  '.output-card-menu', 'details[open]',
].join(', ');

/** Expand the draft workspace without changing either rail's saved panel state. */
export function createEditorExpansion({
  trigger, canvas, editor, workspace, occludedElements = [], onBeforeExpand,
  mobileQuery, MutationObserverClass,
}) {
  if (!trigger || !canvas || !editor || !workspace) {
    throw new TypeError('Editor expansion requires a trigger, canvas, editor, and workspace');
  }
  const document = trigger.ownerDocument;
  const view = document.defaultView || globalThis;
  const mobile = mobileQuery || view.matchMedia(breakpointQuery());
  const Observer = MutationObserverClass || view.MutationObserver;
  const sides = [...new Set(occludedElements.filter(Boolean))];
  const icon = trigger.querySelector('.material-symbols-outlined') || trigger.appendChild(document.createElement('span'));
  icon.classList.add('material-symbols-outlined');
  icon.setAttribute('aria-hidden', 'true');
  if (canvas.id) trigger.setAttribute('aria-controls', canvas.id);
  let expanded = false;
  let destroyed = false;
  let previousInert = [];

  function available() {
    return !mobile.matches && [workspace, editor, canvas].every(element => !element.hidden && element.isConnected !== false);
  }

  function render() {
    const label = expanded ? 'Restore editor' : 'Expand editor';
    trigger.setAttribute('aria-label', label);
    trigger.setAttribute('aria-pressed', String(expanded));
    trigger.title = label;
    icon.textContent = expanded ? 'fullscreen_exit' : 'expand_content';
  }

  function setExpanded(next, { restoreFocus = false } = {}) {
    if (destroyed) return expanded;
    next = Boolean(next) && available();
    if (next === expanded) return expanded;
    if (next) {
      onBeforeExpand?.();
      // Closing a transient surface can navigate away or otherwise hide the editor.
      if (!available() || destroyed) { syncAvailability(); return expanded; }
      previousInert = sides.map(element => ({ element, inert: element.inert }));
      if (sides.some(element => element.contains(document.activeElement))) trigger.focus({ preventScroll: true });
      for (const { element } of previousInert) element.inert = true;
    } else {
      for (const { element, inert } of previousInert) element.inert = inert;
      previousInert = [];
    }
    expanded = next;
    document.body.classList.toggle('editor-expanded', expanded);
    render();
    if (!expanded && restoreFocus && available()) trigger.focus({ preventScroll: true });
    return expanded;
  }

  function syncAvailability() {
    if (destroyed) return;
    if (!available()) setExpanded(false);
    trigger.hidden = !available();
  }

  function hasOpenSurface() {
    if (document.querySelector('dialog[open]')) return true;
    return [...document.querySelectorAll(transientSelector)].some(element =>
      !element.closest('[hidden], [inert], [aria-hidden="true"]') && element.getClientRects().length > 0);
  }

  function onClick() {
    setExpanded(!expanded, { restoreFocus: expanded });
  }

  function onKeydown(event) {
    if (!expanded || event.key !== 'Escape' || event.defaultPrevented || event.isComposing || hasOpenSurface()) return;
    // Handle the workspace before navigation's Escape listener can change a hidden rail.
    event.preventDefault();
    event.stopPropagation();
    setExpanded(false, { restoreFocus: true });
  }

  trigger.addEventListener('click', onClick);
  document.addEventListener('keydown', onKeydown, true);
  mobile.addEventListener('change', syncAvailability);
  const observer = Observer ? new Observer(syncAvailability) : null;
  for (const element of new Set([workspace, editor, canvas])) {
    observer?.observe(element, { attributes: true, attributeFilter: ['hidden'] });
  }
  render();
  syncAvailability();

  return {
    get expanded() { return expanded; },
    setExpanded,
    destroy() {
      if (destroyed) return;
      setExpanded(false);
      destroyed = true;
      trigger.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeydown, true);
      mobile.removeEventListener('change', syncAvailability);
      observer?.disconnect();
    },
  };
}
