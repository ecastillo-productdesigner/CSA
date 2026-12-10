import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeywordsField } from '../dist/keywords-field.js';
import { saveProjectKeywords } from '../dist/project-keywords.js';

class Control {
  constructor() {
    this.listeners = new Map();
    this.attributes = new Map();
    this.value = '';
    this.dataset = {};
    this.hidden = false;
    this.disabled = false;
    this.readOnly = false;
    this.type = 'button';
    const classes = new Set();
    this.classList = {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      contains: name => classes.has(name),
      toggle(name, force) {
        const enabled = force === undefined ? !classes.has(name) : force;
        if (enabled) classes.add(name); else classes.delete(name);
        return enabled;
      },
    };
    this.open = false;
    this.textContent = '';
  }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(callback);
  }
  fire(type, detail = {}) {
    const event = { target: this, preventDefault() { this.defaultPrevented = true; }, ...detail };
    for (const callback of this.listeners.get(type) || []) callback(event);
    return event;
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  contains(target) { return target === this; }
  focus() { document.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; this.fire('close'); }
}

function setup(t, { role = 'Trend Hunter', project = null } = {}) {
  const previousDocument = globalThis.document;
  const ids = [
    'project-distribution-form', 'project-distribution-role', 'project-distribution-error', 'project-distribution-save',
    'project-distribution-role-trigger', 'show-keywords', 'project-keywords-input', 'project-keywords-error', 'project-keywords-save',
    'project-keywords-form', 'project-keywords-dialog', 'project-keywords-dialog-input',
    'project-keywords-dialog-error', 'project-keywords-dialog-save', 'project-keywords-dialog-form',
  ];
  const nodes = Object.fromEntries(ids.map(id => [id, new Control()]));
  const closeButton = new Control();
  const cancelButton = new Control();
  const dialog = nodes['project-keywords-dialog'];
  dialog.querySelectorAll = selector => {
    assert.equal(selector, '[data-keywords-dismiss]');
    return [closeButton, cancelButton];
  };
  globalThis.document = { querySelector: selector => nodes[selector.slice(1)], activeElement: null };
  t.after(() => { globalThis.document = previousDocument; });
  let currentProject = project || {
    id: 'project', ownMaterialOutputId: 'original', keywordsRequired: true, keywords: '',
    selectedOutputId: 'original', outputs: [{ id: 'original', ownMaterial: true, status: 'ready' }, { id: 'generated', status: 'pending' }],
  };
  let currentRole = role;
  let saveAllowed = true;
  const calls = { saves: [], roleSaves: [], reveals: 0, hides: 0, refreshes: 0, dropdownCloses: 0 };
  const api = createKeywordsField({
    getProject: () => currentProject,
    getRole: () => currentRole,
    onSave(value, target) {
      calls.saves.push({ value, projectId: target.id });
      return saveAllowed && saveProjectKeywords(target, value);
    },
    onSaveDistributionRole(value, target) {
      calls.roleSaves.push({ value, projectId: target.id });
      if (!saveAllowed) return false;
      target.cmsExportMetadata = { ...target.cmsExportMetadata, distributionRole: value };
      return true;
    },
    refreshDropdowns() { calls.refreshes++; },
    closeDropdowns() { calls.dropdownCloses++; },
    onReveal() { calls.reveals++; },
    onHidden() { calls.hides++; },
  });
  api.render();
  return {
    api, calls, dialog, closeButton, cancelButton,
    keywordForm: nodes['project-keywords-form'], distributionForm: nodes['project-distribution-form'],
    distributionRole: nodes['project-distribution-role'], distributionSave: nodes['project-distribution-save'], distributionError: nodes['project-distribution-error'],
    distributionTrigger: nodes['project-distribution-role-trigger'],
    submitDistribution: () => nodes['project-distribution-form'].fire('submit'),
    button: nodes['show-keywords'], panelInput: nodes['project-keywords-input'], panelError: nodes['project-keywords-error'],
    panelSave: nodes['project-keywords-save'], dialogInput: nodes['project-keywords-dialog-input'],
    dialogError: nodes['project-keywords-dialog-error'], dialogSave: nodes['project-keywords-dialog-save'],
    project: () => currentProject,
    setRole(value) { currentRole = value; },
    setProject(value) { currentProject = value; },
    failSave() { saveAllowed = false; }, allowSave() { saveAllowed = true; },
    submitDialog: () => nodes['project-keywords-dialog-form'].fire('submit'),
    submitPanel: () => nodes['project-keywords-form'].fire('submit'),
  };
}

