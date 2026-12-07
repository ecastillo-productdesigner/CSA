import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeDemoAccess } from '../dist/demo-access-controller.js';

// Read the configured verifier for the crypto stub; never duplicate credentials.
const controller = await readFile(new URL('../dist/demo-access-controller.js', import.meta.url), 'utf8');
const configuredVerifier = controller.match(/const passwordDigest = '([a-f0-9]+)'/)[1];
const sessionKey = 'csa.demo-access.v1';
const tick = () => new Promise(resolve => setImmediate(resolve));

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness(t, { designSystem = false, accepted = false, remembered = false, storageDenied = false, hash = '' } = {}) {
  const listeners = new Map();
  const elements = new Map();
  const document = {
    activeElement: null,
    querySelector: selector => elements.get(selector) || null,
    getElementById: id => elements.get('#' + id) || null,
    addEventListener: (type, handler) => listeners.set(type, handler),
  };
  function element(selector, properties = {}) {
    const events = new Map(), attributes = new Map();
    const node = {
      hidden: false, inert: false, disabled: false, value: '', textContent: '', type: 'password',
      focused: 0, selected: 0, scrolled: 0,
      addEventListener: (type, handler) => events.set(type, handler),
      setAttribute: (name, value) => attributes.set(name, value),
      getAttribute: name => attributes.get(name) ?? null,
      removeAttribute: name => attributes.delete(name),
      focus() { this.focused++; document.activeElement = this; },
      select() { this.selected++; },
      scrollIntoView() { this.scrolled++; },
      emit(type, event = {}) { return events.get(type)?.({ preventDefault() {}, ...event }); },
      ...properties,
    };
    elements.set(selector, node);
    return node;
  }
  const gate = element('#demo-access');
  const contentSelector = designSystem ? '#design-system-app' : '#workspace-app';
  const focusSelector = designSystem ? '#design-system-main' : '#main';
  const content = element(contentSelector, { hidden: true, inert: true });
  const focus = element(focusSelector);
  const form = element('#demo-access-form');
  const password = element('#demo-password', { value: 'test input' });
  const visibility = element('#demo-password-visibility', { textContent: 'Show' });
  const submitLabel = designSystem ? 'Open Design System' : 'Open Workspace';
  const submit = element('#demo-access-submit', { textContent: submitLabel });
  const error = element('#demo-password-error', { hidden: true });
  const values = new Map(remembered ? [[sessionKey, configuredVerifier]] : []);
  let reloads = 0, digests = 0;
  const globals = {
    document,
    window: { location: { hash, reload() { reloads++; } } },
    sessionStorage: {
      getItem(key) { if (storageDenied) throw Error('Storage unavailable'); return values.get(key) ?? null; },
      setItem(key, value) { if (storageDenied) throw Error('Storage unavailable'); values.set(key, value); },
      removeItem(key) { if (storageDenied) throw Error('Storage unavailable'); values.delete(key); },
    },
    crypto: { subtle: { async digest() {
      digests++;
      return accepted ? Uint8Array.from(Buffer.from(configuredVerifier, 'hex')).buffer : new Uint8Array(32).buffer;
    } } },
  };
  const originals = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return {
    gate, content, focus, form, password, visibility, submit, error, values, element, submitLabel,
    options: { contentSelector, focusSelector, restoreFragment: designSystem, openError: `Unable to open ${designSystem ? 'design system' : 'workspace'}` },
    sessionEnd: detail => listeners.get('csa:end-demo-session')({ detail }),
    get digests() { return digests; }, get reloads() { return reloads; },
  };
}

test('incorrect credentials keep content hidden and report an accessible recoverable error', async t => {
  const h = harness(t);
  let loads = 0;
  initializeDemoAccess({ loadPage: async () => { loads++; } });
  await h.form.emit('submit');
  assert.equal(loads, 0);
  assert.equal(h.content.hidden, true);
  assert.equal(h.content.inert, true);
  assert.equal(h.gate.hidden, false);
  assert.equal(h.error.hidden, false);
  assert.match(h.error.textContent, /password isn’t correct/);
  assert.equal(h.password.getAttribute('aria-invalid'), 'true');
  assert.equal(h.password.focused, 1);
  assert.equal(h.password.selected, 1);
  assert.equal(h.submit.disabled, false);
  assert.equal(h.submit.textContent, h.submitLabel);
  assert.equal(h.values.has(sessionKey), false);
  h.password.emit('input');
  assert.equal(h.error.hidden, true);
  assert.equal(h.password.getAttribute('aria-invalid'), null);
});

