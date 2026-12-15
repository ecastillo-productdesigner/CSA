import { metadataWithProjectKeywords, captureDraftKeywords, migrateAppliedProjectKeywords, draftKeywordContext, projectKeywords } from '../dist/project-keywords.js';
import test from 'node:test';
import { openEditorOutputs, reopenEditorOutput, closeEditorOutput } from '../dist/editor-tab-state.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import { randomUUID } from 'node:crypto';
import { projectOutputs, outputIsReady, outputSourceCount, initializeVariantNames, selectedPendingOutputs, populateOutputContent, variantPanelState } from '../dist/outputs.js';
import { projectTitleFromSources, normalizeProjectTitles } from '../dist/dashboard.js';
import { normalizeWordCount } from '../dist/variant-word-count.js';
import { syncOwnMaterialSource } from '../dist/own-material-source.js';

const app = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
function section(start, end) {
  const from = app.indexOf(start);
  const until = app.indexOf(end, from);
  assert.ok(from >= 0 && until > from, `Production section: ${start}`);
  return app.slice(from, until);
}
const clone = value => JSON.parse(JSON.stringify(value));

function setup({ role = 'Trend Hunter' } = {}) {
  const nodes = new Map();
  const calls = { opened: [], sourcePanels: [], saved: [], sourceStories: [], searches: [], sourceRenders: [], actionUpdates: 0 };
  const $ = selector => {
    if (!nodes.has(selector)) {
      const classes = new Set();
      const attributes = new Map();
      const listeners = new Map();
      nodes.set(selector, {
        hidden: false, open: false, disabled: false, value: '', textContent: '',
        classList: { add: (...names) => names.forEach(name => classes.add(name)), remove: (...names) => names.forEach(name => classes.delete(name)), contains: name => classes.has(name) },
        getAttribute: name => attributes.get(name), setAttribute: (name, value) => attributes.set(name, value),
        focus() {}, querySelector() { return null; },
        addEventListener: (name, callback) => listeners.set(name, callback),
        click: () => listeners.get('click')?.(),
        showModal() { this.open = true; }, close() { this.open = false; },
      });
    }
    return nodes.get(selector);
  };
  const storage = new Map();
  const context = createContext({
    metadataWithProjectKeywords, captureDraftKeywords, migrateAppliedProjectKeywords,

    roleSelector: { value: role },
    projects: [], activeProjectId: null, sourceTargetProjectId: null,
    outputViews: new Map(), crypto: { randomUUID }, $, document: { body: $('body'), title: '' },
    openEditorOutputs, reopenEditorOutput, closeEditorOutput, projectOutputs, outputIsReady, outputSourceCount, initializeVariantNames, selectedPendingOutputs, populateOutputContent,
    projectTitleFromSources, normalizeProjectTitles, normalizeWordCount, syncOwnMaterialSource,
    storageKey: 'test-projects', localStorage: { getItem: key => storage.get(key), setItem: (key, value) => { storage.set(key, value); calls.saved.push(JSON.parse(value)); } },
    savedDrafts: { render() {} }, dashboard: null, notify() {},
    openVariantInCms() { assert.fail('Own-material actions must not open a CMS draft'); },
    draftSourcesFor: () => [], draftPreferenceValue: (key, value) => value || '',
    newProjectUpload: { busy: false, isBusy() { return this.busy; }, reset() {} },
    railNavigation: { closeTransient() {}, closeDrawer() {}, close(name) { calls.sourcePanels.push(name); } },
    populateDraftOptions() {}, toolDropdowns: { refresh() {} }, updateComposerActions() { calls.actionUpdates++; }, renderOutputs() {}, renderProjectSources(project) { calls.sourceRenders.push(clone(project)); },
    closeComposer() { $('#new-project-dialog').close(); }, closeProfile() {}, updateStarterInput() {},
    setNewVariantCollapsed() {}, setContentCollapsed() {}, restoreComposerPanels() {}, revealOutputRegion() {}, resumeOutputProcessing() {}, showPendingWordCountNotice() {},
    renderSourceStory(project) { calls.sourceStories.push(project); },
    searchExperience: { hide() {}, show(project) { calls.searches.push(project); } },
    requestAnimationFrame(callback) { callback(); }, sessionStorage: { setItem() {} },
    window: { scrollTo() {}, matchMedia: () => ({ matches: false }) }, breakpointQuery: () => '',
    createMaterialEditor(options) {
      calls.editorCallbacks = options;
      return { flush() {}, open(project) { calls.opened.push(clone(project)); } };
    },
  });
  runInContext([
    section('const richEditor = createMaterialEditor(', '\nconst sendDestinationDialog'),
    section('function openEditorTab(', '\nfunction loadProjects('),
    section('function loadProjects(', '\nfunction notify('),
    section('function titleFrom(', '\nfunction showHome('),
    section('function startOwnMaterial(', "\n$('#editor-add-source-button')"),
    section('function showProject(id)', '\nfunction renderSourceStory('),
    section('function showEditorProject(', '\nfunction closeProfile('),
    "$('#new-project-material').addEventListener('click', startOwnMaterial);",
  ].join('\n'), context);
  return { context, calls, $, open: sourceId => context.openProjectDialog(true, sourceId) };
}