test('Project Settings is available for projects while Keywords remains limited to Trend Hunter own material', t => {
  const ui = setup(t);
  for (const role of ['Trend Hunter', 'Lifestyle & Entertainment', 'Journalist', 'eCommerce', '']) {
    ui.setRole(role);
    ui.api.render();
    assert.equal(ui.button.hidden, false, role);
    assert.equal(ui.keywordForm.hidden, role !== 'Trend Hunter', role);
    assert.equal(ui.api.validate(ui.project()), role !== 'Trend Hunter');
    ui.api.close();
  }
  ui.setRole('Trend Hunter');
  for (const project of [null, { id: 'search', sources: [{}] }, { id: 'link', outputs: [{ id: 'later-material', ownMaterial: true }] }]) {
    ui.setProject(project);
    ui.api.render();
    assert.equal(ui.button.hidden, project === null);
    assert.equal(ui.keywordForm.hidden, true);
    assert.equal(ui.api.openPanel(), project !== null);
    assert.equal(ui.distributionForm.hidden, project === null);
    assert.equal(ui.api.validate(project), true);
    assert.equal(ui.dialog.open, false);
  }
});

test('first-action dialog accepts exact keywords, shares them with every draft and resumes only once', t => {
  const ui = setup(t);
  let resumed = 0;
  let duplicateResumed = 0;
  const before = structuredClone(ui.project());
  assert.equal(ui.api.validate(ui.project(), null, () => { resumed++; }), false);
  assert.equal(ui.dialog.open, true);
  assert.equal(document.activeElement, ui.dialogInput);
  assert.deepEqual(ui.project(), before, 'Opening the prompt never changes project data');
  assert.equal(ui.api.validate(ui.project(), null, () => { duplicateResumed++; }), false);
  assert.equal(ui.calls.reveals, 1, 'Repeated activation keeps the original request');
  const raw = '  Luka Dončić, Dallas Mavericks , NBA Awards  ';
  ui.dialogInput.value = raw;
  ui.dialogInput.fire('input');
  ui.submitDialog();
  assert.equal(ui.dialog.open, false);
  assert.equal(resumed, 1);
  assert.equal(duplicateResumed, 0);
  assert.equal(ui.project().keywords, raw);
  assert.equal(ui.project().metadata.seoKeywords, raw);
  assert.ok(ui.project().outputs.every(output => output.keywords === raw && output.metadata.seoKeywords === raw));
  assert.equal(ui.panelInput.value, raw);
  assert.equal(ui.panelInput.readOnly, true);
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  assert.equal(ui.panelSave.classList.contains('secondary-button'), true);
  ui.submitDialog();
  assert.equal(resumed, 1);
  assert.equal(ui.calls.saves.length, 1);
  assert.equal(ui.api.validate(ui.project(), ui.project().outputs[1], () => { resumed++; }), true);
  assert.equal(ui.calls.reveals, 1, 'Later draft actions use saved keywords without another prompt');
  assert.equal(resumed, 1, 'A valid action continues in its caller rather than invoking the callback twice');
});

test('blank, comma-only and invisible input cannot save or continue', t => {
  const ui = setup(t);
  let resumed = 0;
  ui.api.validate(ui.project(), null, () => { resumed++; });
  for (const invalid of ['', '   ', ', ,', '\u200B,\u2060,\uFEFF']) {
    ui.dialogInput.value = invalid;
    ui.dialogInput.fire('input');
    assert.equal(ui.submitDialog().defaultPrevented, true);
    assert.equal(ui.dialog.open, true);
    assert.equal(ui.dialogError.hidden, false);
    assert.equal(ui.dialogError.textContent, 'Enter at least one keyword to continue.');
    assert.equal(ui.dialogInput.getAttribute('aria-invalid'), 'true');
    assert.equal(ui.project().keywords, '');
    assert.equal(ui.calls.saves.length, 0);
    assert.equal(resumed, 0);
  }
  ui.dialogInput.value = 'Local news';
  ui.dialogInput.fire('input');
  assert.equal(ui.dialogError.hidden, true);
  assert.equal(ui.dialogInput.getAttribute('aria-invalid'), undefined);
});