for (const designSystem of [false, true]) {
  test(`${designSystem ? 'design system' : 'workspace'} waits for loading before revealing content and restoring its own controls`, async t => {
    const h = harness(t, { accepted: true, designSystem });
    const loading = deferred();
    let loads = 0;
    initializeDemoAccess({ ...h.options, loadPage: () => { loads++; return loading.promise; } });
    h.visibility.emit('click');
    assert.equal(h.password.type, 'text');
    assert.equal(h.visibility.getAttribute('aria-pressed'), 'true');
    const opening = h.form.emit('submit');
    await tick();
    assert.equal(h.submit.disabled, true);
    assert.equal(h.submit.textContent, 'Opening…');
    assert.equal(h.content.hidden, true);
    assert.equal(h.content.inert, true);
    assert.equal(h.gate.hidden, false);
    assert.equal(h.values.has(sessionKey), false);
    await h.form.emit('submit');
    assert.equal(loads, 1, 'Repeated submits must not initialize the page twice');
    loading.resolve();
    await opening;
    assert.equal(h.content.hidden, false);
    assert.equal(h.content.inert, false);
    assert.equal(h.gate.hidden, true);
    assert.equal(h.password.value, '');
    assert.equal(h.password.type, 'password');
    assert.equal(h.visibility.textContent, 'Show');
    assert.equal(h.visibility.getAttribute('aria-pressed'), 'false');
    assert.equal(h.focus.focused, 1);
    assert.equal(h.submit.disabled, false);
    assert.equal(h.submit.textContent, h.submitLabel);
    assert.equal(h.values.has(sessionKey), true);
  });
}

test('a page initialization failure leaves the gate in place and does not remember access', async t => {
  const h = harness(t, { designSystem: true, accepted: true });
  initializeDemoAccess({ ...h.options, loadPage: async () => { throw Error('Module unavailable'); } });
  await h.form.emit('submit');
  assert.equal(h.content.hidden, true);
  assert.equal(h.content.inert, true);
  assert.equal(h.gate.hidden, false);
  assert.equal(h.error.textContent, h.options.openError);
  assert.equal(h.error.hidden, false);
  assert.equal(h.values.has(sessionKey), false);
  assert.equal(h.submit.textContent, 'Open Design System');
  assert.equal(h.submit.disabled, false);
});

test('remembered same-tab access opens the DS and restores its section link without hashing a password', async t => {
  const h = harness(t, { designSystem: true, remembered: true, hash: '#type%20sample' });
  const target = h.element('#type sample');
  const loading = deferred();
  let loads = 0;
  initializeDemoAccess({ ...h.options, loadPage: () => { loads++; return loading.promise; } });
  assert.equal(loads, 1);
  assert.equal(h.content.hidden, true);
  loading.resolve();
  await tick();
  assert.equal(h.content.hidden, false);
  assert.equal(h.content.inert, false);
  assert.equal(h.gate.hidden, true);
  assert.equal(h.digests, 0);
  assert.equal(target.scrolled, 1);
  assert.equal(h.focus.focused, 1);
});

test('remembered-access load failure remains on the password screen', async t => {
  const h = harness(t, { designSystem: true, remembered: true });
  initializeDemoAccess({ ...h.options, loadPage: async () => { throw Error('Module unavailable'); } });
  await tick();
  assert.equal(h.content.hidden, true);
  assert.equal(h.gate.hidden, false);
  assert.equal(h.error.hidden, false);
  assert.equal(h.error.textContent, h.options.openError);
});

test('blocked session storage does not prevent a correct sign-in', async t => {
  const h = harness(t, { designSystem: true, accepted: true, storageDenied: true });
  initializeDemoAccess({ ...h.options, loadPage: async () => {} });
  await h.form.emit('submit');
  assert.equal(h.content.hidden, false);
  assert.equal(h.gate.hidden, true);
  assert.equal(h.error.hidden, true);
  assert.equal(h.values.has(sessionKey), false);
});

test('logging out clears shared demo access and the active editor before reloading', async t => {
  const h = harness(t);
  h.values.set(sessionKey, 'stale session');
  h.values.set('csa.editor.active.v1', 'draft-id');
  initializeDemoAccess({ loadPage: async () => {} });
  h.sessionEnd({ logout: true });
  assert.equal(h.values.has(sessionKey), false);
  assert.equal(h.values.has('csa.editor.active.v1'), false);
  assert.equal(h.reloads, 1);
});