test('own material opens and persists a blank editable ready draft without generated text, settings, or sources', () => {
  const ui = setup();
  ui.open();
  assert.equal(ui.$('#new-project-material').hidden, false);
  assert.equal(ui.$('#new-project-material').click(), true);
  assert.equal(ui.$('#new-project-dialog').open, false);
  const project = ui.context.projects[0];
  const output = projectOutputs(project)[0];
  assert.equal(project.kind, 'draft');
  assert.equal(projectOutputs(project).length, 1);
  assert.equal(outputIsReady(output), true);
  assert.equal(project.selectedOutputId, output.id);
  assert.equal(project.ownMaterialOutputId, output.id);
  assert.deepEqual(clone(project.selectedOutputIds), [output.id]);
  assert.deepEqual(clone(project.sources), []);
  assert.deepEqual(clone(output.sourceSnapshots), []);
  assert.deepEqual(clone(project.toolPreferences), { format: '', audience: '', voice: '' });
  assert.equal(output.draftText, '');
  assert.deepEqual(clone(output.document), { ops: [{ insert: '\n' }] });
  assert.equal(output.shareText, '');
  assert.equal(ui.calls.opened.at(-1).shareText, '');
  assert.equal(ui.$('#composer').classList.contains('has-editor'), true);
  assert.equal(ui.context.outputViews.get(project.id), 'pending');
  assert.deepEqual(ui.calls.sourceStories, []);
  assert.deepEqual(ui.calls.searches, []);
  assert.deepEqual(ui.calls.sourcePanels, ['sources']);
  assert.equal(ui.calls.saved.at(-1)[0].outputs[0].status, 'ready');
  assert.equal(ui.$('#new-project-material').click(), false, 'a second click cannot create another project after closing');
  assert.equal(ui.context.projects.length, 1);
  ui.context.projects = ui.context.loadProjects();
  ui.context.showProject(project.id);
  assert.equal(ui.calls.opened.at(-1).draftText, '');
  assert.equal(ui.calls.opened.at(-1).shareText, '');
});