test('Cancel, X, Escape and native close discard pending actions without changing project keywords', t => {
  const ui = setup(t);
  let resumed = 0;
  const before = structuredClone(ui.project());
  for (const close of [() => ui.cancelButton.fire('click'), () => ui.closeButton.fire('click'), () => ui.dialog.fire('cancel'), () => ui.dialog.close()]) {
    ui.api.validate(ui.project(), null, () => { resumed++; });
    ui.dialogInput.value = 'Unsaved keyword';
    close();
    ui.submitDialog();
    assert.equal(ui.dialog.open, false);
    assert.equal(resumed, 0);
    assert.deepEqual(ui.project(), before);
  }
  assert.equal(ui.calls.saves.length, 0);
});

test('project, role and selected draft changes invalidate an open keyword request', t => {
  const ui = setup(t);
  const original = ui.project();
  let resumed = 0;
  const changes = [
    () => ui.setProject({ ...original, id: 'another-project' }),
    () => ui.setRole('Journalist'),
    () => { original.selectedOutputId = 'generated'; },
  ];
  for (const change of changes) {
    ui.setProject(original);
    ui.setRole('Trend Hunter');
    original.selectedOutputId = 'original';
    ui.api.render();
    ui.api.validate(original, original.outputs[0], () => { resumed++; });
    ui.dialogInput.value = 'Unsaved keyword';
    change();
    ui.api.render();
    ui.submitDialog();
    assert.equal(ui.dialog.open, false);
    assert.equal(resumed, 0);
    assert.equal(original.keywords, '');
  }
  assert.equal(ui.calls.saves.length, 0);
});

test('saved rail keywords require Edit Keywords before changes and discard unsaved edits when closed', t => {
  const ui = setup(t);
  saveProjectKeywords(ui.project(), 'Original keywords');
  assert.equal(ui.api.openPanel(), true);
  assert.equal(ui.panelInput.value, 'Original keywords');
  assert.equal(ui.panelInput.readOnly, true);
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  assert.equal(ui.panelSave.type, 'button');
  assert.equal(ui.panelSave.classList.contains('secondary-button'), true);
  const before = structuredClone(ui.project());
  assert.equal(ui.panelSave.fire('click').defaultPrevented, true);
  assert.equal(ui.panelInput.readOnly, false);
  assert.equal(ui.panelSave.textContent, 'Save Keywords');
  assert.equal(ui.panelSave.type, 'submit');
  assert.equal(ui.panelSave.classList.contains('primary-button'), true);
  assert.equal(ui.panelSave.classList.contains('secondary-button'), false);
  assert.equal(document.activeElement, ui.panelInput);
  assert.equal(ui.calls.saves.length, 0, 'Entering edit mode must not save');
  assert.deepEqual(ui.project(), before);
  ui.panelInput.value = ' City council, Budget ';
  ui.panelInput.fire('input');
  ui.api.render();
  assert.equal(ui.panelInput.value, ' City council, Budget ', 'Ordinary rerenders preserve in-progress typing');
  assert.equal(ui.project().keywords, 'Original keywords', 'Typing does not change saved keywords');
  ui.submitPanel();
  assert.equal(ui.project().keywords, ' City council, Budget ');
  assert.ok(ui.project().outputs.every(output => output.keywords === ' City council, Budget '));
  assert.equal(ui.dialog.open, false);
  assert.equal(ui.panelInput.readOnly, true);
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  assert.equal(ui.panelSave.classList.contains('secondary-button'), true);
  assert.equal(ui.panelSave.classList.contains('primary-button'), false);
  ui.panelSave.fire('click');
  ui.panelInput.value = 'Unsaved change';
  ui.panelInput.fire('input');
  ui.api.closePanel();
  assert.equal(ui.panelInput.value, ' City council, Budget ');
  assert.equal(ui.project().keywords, ' City council, Budget ');
  ui.api.openPanel();
  assert.equal(ui.panelInput.readOnly, true);
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  ui.panelSave.fire('click');
  ui.panelInput.value = ', ,';
  ui.panelInput.fire('input');
  ui.submitPanel();
  assert.equal(ui.panelError.hidden, false);
  assert.equal(ui.panelInput.readOnly, false);
  assert.equal(ui.panelSave.textContent, 'Save Keywords');
  assert.equal(ui.panelSave.classList.contains('primary-button'), true);
  assert.equal(ui.project().keywords, ' City council, Budget ', 'Invalid edits cannot remove the saved keywords');
  assert.equal(ui.calls.saves.length, 1);
});

