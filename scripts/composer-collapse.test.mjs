import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

const app = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
const start = app.indexOf('function updateComposerCollapseControl(');
const end = app.indexOf("$('.create-variant').addEventListener('click'", start);
assert.ok(start >= 0 && end > start);
const production = app.slice(start, end);

function setup({ mobile = false, newVariantCollapsed = false, contentCollapsed = false } = {}) {
  const project = { id: 'project', newVariantCollapsed, contentCollapsed, outputs: [{ id: 'draft', draftText: 'Preserved draft' }] };
  let dialogOpen = false;
  const document = { activeElement: null, querySelector: selector => selector === 'dialog[open]' && dialogOpen ? {} : null };
  const closed = [];
  const saved = [];
  const listeners = new Map();
  const media = { matches: mobile, addEventListener(type, callback) { listeners.set(type, callback); } };
  function trigger() {
    return {
      attributes: new Map(), listeners: new Map(), icon: { textContent: 'right_panel_open' },
      querySelector(selector) { return selector === '[data-panel-collapse-icon]' ? this.icon : null; },
      closest(selector) { return selector === 'button, a, input, textarea, select' ? this : null; },
      setAttribute(name, value) { this.attributes.set(name, value); },
      addEventListener(type, listener) { this.listeners.set(type, listener); },
      focus() { document.activeElement = this; },
    };
  }
  const newDraftTrigger = trigger();
  const contentTrigger = trigger();
  const newDraftField = {};
  const contentCard = {};
  function disclosure(control, child) {
    return {
      expanded: true,
      calls: [],
      setExpanded(expanded, options) {
        if (!expanded && document.activeElement === child) control.focus();
        this.expanded = expanded;
        this.calls.push({ expanded, animate: options.animate });
        control.setAttribute('aria-expanded', String(expanded));
      },
    };
  }
  const newDraftDisclosure = disclosure(newDraftTrigger, newDraftField);
  const contentDisclosure = disclosure(contentTrigger, contentCard);
  const rail = {
    attributes: new Map(), listeners: new Map(), tabIndex: -1, scrollTop: 0,
    contains: node => [newDraftTrigger, contentTrigger, newDraftField, contentCard].includes(node),
    closest: () => null,
    setAttribute(name, value) { this.attributes.set(name, value); },
    addEventListener(type, listener) { this.listeners.set(type, listener); },
  };
  const nodes = {
    '#toggle-new-variant': newDraftTrigger,
    '#toggle-content': contentTrigger,
    '#composer': { hidden: false },
    '.composer-rail': rail,
  };
  const context = createContext({
    document, projects: [project], activeProjectId: project.id, newDraftDisclosure, contentDisclosure,
    $: selector => nodes[selector], window: { matchMedia: () => media }, breakpointQuery: () => '(max-width: 768px)',
    richEditor: { closeDirection() { closed.push('direction'); } },
    toolDropdowns: { close() { closed.push('dropdowns'); } },
    savedDrafts: { close() { closed.push('saved'); } },
    contentCardEditing: { close() { closed.push('card'); } },
    draftSourcesPopover: { close() { closed.push('sources'); } },
    saveProjects() { saved.push(JSON.parse(JSON.stringify(project))); },
  });
  runInContext(production, context);
  return {
    context, project, document, rail, newDraftTrigger, contentTrigger, contentCard, newDraftDisclosure, contentDisclosure, saved, closed,
    click: () => newDraftTrigger.listeners.get('click')(),
    clickRail: (target = rail) => rail.listeners.get('click')({ target }),
    keyRail(key, target = rail) {
      let prevented = false;
      rail.listeners.get('keydown')({ key, target, preventDefault() { prevented = true; } });
      return prevented;
    },
    setDialogOpen(value) { dialogOpen = value; },
    resize(matches) { media.matches = matches; listeners.get('change')(); },
  };
}