test('own material autosaves its content and source, refreshes visible controls, and reopens the same output', () => {
  const ui = setup();
  ui.open();
  ui.$('#new-project-material').click();
  const project = ui.context.projects[0];
  const outputId = project.selectedOutputId;
  const snapshot = {
    ...ui.calls.opened.at(-1), title: 'My original draft', titleProvided: true, shareText: '', shareTextEdited: true,
    document: { ops: [{ insert: 'My original paragraph', attributes: { bold: true } }, { insert: '\n' }] },
    draftText: 'My original paragraph', metadata: { author: 'Author' }, updatedAt: Date.now(),
  };
  ui.$('#show-sources').setAttribute('aria-expanded', 'true');
  const beforeActions = ui.calls.actionUpdates;
  assert.equal(ui.calls.editorCallbacks.onSave(snapshot), true);
  assert.equal(project.title, snapshot.title);
  assert.equal(project.sources.length, 1);
  const source = project.sources[0];
  assert.equal(source.title, snapshot.title);
  assert.equal(source.text, snapshot.draftText);
  assert.equal(source.selected, true);
  assert.equal(ui.calls.sourceRenders.at(-1).sources[0].text, snapshot.draftText);
  assert.equal(ui.calls.actionUpdates, beforeActions + 1);
  Object.assign(snapshot, {
    title: 'Updated original draft', draftText: 'A revised original paragraph',
    document: { ops: [{ insert: 'A revised original paragraph', attributes: { italic: true } }, { insert: '\n' }] },
  });
  assert.equal(ui.calls.editorCallbacks.onSave(snapshot), true);
  assert.equal(project.sources.length, 1);
  assert.equal(project.sources[0], source);
  assert.equal(source.title, snapshot.title);
  assert.equal(source.text, snapshot.draftText);
  assert.equal(ui.calls.sourceRenders.at(-1).sources[0].title, snapshot.title);
  assert.equal(ui.calls.actionUpdates, beforeActions + 2);
  ui.context.projects = ui.context.loadProjects();
  ui.context.showProject(project.id);
  const reopened = ui.calls.opened.at(-1);
  assert.equal(reopened.id, project.id);
  assert.equal(reopened.selectedOutputId, outputId);
  assert.equal(reopened.title, snapshot.title);
  assert.equal(reopened.titleProvided, true);
  assert.equal(reopened.draftText, snapshot.draftText);
  assert.deepEqual(reopened.document, snapshot.document);
  assert.equal(reopened.shareText, '');
  assert.equal(reopened.sources.length, 1);
  assert.equal(reopened.sources[0].ownMaterialOutputId, outputId);
  assert.equal(reopened.sources[0].title, snapshot.title);
  assert.equal(reopened.sources[0].text, snapshot.draftText);
  assert.equal(ui.calls.saved.at(-1)[0].sources[0].text, snapshot.draftText);
  const beforeClear = ui.calls.actionUpdates;
  const clearedBody = { ...reopened, draftText: '', document: { ops: [{ insert: '\n' }] } };
  assert.equal(ui.calls.editorCallbacks.onSave(clearedBody), true);
  assert.equal(ui.context.projects[0].sources.length, 1);
  assert.equal(ui.context.projects[0].sources[0].text, snapshot.title);
  assert.equal(ui.calls.sourceRenders.at(-1).sources[0].text, snapshot.title);
  assert.equal(ui.calls.actionUpdates, beforeClear + 1);
  assert.equal(ui.calls.saved.at(-1)[0].outputs[0].sourceCount, 1);
  assert.equal(ui.calls.editorCallbacks.onSave({ ...clearedBody, title: 'Untitled story', titleProvided: false }), true);
  assert.deepEqual(clone(ui.context.projects[0].sources), []);
  assert.deepEqual(ui.calls.sourceRenders.at(-1).sources, []);
  assert.equal(ui.calls.actionUpdates, beforeClear + 2);
  assert.equal(ui.calls.saved.at(-1)[0].outputs[0].sourceCount, 0);
});

test('own material rejects invalid source targets and stays unavailable during an import', () => {
  const ui = setup();
  ui.open('existing-project');
  assert.equal(ui.$('#new-project-material').hidden, false);
  assert.equal(ui.$('#new-project-material').click(), false);
  assert.equal(ui.context.projects.length, 0);
  ui.open();
  assert.equal(ui.$('#new-project-material').hidden, false);
  ui.context.newProjectUpload.busy = true;
  assert.equal(ui.$('#new-project-material').click(), false);
  assert.equal(ui.context.projects.length, 0);
  assert.equal(ui.$('#new-project-dialog').open, true);
});


test('reopening older own-material content creates its missing source from the opening paragraph', () => {
  const ui = setup();
  ui.open();
  ui.$('#new-project-material').click();
  const project = ui.context.projects[0];
  const output = project.outputs[0];
  const body = 'One two three four five six seven eight nine ten.\n\nThe full second paragraph remains in the source.';
  output.document = { ops: [{ insert: `${body}\n` }] };
  output.draftText = body;
  ui.context.saveProjects();
  ui.context.projects = ui.context.loadProjects();
  ui.context.showProject(project.id);
  const reopened = ui.context.projects[0];
  assert.equal(reopened.sources.length, 1);
  assert.equal(reopened.sources[0].title, 'One two three four five six seven eight…');
  assert.equal(reopened.sources[0].text, body);
  assert.equal(reopened.sources[0].selected, true);
  assert.equal(reopened.outputs[0].sourceCount, 1);
  ui.context.showProject(project.id);
  assert.equal(reopened.sources.length, 1);
  assert.equal(ui.calls.saved.at(-1)[0].sources.length, 1);
});