test('the first rail save changes the primary Save Keywords action to secondary Edit Keywords', t => {
  const ui = setup(t);
  ui.api.openPanel();
  assert.equal(ui.panelInput.readOnly, false);
  assert.equal(ui.panelSave.type, 'submit');
  assert.equal(ui.panelSave.textContent, 'Save Keywords');
  assert.equal(ui.panelSave.classList.contains('primary-button'), true);
  ui.panelInput.value = ' Neighborhood, Local news ';
  ui.panelInput.fire('input');
  ui.submitPanel();
  assert.equal(ui.project().keywords, ' Neighborhood, Local news ');
  assert.equal(ui.panelInput.readOnly, true);
  assert.equal(ui.panelSave.type, 'button');
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  assert.equal(ui.panelSave.classList.contains('secondary-button'), true);
  assert.equal(ui.panelSave.classList.contains('primary-button'), false);
  assert.equal(ui.calls.saves.length, 1);
  ui.submitPanel();
  assert.equal(ui.calls.saves.length, 1, 'Submitting while viewing saved keywords cannot save again');
  ui.api.closePanel();
  ui.api.openPanel();
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  assert.equal(ui.panelInput.readOnly, true);
});

test('reloaded saved keywords begin in view mode and failed edits remain editable for retry', t => {
  const raw = ' City council, Public input ';
  const project = { id: 'restored', ownMaterialOutputId: 'original', keywordsRequired: true, keywords: raw, outputs: [] };
  const ui = setup(t, { project });
  assert.equal(ui.panelInput.value, raw);
  assert.equal(ui.panelInput.readOnly, true);
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  assert.equal(ui.panelSave.classList.contains('secondary-button'), true);
  ui.panelSave.fire('click');
  ui.panelInput.value = ' Budget, Neighborhoods ';
  ui.panelInput.fire('input');
  ui.failSave();
  ui.submitPanel();
  assert.equal(ui.project().keywords, raw);
  assert.equal(ui.panelInput.value, ' Budget, Neighborhoods ');
  assert.equal(ui.panelInput.readOnly, false);
  assert.equal(ui.panelSave.textContent, 'Save Keywords');
  assert.equal(ui.panelSave.classList.contains('primary-button'), true);
  assert.equal(ui.panelError.textContent, 'Couldn’t save keywords. Please try again.');
  assert.equal(ui.panelSave.disabled, false);
  ui.allowSave();
  ui.submitPanel();
  assert.equal(ui.project().keywords, ' Budget, Neighborhoods ');
  assert.equal(ui.panelInput.readOnly, true);
  assert.equal(ui.panelSave.textContent, 'Edit Keywords');
  assert.equal(ui.panelError.hidden, true);
});

test('storage failure keeps the prompt open for retry without resuming its action', t => {
  const ui = setup(t);
  let resumed = 0;
  ui.api.validate(ui.project(), null, () => { resumed++; });
  ui.dialogInput.value = 'Local election';
  ui.failSave();
  ui.submitDialog();
  assert.equal(ui.dialog.open, true);
  assert.equal(ui.dialogError.hidden, false);
  assert.equal(ui.dialogError.textContent, 'Couldn’t save keywords. Please try again.');
  assert.equal(ui.dialogInput.value, 'Local election');
  assert.equal(ui.project().keywords, '');
  assert.equal(resumed, 0);
  assert.equal(ui.dialogSave.disabled, false);
  ui.allowSave();
  ui.submitDialog();
  assert.equal(ui.dialog.open, false);
  assert.equal(resumed, 1);
  assert.equal(ui.project().keywords, 'Local election');
});

