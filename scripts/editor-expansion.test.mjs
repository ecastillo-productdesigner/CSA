import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorExpansion } from '../dist/editor-expansion.js';

class Events {
  listeners = new Map();
  addEventListener(type, callback, capture = false) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push({ callback, capture: Boolean(capture) });
  }
  removeEventListener(type, callback, capture = false) {
    this.listeners.set(type, (this.listeners.get(type) || []).filter(entry => entry.callback !== callback || entry.capture !== Boolean(capture)));
  }
  emit(type, fields = {}) {
    const event = {
      type, target: this, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
      ...fields,
    };
    const listeners = this.listeners.get(type) || [];
    for (const capture of [true, false]) {
      if (event.stopped) break;
      for (const entry of listeners.filter(entry => entry.capture === capture)) entry.callback(event);
    }
    return event;
  }
}

class Element extends Events {
  constructor(document, name = 'element') {
    super();
    Object.assign(this, { ownerDocument: document, name, hidden: false, inert: false, isConnected: true, children: [], attributes: new Map(), scrollTop: 0 });
    const classes = new Set();
    this.classList = {
      add: name => classes.add(name),
      contains: name => classes.has(name),
      toggle: (name, present) => { if (present) classes.add(name); else classes.delete(name); },
    };
  }
  appendChild(element) { this.children.push(element); element.parentElement = this; return element; }
  contains(element) { return element === this || this.children.some(child => child.contains(element)); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  querySelector(selector) {
    return selector === '.material-symbols-outlined'
      ? this.children.find(child => child.classList.contains('material-symbols-outlined')) || null : null;
  }
  closest() {
    for (let node = this; node; node = node.parentElement) {
      if (node.hidden || node.inert || node.getAttribute('aria-hidden') === 'true') return node;
    }
    return null;
  }
  getClientRects() { return this.noLayout ? [] : [{}]; }
  focus(options) { this.ownerDocument.activeElement = this; this.lastFocusOptions = options; }
}

function fixture({ mobile = false, hidden = false, onBeforeExpand } = {}) {
  const document = new Events();
  document.defaultView = {};
  document.body = new Element(document, 'body');
  document.createElement = () => new Element(document);
  document.activeElement = null;
  document.surfaces = [];
  document.dialog = null;
  document.querySelector = selector => selector === 'dialog[open]' ? document.dialog : null;
  document.querySelectorAll = () => document.surfaces;
  const workspace = document.body.appendChild(new Element(document, 'workspace'));
  const canvas = workspace.appendChild(new Element(document, 'canvas'));
  canvas.id = 'editor-canvas';
  const editor = canvas.appendChild(new Element(document, 'editor'));
  editor.hidden = hidden;
  editor.content = { headline: 'Original title', body: 'Unsaved article text', selection: { start: 10, end: 14 } };
  editor.scrollTop = 240;
  const trigger = editor.appendChild(new Element(document, 'trigger'));
  const left = document.body.appendChild(new Element(document, 'left sidebar'));
  left.dataset = { expanded: 'true', activePanel: 'sources' };
  left.scrollTop = 75;
  const leftInput = left.appendChild(new Element(document, 'left input'));
  const right = workspace.appendChild(new Element(document, 'right rail'));
  right.dataset = { collapsed: 'false' };
  right.inert = true;
  const query = new Events();
  query.matches = mobile;
  query.set = matches => { query.matches = matches; query.emit('change'); };
  let observer;
  class Observer {
    targets = [];
    constructor(callback) { this.callback = callback; observer = this; }
    observe(target, options) { this.targets.push({ target, options }); }
    disconnect() { this.disconnected = true; }
    notify() { if (!this.disconnected) this.callback(); }
  }
  const controller = createEditorExpansion({
    trigger, canvas, editor, workspace, occludedElements: [left, right, left],
    onBeforeExpand, mobileQuery: query, MutationObserverClass: Observer,
  });
  return { document, workspace, canvas, editor, trigger, icon: trigger.children[0], left, leftInput, right, query, observer, controller };
}

test('click toggles expansion and restores each rail without touching draft, scroll, or drawer state', () => {
  const state = fixture();
  const content = structuredClone(state.editor.content);
  state.trigger.emit('click');
  assert.equal(state.controller.expanded, true);
  assert.equal(state.document.body.classList.contains('editor-expanded'), true);
  assert.equal(state.left.inert, true);
  assert.equal(state.right.inert, true);
  assert.equal(state.trigger.getAttribute('aria-pressed'), 'true');
  assert.equal(state.trigger.getAttribute('aria-label'), 'Restore editor');
  assert.equal(state.trigger.title, 'Restore editor');
  assert.equal(state.trigger.getAttribute('aria-controls'), 'editor-canvas');
  assert.equal(state.icon.textContent, 'fullscreen_exit');
  state.trigger.emit('click');
  assert.equal(state.controller.expanded, false);
  assert.equal(state.document.body.classList.contains('editor-expanded'), false);
  assert.equal(state.left.inert, false);
  assert.equal(state.right.inert, true);
  assert.equal(state.icon.textContent, 'expand_content');
  assert.equal(state.trigger.getAttribute('aria-pressed'), 'false');
  assert.equal(state.trigger.getAttribute('aria-label'), 'Expand editor');
  assert.equal(state.document.activeElement, state.trigger);
  assert.deepEqual(state.trigger.lastFocusOptions, { preventScroll: true });
  assert.deepEqual(state.left.dataset, { expanded: 'true', activePanel: 'sources' });
  assert.deepEqual(state.right.dataset, { collapsed: 'false' });
  assert.deepEqual(state.editor.content, content);
  assert.equal(state.editor.scrollTop, 240);
  assert.equal(state.left.scrollTop, 75);
});

test('programmatic entry moves focus out of an occluded rail and repeated entry preserves the first inert snapshot', () => {
  let calls = 0;
  const state = fixture({ onBeforeExpand() { calls++; assert.equal(state.left.inert, false); } });
  state.document.activeElement = state.leftInput;
  state.controller.setExpanded(true);
  assert.equal(state.document.activeElement, state.trigger);
  state.controller.setExpanded(true);
  assert.equal(calls, 1);
  state.controller.setExpanded(false);
  assert.equal(state.left.inert, false);
  assert.equal(state.right.inert, true);
});

test('Escape exits before navigation can collapse the preserved drawer', () => {
  const state = fixture();
  let navigationCalls = 0;
  // Simulate navigation registering its ordinary document handler before initialization.
  state.document.listeners.get('keydown').unshift({ capture: false, callback: () => { navigationCalls++; state.left.dataset.expanded = 'false'; } });
  state.controller.setExpanded(true);
  const event = state.document.emit('keydown', { key: 'Escape' });
  assert.equal(event.defaultPrevented, true);
  assert.equal(event.stopped, true);
  assert.equal(state.controller.expanded, false);
  assert.equal(navigationCalls, 0);
  assert.equal(state.left.dataset.expanded, 'true');
  assert.equal(state.document.activeElement, state.trigger);
});

test('Escape leaves dialogs, menus and popovers to their own close handler', () => {
  const state = fixture();
  state.controller.setExpanded(true);
  state.document.dialog = new Element(state.document, 'dialog');
  assert.equal(state.document.emit('keydown', { key: 'Escape' }).defaultPrevented, false);
  assert.equal(state.controller.expanded, true);
  state.document.dialog = null;
  const menu = new Element(state.document, 'open menu');
  state.document.surfaces = [menu];
  let closedMenu = false;
  state.document.addEventListener('keydown', event => {
    if (!menu.hidden) { menu.hidden = true; closedMenu = true; event.preventDefault(); }
  });
  state.document.emit('keydown', { key: 'Escape' });
  assert.equal(closedMenu, true);
  assert.equal(state.controller.expanded, true);
  state.document.emit('keydown', { key: 'Escape' });
  assert.equal(state.controller.expanded, false);
});

test('hidden or inert menu ancestors do not block restoration', () => {
  for (const hiddenBy of ['hidden', 'inert', 'aria-hidden', 'layout']) {
    const state = fixture();
    state.controller.setExpanded(true);
    const ancestor = new Element(state.document);
    const menu = ancestor.appendChild(new Element(state.document));
    if (hiddenBy === 'aria-hidden') ancestor.setAttribute('aria-hidden', 'true');
    else if (hiddenBy === 'layout') menu.noLayout = true;
    else ancestor[hiddenBy] = true;
    state.document.surfaces = [menu];
    state.document.emit('keydown', { key: 'Escape' });
    assert.equal(state.controller.expanded, false, hiddenBy);
  }
});

test('previously handled Escape and input-method composition do not change expansion', () => {
  const state = fixture();
  state.controller.setExpanded(true);
  state.document.emit('keydown', { key: 'Escape', defaultPrevented: true });
  state.document.emit('keydown', { key: 'Escape', isComposing: true });
  state.document.emit('keydown', { key: 'Enter' });
  assert.equal(state.controller.expanded, true);
});

test('entering mobile restores the rails, hides the control, and does not re-expand on desktop', () => {
  const state = fixture();
  state.controller.setExpanded(true);
  state.document.activeElement = state.editor;
  state.query.set(true);
  assert.equal(state.controller.expanded, false);
  assert.equal(state.trigger.hidden, true);
  assert.equal(state.left.inert, false);
  assert.equal(state.right.inert, true);
  assert.equal(state.document.activeElement, state.editor);
  assert.equal(state.controller.setExpanded(true), false);
  state.query.set(false);
  assert.equal(state.trigger.hidden, false);
  assert.equal(state.controller.expanded, false);
});

test('closing the editor or leaving the workspace restores inert state without stealing focus', () => {
  for (const name of ['workspace', 'editor', 'canvas']) {
    const state = fixture();
    state.controller.setExpanded(true);
    const nextPageControl = new Element(state.document);
    state.document.activeElement = nextPageControl;
    state[name].hidden = true;
    state.observer.notify();
    assert.equal(state.controller.expanded, false, name);
    assert.equal(state.document.body.classList.contains('editor-expanded'), false, name);
    assert.equal(state.left.inert, false, name);
    assert.equal(state.trigger.hidden, true, name);
    assert.equal(state.document.activeElement, nextPageControl, name);
    state[name].hidden = false;
    state.observer.notify();
    assert.equal(state.trigger.hidden, false, name);
    assert.equal(state.controller.expanded, false, name);
  }
});

test('unavailable editors cannot expand, including when the preparation callback navigates away', () => {
  for (const options of [{ mobile: true }, { hidden: true }]) {
    let calls = 0;
    const state = fixture({ ...options, onBeforeExpand() { calls++; } });
    assert.equal(state.controller.setExpanded(true), false);
    assert.equal(state.trigger.hidden, true);
    assert.equal(calls, 0);
    assert.equal(state.left.inert, false);
  }
  const state = fixture({ onBeforeExpand() { state.editor.hidden = true; } });
  assert.equal(state.controller.setExpanded(true), false);
  assert.equal(state.trigger.hidden, true);
  assert.equal(state.left.inert, false);
});

test('destroy restores accessibility and removes listeners and observers', () => {
  const state = fixture();
  state.controller.setExpanded(true);
  state.controller.destroy();
  assert.equal(state.controller.expanded, false);
  assert.equal(state.left.inert, false);
  assert.equal(state.right.inert, true);
  assert.equal(state.observer.disconnected, true);
  assert.equal(state.document.listeners.get('keydown').length, 0);
  assert.equal(state.trigger.listeners.get('click').length, 0);
  assert.equal(state.query.listeners.get('change').length, 0);
  state.trigger.emit('click');
  state.query.set(true);
  state.controller.setExpanded(true);
  state.controller.destroy();
  assert.equal(state.document.body.classList.contains('editor-expanded'), false);
});