test('an explicitly typed Untitled story title saves and reopens as a title-only source', () => {
  const ui = setup();
  ui.open();
  ui.$('#new-project-material').click();
  const project = ui.context.projects[0];
  const snapshot = { ...ui.calls.opened.at(-1), title: 'Untitled story', titleProvided: true, draftText: '', document: { ops: [{ insert: '\n' }] }, updatedAt: Date.now() };
  assert.equal(ui.calls.editorCallbacks.onSave(snapshot), true);
  assert.equal(project.sources.length, 1);
  assert.equal(project.sources[0].title, 'Untitled story');
  assert.equal(project.sources[0].text, 'Untitled story');
  assert.equal(project.outputs[0].titleProvided, true);
  ui.context.projects = ui.context.loadProjects();
  ui.context.showProject(project.id);
  const reopened = ui.calls.opened.at(-1);
  assert.equal(reopened.title, 'Untitled story');
  assert.equal(reopened.titleProvided, true);
  assert.equal(reopened.draftText, '');
  assert.equal(reopened.sources.length, 1);
  assert.equal(reopened.sources[0].title, 'Untitled story');
  assert.equal(ui.calls.saved.at(-1)[0].outputs[0].titleProvided, true);
});


function existingProjectWithMaterial() {
  const ui = setup();
  ui.open();
  ui.$('#new-project-material').click();
  const project = ui.context.projects[0];
  ui.calls.editorCallbacks.onSave({
    ...ui.calls.opened.at(-1), title: 'Original story', titleProvided: true,
    draftText: 'The existing draft stays unchanged.',
    document: { ops: [{ insert: 'The existing draft stays unchanged.\n' }] }, updatedAt: Date.now(),
  });
  return { ui, project };
}

function addOwnMaterialTab(ui, project) {
  ui.open(project.id);
  assert.equal(ui.$('#new-project-material').hidden, false);
  assert.equal(ui.$('#new-project-material').getAttribute('aria-label'), 'Add your own material');
  assert.equal(ui.$('#new-project-material-label').textContent, 'Add your own material');
  assert.equal(ui.$('#new-project-material').click(), true);
  assert.equal(ui.$('#new-project-dialog').open, false);
  assert.equal(ui.$('#material-dialog').open, false);
  assert.equal(ui.context.sourceTargetProjectId, null);
  return project.outputs.find(output => output.id === project.selectedOutputId);
}

test('Add your own material opens a blank adjacent editor tab in the existing project', () => {
  const { ui, project } = existingProjectWithMaterial();
  const original = project.outputs[0];
  const originalContent = clone(original);
  const originalSources = clone(project.sources);
  const neighbor = { ...clone(original), id: 'other-draft', title: 'Another draft', ownMaterial: false };
  project.outputs.push(neighbor);
  const added = addOwnMaterialTab(ui, project);
  assert.equal(ui.context.projects.length, 1);
  assert.equal(project.title, 'Original story');
  assert.deepEqual(clone(project.outputs.map(output => output.id)), [original.id, added.id, neighbor.id]);
  assert.deepEqual(clone(original), originalContent);
  assert.deepEqual(clone(project.sources), originalSources);
  assert.equal(project.ownMaterialOutputId, original.id);
  assert.equal(added.ownMaterial, true);
  assert.equal(added.title, 'Untitled story');
  assert.equal(added.titleProvided, false);
  assert.equal(added.draftText, '');
  assert.deepEqual(clone(added.document), { ops: [{ insert: '\n' }] });
  assert.equal(added.status, 'ready', 'the blank output remains eligible for an editor tab');
  assert.deepEqual(clone(added.sourceSnapshots), []);
  assert.deepEqual(clone(project.selectedOutputIds), [added.id]);
  assert.equal(ui.calls.opened.at(-1).selectedOutputId, added.id);
  assert.equal(ui.calls.opened.at(-1).title, 'Untitled story');
  assert.equal(ui.calls.opened.at(-1).draftText, '');
  assert.deepEqual(clone(variantPanelState(project, 'created').outputs.map(output => output.id)), [neighbor.id]);
  assert.equal(ui.$('#composer').classList.contains('has-editor'), true);
  assert.equal(ui.$('#new-project-material').click(), false, 'closed starter cannot create a duplicate tab');
  ui.context.projects = ui.context.loadProjects();
  ui.context.showProject(project.id);
  assert.equal(ui.calls.opened.at(-1).selectedOutputId, added.id);
  assert.equal(ui.calls.opened.at(-1).draftText, '');
  assert.equal(ui.context.projects[0].outputs.length, 3);
});