test('processing disables edits and cancels an outstanding action', t => {
  const ui = setup(t);
  let resumed = 0;
  ui.api.validate(ui.project(), null, () => { resumed++; });
  ui.dialogInput.value = 'Unsaved keyword';
  ui.project().outputProcessing = { ids: ['generated'] };
  ui.api.render();
  assert.equal(ui.dialog.open, false);
  assert.equal(ui.panelInput.disabled, true);
  assert.equal(ui.panelSave.disabled, true);
  assert.equal(ui.api.validate(ui.project()), false);
  ui.submitPanel();
  ui.submitDialog();
  assert.equal(resumed, 0);
  assert.equal(ui.calls.saves.length, 0);
});


test('project settings keep keyword and distribution fields in separate visible forms', t => {
  const ui = setup(t);
  assert.equal(ui.keywordForm.hidden, false);
  assert.equal(ui.distributionForm.hidden, false);
  ui.setRole('Journalist');
  ui.api.render();
  assert.equal(ui.keywordForm.hidden, true);
  assert.equal(ui.distributionForm.hidden, false);
  ui.setRole('Trend Hunter');
  ui.api.render();
  assert.equal(ui.keywordForm.hidden, false);
  assert.equal(ui.distributionForm.hidden, false);
});

test('distribution defaults save independently, permit Not set and retain edits on failure', t => {
  const ui = setup(t);
  assert.equal(ui.distributionRole.value, '');
  assert.equal(ui.distributionSave.disabled, true);
  const beforeKeywords = ui.project().keywords;
  ui.distributionRole.value = 'Bridge';
  ui.distributionRole.fire('change');
  assert.equal(ui.distributionSave.disabled, false);
  assert.equal(ui.project().cmsExportMetadata, undefined, 'Changing the field does not persist it');
  ui.submitDistribution();
  assert.equal(ui.project().cmsExportMetadata.distributionRole, 'Bridge');
  assert.equal(ui.project().keywords, beforeKeywords);
  assert.equal(ui.calls.saves.length, 0);
  assert.equal(ui.distributionSave.disabled, true);
  ui.distributionRole.value = 'API';
  ui.distributionRole.fire('change');
  ui.failSave();
  ui.submitDistribution();
  assert.equal(ui.project().cmsExportMetadata.distributionRole, 'Bridge');
  assert.equal(ui.distributionRole.value, 'API');
  assert.equal(ui.distributionSave.disabled, false);
  assert.equal(ui.distributionError.hidden, false);
  assert.equal(document.activeElement, ui.distributionTrigger);
  ui.allowSave();
  ui.submitDistribution();
  assert.equal(ui.project().cmsExportMetadata.distributionRole, 'API');
  ui.distributionRole.value = '';
  ui.distributionRole.fire('change');
  ui.submitDistribution();
  assert.equal(ui.project().cmsExportMetadata.distributionRole, '', 'The optional role can be cleared');
  ui.distributionRole.value = 'None';
  ui.distributionRole.fire('change');
  ui.submitDistribution();
  assert.equal(ui.project().cmsExportMetadata.distributionRole, 'None');
});

test('project changes and closing settings discard unsaved role edits, and processing blocks saving', t => {
  const ui = setup(t, { role: 'Journalist', project: { id: 'a', cmsExportMetadata: { distributionRole: 'Bridge' } } });
  ui.api.openPanel();
  assert.equal(ui.distributionRole.value, 'Bridge');
  ui.distributionRole.value = 'API';
  ui.distributionRole.fire('change');
  ui.api.closePanel();
  assert.equal(ui.distributionRole.value, 'Bridge');
  assert.equal(ui.distributionSave.disabled, true);
  ui.api.openPanel();
  ui.distributionRole.value = 'None';
  ui.distributionRole.fire('change');
  ui.setProject({ id: 'b' });
  ui.api.render();
  assert.equal(ui.distributionRole.value, '');
  assert.equal(ui.distributionSave.disabled, true);
  ui.distributionRole.value = 'Deep Explainer';
  ui.distributionRole.fire('change');
  ui.project().outputProcessing = {};
  ui.api.render();
  assert.equal(ui.distributionRole.disabled, true);
  assert.equal(ui.distributionSave.disabled, true);
  ui.submitDistribution();
  assert.equal(ui.calls.roleSaves.length, 0);
});