test('the desktop New Draft control collapses and reopens the whole panel and preserves draft data', () => {
  const ui = setup();
  ui.document.activeElement = ui.contentCard;
  ui.click();
  assert.equal(ui.newDraftDisclosure.expanded, false);
  assert.equal(ui.contentDisclosure.expanded, false);
  assert.equal(ui.project.newVariantCollapsed, true);
  assert.equal(ui.project.contentCollapsed, true);
  assert.equal(ui.document.activeElement, ui.newDraftTrigger, 'Focus cannot move to the hidden Content control');
  assert.equal(ui.newDraftTrigger.attributes.get('aria-label'), 'Expand New Draft and Content');
  assert.equal(ui.newDraftTrigger.icon.textContent, 'assignment');
  assert.equal(ui.newDraftTrigger.attributes.get('aria-controls'), 'composer-variant-form composer-outputs');
  assert.deepEqual(ui.closed, ['direction', 'dropdowns', 'saved', 'card', 'sources']);
  ui.click();
  assert.equal(ui.newDraftDisclosure.expanded, true);
  assert.equal(ui.contentDisclosure.expanded, true);
  assert.equal(ui.project.newVariantCollapsed, false);
  assert.equal(ui.project.contentCollapsed, false);
  assert.equal(ui.newDraftTrigger.attributes.get('aria-label'), 'Collapse New Draft and Content');
  assert.equal(ui.newDraftTrigger.icon.textContent, 'right_panel_open');
  assert.deepEqual(ui.project.outputs, [{ id: 'draft', draftText: 'Preserved draft' }]);
  assert.equal(ui.saved.length, 2);
});

test('programmatic opening of either desktop section expands both and saves the reopened state', () => {
  for (const open of ['setNewVariantCollapsed', 'setContentCollapsed']) {
    const ui = setup({ newVariantCollapsed: true, contentCollapsed: true });
    ui.context.restoreComposerPanels(ui.project);
    ui.context[open](false);
    assert.equal(ui.newDraftDisclosure.expanded, true, open);
    assert.equal(ui.contentDisclosure.expanded, true, open);
    assert.deepEqual([ui.project.newVariantCollapsed, ui.project.contentCollapsed], [false, false]);
    assert.equal(ui.saved.length, 1);
  }
});

test('restoring a legacy mixed desktop state opens both sections while a fully collapsed state stays closed', () => {
  for (const flags of [[true, false], [false, true], [true, true]]) {
    const ui = setup({ newVariantCollapsed: flags[0], contentCollapsed: flags[1] });
    ui.context.restoreComposerPanels(ui.project);
    const collapsed = flags.every(Boolean);
    assert.equal(ui.newDraftDisclosure.expanded, !collapsed);
    assert.equal(ui.contentDisclosure.expanded, !collapsed);
    assert.deepEqual([ui.project.newVariantCollapsed, ui.project.contentCollapsed], [collapsed, collapsed]);
    assert.equal(ui.saved.length, collapsed ? 0 : 1);
  }
});

test('mobile sections remain independent and returning to desktop restores one saved panel state', () => {
  const ui = setup({ mobile: true, newVariantCollapsed: true, contentCollapsed: true });
  ui.context.restoreComposerPanels(ui.project);
  ui.context.setContentCollapsed(false);
  assert.equal(ui.newDraftDisclosure.expanded, false);
  assert.equal(ui.contentDisclosure.expanded, true);
  assert.deepEqual([ui.project.newVariantCollapsed, ui.project.contentCollapsed], [true, true]);
  assert.equal(ui.saved.length, 0);
  ui.resize(false);
  assert.equal(ui.newDraftDisclosure.expanded, false);
  assert.equal(ui.contentDisclosure.expanded, false);
  assert.equal(ui.newDraftTrigger.attributes.get('aria-label'), 'Expand New Draft and Content');
  ui.resize(true);
  assert.equal(ui.newDraftDisclosure.expanded, true);
  assert.equal(ui.contentDisclosure.expanded, true);
  assert.equal(ui.newDraftTrigger.attributes.get('aria-label'), 'Collapse New Draft');
  ui.resize(false);
  assert.equal(ui.newDraftDisclosure.expanded, false);
  assert.equal(ui.contentDisclosure.expanded, false);
  assert.deepEqual([ui.project.newVariantCollapsed, ui.project.contentCollapsed], [true, true]);
});