test('added material autosaves a separate source without renaming the project or changing existing drafts', () => {
  const { ui, project } = existingProjectWithMaterial();
  const original = clone(project.outputs[0]);
  const added = addOwnMaterialTab(ui, project);
  const snapshot = { ...ui.calls.opened.at(-1), title: 'Interview notes', titleProvided: true, updatedAt: Date.now() };
  assert.equal(ui.calls.editorCallbacks.onSave(snapshot), true);
  assert.equal(project.title, 'Original story');
  assert.equal(project.sources.length, 2);
  const source = project.sources[1];
  assert.equal(source.ownMaterialOutputId, added.id);
  assert.equal(source.title, 'Interview notes');
  assert.equal(source.text, 'Interview notes');
  assert.deepEqual(clone(project.outputs[0]), original);
  assert.deepEqual(clone(variantPanelState(project, 'created').outputs.map(output => output.id)), []);
  snapshot.draftText = 'The neighbor described plans for the community garden.';
  snapshot.document = { ops: [{ insert: `${snapshot.draftText}\n` }] };
  ui.calls.editorCallbacks.onSave(snapshot);
  assert.equal(project.sources.length, 2);
  assert.equal(project.sources[1], source);
  assert.equal(source.text, snapshot.draftText);
  assert.deepEqual(clone(project.outputs[0]), original);
  assert.equal(project.title, 'Original story');
  assert.deepEqual(clone(variantPanelState(project, 'created').outputs.map(output => output.id)), []);
  ui.context.openEditorTab(original.id);
  assert.equal(ui.calls.opened.at(-1).title, original.title);
  assert.equal(ui.calls.opened.at(-1).draftText, original.draftText);
  ui.context.openEditorTab(added.id);
  assert.equal(ui.calls.opened.at(-1).title, 'Interview notes');
  assert.equal(ui.calls.opened.at(-1).draftText, snapshot.draftText);
});

test('multiple material tabs keep separate sources and insert next to the active tab', () => {
  const { ui, project } = existingProjectWithMaterial();
  const originalId = project.selectedOutputId;
  const first = addOwnMaterialTab(ui, project);
  const firstBody = 'One two three four five six seven eight nine ten.\n\nThe full paragraph remains.';
  ui.calls.editorCallbacks.onSave({ ...ui.calls.opened.at(-1), draftText: firstBody, document: { ops: [{ insert: `${firstBody}\n` }] }, updatedAt: Date.now() });
  assert.equal(project.sources[1].title, 'One two three four five six seven eight…');
  const firstSource = clone(project.sources[1]);
  ui.context.openEditorTab(originalId);
  const second = addOwnMaterialTab(ui, project);
  assert.deepEqual(clone(project.outputs.map(output => output.id)), [originalId, second.id, first.id]);
  ui.calls.editorCallbacks.onSave({ ...ui.calls.opened.at(-1), title: 'Second material', titleProvided: true, updatedAt: Date.now() });
  assert.equal(project.sources.length, 3);
  assert.equal(project.sources[2].ownMaterialOutputId, second.id);
  assert.deepEqual(clone(project.sources[1]), firstSource);
  assert.equal(project.title, 'Original story');
  ui.context.projects = ui.context.loadProjects();
  ui.context.showProject(project.id);
  assert.equal(ui.context.projects[0].sources.length, 3);
  assert.equal(ui.calls.opened.at(-1).selectedOutputId, second.id);
});

test('adding material to a generated project preserves its name without creating a legacy own-material owner', () => {
  const { ui, project } = existingProjectWithMaterial();
  delete project.ownMaterialOutputId;
  delete project.startedFromOwnMaterial;
  delete project.keywordsRequired;
  delete project.outputs[0].ownMaterial;
  const originalId = project.selectedOutputId;
  const added = addOwnMaterialTab(ui, project);
  ui.calls.editorCallbacks.onSave({ ...ui.calls.opened.at(-1), title: 'New source title', titleProvided: true, updatedAt: Date.now() });
  assert.equal(project.ownMaterialOutputId, undefined);
  assert.notEqual(project.keywordsRequired, true, 'Adding material later must not enable project keyword requirements');
  assert.equal(project.title, 'Original story');
  assert.deepEqual(clone(project.outputs.map(output => output.id)), [originalId, added.id]);
  assert.equal(project.sources.at(-1).ownMaterialOutputId, added.id);
});