test('clicking the closed desktop rail opens both sections and saves the open state', () => {
  const ui = setup({ newVariantCollapsed: true, contentCollapsed: true });
  ui.context.restoreComposerPanels(ui.project);
  assert.equal(ui.rail.tabIndex, 0);
  assert.match(ui.rail.attributes.get('aria-label'), /Press Enter to open panel/);
  ui.clickRail();
  assert.equal(ui.newDraftDisclosure.expanded, true);
  assert.equal(ui.contentDisclosure.expanded, true);
  assert.equal(ui.rail.tabIndex, -1);
  assert.deepEqual([ui.project.newVariantCollapsed, ui.project.contentCollapsed], [false, false]);
  assert.equal(ui.saved.length, 1);
});

test('Enter and Space reopen the closed rail and focus its visible collapse control', () => {
  for (const key of ['Enter', ' ']) {
    const ui = setup({ newVariantCollapsed: true, contentCollapsed: true });
    ui.context.restoreComposerPanels(ui.project);
    ui.document.activeElement = ui.rail;
    assert.equal(ui.keyRail(key), true, `${JSON.stringify(key)} prevents its default scrolling or activation`);
    assert.equal(ui.newDraftDisclosure.expanded, true);
    assert.equal(ui.contentDisclosure.expanded, true);
    assert.equal(ui.document.activeElement, ui.newDraftTrigger);
    assert.equal(ui.saved.length, 1);
  }
});

test('rail activation ignores open panels, mobile layouts, and an open dialog', () => {
  for (const mode of ['open', 'mobile', 'dialog']) {
    const ui = setup({ mobile: mode === 'mobile', newVariantCollapsed: mode !== 'open', contentCollapsed: mode !== 'open' });
    ui.context.restoreComposerPanels(ui.project);
    if (mode === 'dialog') ui.setDialogOpen(true);
    const before = {
      draftCalls: ui.newDraftDisclosure.calls.length,
      contentCalls: ui.contentDisclosure.calls.length,
      saved: ui.saved.length,
      draftExpanded: ui.newDraftDisclosure.expanded,
      contentExpanded: ui.contentDisclosure.expanded,
    };
    ui.clickRail();
    assert.equal(ui.keyRail('Enter'), false, mode);
    assert.equal(ui.newDraftDisclosure.calls.length, before.draftCalls, mode);
    assert.equal(ui.contentDisclosure.calls.length, before.contentCalls, mode);
    assert.equal(ui.saved.length, before.saved, mode);
    assert.equal(ui.newDraftDisclosure.expanded, before.draftExpanded, mode);
    assert.equal(ui.contentDisclosure.expanded, before.contentExpanded, mode);
  }
});

test('nested control events and unrelated keys do not activate the rail a second time', () => {
  const ui = setup({ newVariantCollapsed: true, contentCollapsed: true });
  ui.context.restoreComposerPanels(ui.project);
  const before = ui.newDraftDisclosure.calls.length;
  ui.clickRail(ui.newDraftTrigger);
  assert.equal(ui.keyRail('Enter', ui.newDraftTrigger), false);
  assert.equal(ui.keyRail('Escape'), false);
  assert.equal(ui.newDraftDisclosure.calls.length, before);
  assert.equal(ui.saved.length, 0);
  ui.click();
  ui.clickRail(ui.newDraftTrigger);
  assert.equal(ui.newDraftDisclosure.expanded, true);
  assert.equal(ui.contentDisclosure.expanded, true);
  assert.equal(ui.newDraftDisclosure.calls.length, before + 1);
  assert.equal(ui.saved.length, 1);
});