test('own-material editors default to To Draft on creation, reopening, and switching while respecting a manual selection', () => {
  const { ui, project } = existingProjectWithMaterial();
  const original = project.outputs[0];
  assert.equal(ui.context.outputViews.get(project.id), 'pending');
  const generated = { ...clone(original), id: 'generated', ownMaterial: false, title: 'Generated story' };
  project.outputs.push(generated);
  ui.context.openEditorTab(generated.id);
  assert.equal(ui.context.outputViews.get(project.id), 'created');
  const added = addOwnMaterialTab(ui, project);
  assert.equal(ui.context.outputViews.get(project.id), 'pending');
  ui.context.outputViews.set(project.id, 'created');
  ui.calls.editorCallbacks.onSave({ ...ui.calls.opened.at(-1), title: 'Added source', titleProvided: true, updatedAt: Date.now() });
  assert.equal(ui.context.outputViews.get(project.id), 'created', 'autosaving respects the manually selected Content segment');
  ui.context.openEditorTab(added.id);
  assert.equal(ui.context.outputViews.get(project.id), 'created', 'clicking the same editor tab does not reset Content');
  ui.context.openEditorTab(generated.id);
  assert.equal(ui.context.outputViews.get(project.id), 'created');
  ui.context.openEditorTab(added.id);
  assert.equal(ui.context.outputViews.get(project.id), 'pending');
  ui.context.outputViews.set(project.id, 'created');
  ui.context.showProject(project.id);
  assert.equal(ui.context.outputViews.get(project.id), 'pending', 'opening the project starts material in To Draft');
  ui.context.openEditorTab(original.id);
  assert.equal(ui.context.outputViews.get(project.id), 'pending', 'legacy original material follows the same default');
});


test('reloading an older generated project retains keywords as a shared project setting', () => {
  const ui = setup();
  ui.open();
  ui.$('#new-project-material').click();
  const project = ui.context.projects[0];
  const keywords = 'dallas maverick, chicago bulls';
  const original = project.outputs[0];
  delete project.keywordsComposerVersion;
  project.keywords = keywords;
  project.metadata = { seoKeywords: keywords };
  original.metadata.seoKeywords = keywords;
  delete original.keywords;
  const generated = {
    id: 'legacy-generated', title: 'Generated story', createdAt: Date.now(), processedAt: Date.now(), status: 'ready',
    draftText: 'The generated story body.', document: { ops: [{ insert: 'The generated story body.\n' }] },
    contentInitialized: true, contentVersion: 3, sourceSnapshots: [], selectedSourceIndexes: [], sourceCount: 0,
    labels: [], toolPreferences: { format: '', audience: '', voice: '' },
    metadata: { seoKeywords: keywords },
  };
  project.outputs.push(generated);
  project.selectedOutputId = generated.id;
  project.selectedOutputIds = [generated.id];
  ui.context.saveProjects();

  ui.context.projects = ui.context.loadProjects();
  assert.equal(ui.context.projects.length, 1, 'The project must survive migration during load');
  const restored = ui.context.projects[0];
  assert.equal(restored.keywords, keywords, 'Keywords remain available for every draft after reload');
  assert.equal(restored.keywordsComposerVersion, 2);
  assert.equal(restored.metadata.seoKeywords, keywords);
  assert.equal(ui.calls.saved.at(-1)[0].keywords, keywords, 'Migration persists the shared project value');
  assert.equal(ui.calls.saved.at(-1)[0].outputs.find(output => output.id === generated.id).keywords, keywords);
  ui.context.showProject(restored.id);
  const article = restored.outputs.find(output => output.id === generated.id);
  assert.equal(projectKeywords(draftKeywordContext(restored, article)), keywords, 'The article editor must use project keywords');
  assert.equal(article.metadata.seoKeywords, keywords);
  assert.equal(ui.calls.opened.at(-1).keywords, keywords, 'The article editor must retain shared project keywords');
  assert.equal(restored.keywords, keywords);

  restored.keywords = keywords;
  restored.metadata.seoKeywords = keywords;
  ui.context.saveProjects();
  ui.context.projects = ui.context.loadProjects();
  const nextVisit = ui.context.projects[0];
  assert.equal(nextVisit.keywords, keywords, 'After migration, saved project keywords survive subsequent reloads');
  assert.equal(nextVisit.outputs.find(output => output.id === generated.id).keywords, keywords);
});


test('only Trend Hunter own-material projects start with required project keywords', () => {
  for (const role of ['Trend Hunter', 'Lifestyle & Entertainment', 'Journalist', 'eCommerce']) {
    const ui = setup({ role });
    ui.open();
    ui.$('#new-project-material').click();
    const project = ui.context.projects[0];
    assert.ok(project.ownMaterialOutputId, `${role} still starts an editable own-material project`);
    assert.equal(project.keywordsRequired === true, role === 'Trend Hunter', `${role} has the expected keyword requirement`);
    assert.equal(project.outputs.length, 1);
  }
});
