import { captureDraftKeywords } from '../dist/project-keywords.js';
import test from 'node:test';
import { openEditorOutputs, reopenEditorOutput, closeEditorOutput } from '../dist/editor-tab-state.js';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import { randomUUID } from 'node:crypto';
import { sampleSearchSources } from '../dist/search.js';
import { classifyProjectSearchInput } from '../dist/project-search-input.js';
import { hasSelectedSources, projectOutputs, outputIsReady, selectedPendingOutputs, sampleVariant } from '../dist/outputs.js';
import { sourceIdentityKey } from '../dist/source-model.js';
import { normalizeWordCount } from '../dist/variant-word-count.js';
import { syncOwnMaterialSource } from '../dist/own-material-source.js';
import { applySavedDraftSetup, clearSavedDraftSetup } from '../dist/saved-draft-setups.js';

const app = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
function productionSection(start, end) {
  const from = app.indexOf(start);
  const until = app.indexOf(end, from);
  assert.ok(from >= 0 && until > from, `Production section: ${start}`);
  return app.slice(from, until);
}
const clone = value => JSON.parse(JSON.stringify(value));
const helpers = productionSection('function setWorkspaceSearchQuery(', '\nfunction startSearch(');
function setup(project = { id: 'workspace', sources: [], outputs: [], awaitingOutput: true, linkCards: true }) {
  const context = createContext({ sampleSearchSources, sourceIdentityKey, crypto: { randomUUID } });
  runInContext(helpers, context);
  return {
    project,
    setQuery: query => context.setWorkspaceSearchQuery(project, query),
    select: (selection, ready = [], query = project.searchQuery) => context.applyWorkspaceSearchSelection(project, selection, ready, query),
  };
}

const topic = 'Samantha';
test('workspace search leaves Sources empty until a result is selected', () => {
  const ui = setup();
  ui.setQuery(topic);
  assert.equal(ui.project.searchQuery, topic);
  assert.deepEqual(ui.project.sources, []);
  assert.equal(hasSelectedSources(ui.project), false);
  ui.select(['article-2']);
  assert.equal(ui.project.sources.length, 1);
  assert.equal(ui.project.sources[0].searchArticleId, 'article-2');
  assert.equal(ui.project.sources[0].selected, true);
  assert.equal(ui.project.sources[0].addedToCsa, false);
});

test('reopening a query preserves added sources without filling unselected search candidates', () => {
  const ui = setup();
  ui.setQuery(topic);
  ui.select(['article-2'], ['article-2']);
  const existing = ui.project.sources[0];
  const external = { type: 'link', url: 'https://example.com/original', title: 'Existing source', selected: false };
  ui.project.sources.push(external);
  ui.setQuery(topic);
  assert.equal(ui.project.sources.length, 2);
  assert.equal(ui.project.sources.find(source => source.searchArticleId === 'article-2'), existing);
  assert.equal(existing.selected, true);
  assert.equal(existing.addedToCsa, true);
  assert.equal(ui.project.sources.find(source => source.url), external);
  assert.deepEqual(ui.project.sources.filter(source => source.searchQuery === topic).map(source => source.searchArticleId), ['article-2']);
});

test('checkbox updates affect only the matching query and leave earlier sources and draft snapshots intact', () => {
  const ui = setup();
  ui.setQuery(topic);
  ui.select(['article-1'], ['article-1']);
  const earlierSources = clone(ui.project.sources);
  const originalDraft = sampleVariant(ui.project, []);
  ui.project.outputs.push(originalDraft);
  const snapshots = clone(originalDraft.sourceSnapshots);
  ui.setQuery('Community gardens');
  assert.equal(ui.project.sources.length, 1);
  ui.select(['article-2', 'article-4'], ['article-2']);
  assert.deepEqual(clone(ui.project.sources.slice(0, 1)), earlierSources);
  const current = ui.project.sources.filter(source => source.searchQuery === 'Community gardens');
  assert.deepEqual(current.filter(source => source.selected).map(source => source.searchArticleId), ['article-2', 'article-4']);
  assert.deepEqual(current.filter(source => source.addedToCsa).map(source => source.searchArticleId), ['article-2']);
  assert.deepEqual(clone(originalDraft.sourceSnapshots), snapshots);
});

test('selecting a removed candidate restores only that candidate and ignores unknown article IDs', () => {
  const ui = setup();
  ui.setQuery(topic);
  const removed = sampleSearchSources(topic).find(source => source.searchArticleId === 'article-2');
  ui.project.removedSourceKeys = [sourceIdentityKey(removed), 'unrelated-removal'];
  ui.project.sources = ui.project.sources.filter(source => !['article-2', 'article-6'].includes(source.searchArticleId));
  ui.select(['article-2', 'not-an-article'], ['article-2', 'not-an-article']);
  assert.equal(ui.project.sources.length, 1);
  const restored = ui.project.sources.find(source => source.searchArticleId === 'article-2');
  assert.equal(restored.searchQuery, topic);
  assert.equal(restored.selected, true);
  assert.equal(restored.addedToCsa, true);
  assert.deepEqual(clone(ui.project.removedSourceKeys), ['unrelated-removal']);
  assert.equal(ui.project.sources.some(source => source.searchArticleId === 'article-6'), false);
  assert.equal(ui.project.sources.some(source => source.searchArticleId === 'not-an-article'), false);
});

test('late selection events from a prior query cannot change current results or prior selections', () => {
  const ui = setup();
  ui.setQuery(topic);
  ui.select(['article-1'], ['article-1']);
  ui.setQuery('Community gardens');
  const before = clone(ui.project);
  ui.select(['article-8'], ['article-8'], topic);
  assert.deepEqual(clone(ui.project), before);
});

test('a recipe captures only checked search results and remains stable after later checkbox changes', () => {
  const ui = setup();
  ui.setQuery(topic);
  ui.select(['article-2', 'article-5'], ['article-2', 'article-5']);
  assert.equal(hasSelectedSources(ui.project), true);
  const recipe = sampleVariant(ui.project, [{ key: 'format', value: 'standard', label: 'Standard Format' }]);
  assert.equal(recipe.status, 'pending');
  assert.equal(recipe.sourceCount, 2);
  assert.deepEqual(recipe.selectedSourceIndexes, [0, 1]);
  assert.deepEqual(recipe.sourceSnapshots.map(source => source.searchArticleId), ['article-2', 'article-5']);
  const before = clone(recipe.sourceSnapshots);
  ui.project.outputs.push(recipe);
  ui.select(['article-8'], ['article-2', 'article-5', 'article-8']);
  ui.project.sources[1].text = 'Edited after adding the recipe';
  assert.deepEqual(clone(recipe.sourceSnapshots), before);
  const next = sampleVariant(ui.project, []);
  assert.equal(next.sourceCount, 1);
  assert.deepEqual(next.sourceSnapshots.map(source => source.searchArticleId), ['article-8']);
});

function control() {
  const classes = new Set();
  const attributes = new Map();
  return {
    hidden: false, value: '', textContent: '', scrollTop: 0,
    classList: { add: (...names) => names.forEach(name => classes.add(name)), remove: (...names) => names.forEach(name => classes.delete(name)), contains: name => classes.has(name), toggle(name, force) { if (force ?? !classes.has(name)) classes.add(name); else classes.delete(name); } },
    getAttribute: name => attributes.get(name), setAttribute: (name, value) => attributes.set(name, value),
    focus() { this.focused = true; }, querySelector: () => null,
    replaceChildren(...children) { this.children = children; this.textContent = children.map(child => child.textContent).join(''); },
  };
}

function editorSetup(project, { addSourceQuery = null } = {}) {
  const nodes = new Map();
  const get = selector => { if (!nodes.has(selector)) nodes.set(selector, control()); return nodes.get(selector); };
  const calls = { search: [], welcome: [], editor: [], saved: 0, persisted: [], rendered: [], tabs: [], navigation: [], flushed: 0 };
  const element = (tag, className, text) => Object.assign(control(), { tagName: tag.toUpperCase(), className, textContent: text });
  const context = createContext({
    captureDraftKeywords,
    document: { body: get('body'), title: '' }, $: get, projects: [project], activeProjectId: project.id, sourceTargetProjectId: project.id, sampleSearchSources, sourceIdentityKey, outputViews: new Map(),
    closeComposer() { get('#composer').classList.remove('has-editor', 'has-output', 'has-link-cards', 'has-search-results'); get('body').classList.remove('showing-composer', 'editing-material'); },
    railNavigation: {
      closeTransient() {},
      close(name, restoreFocus, options) { calls.navigation.push({ action: 'close', name, restoreFocus, options: clone(options || {}) }); },
      closeDrawer() { calls.navigation.push({ action: 'closeDrawer' }); },
    },
    searchExperience: { hide() {}, show(current, options) {
      if (addSourceQuery !== null) assert.deepEqual(calls.navigation.slice(0, 2), [
        { action: 'close', name: 'sources', restoreFocus: false, options: { animate: false } },
        { action: 'closeDrawer' },
      ], 'close Sources and its drawer before rendering the Add Source search');
      calls.search.push({ project: current, options: clone(options) });
    } },
    resumeOutputProcessing() {}, showPendingWordCountNotice() {}, openEditorOutputs, reopenEditorOutput, closeEditorOutput, projectOutputs, outputIsReady, selectedPendingOutputs, syncOwnMaterialSource,
    populateOutputContent() {}, saveProjects() { calls.saved++; calls.persisted.push(clone(project)); },
    contentPreview: { hide() {} }, element, editorTabs: { render(current) { calls.tabs.push(current); } },
    renderSourceStory(current) { calls.welcome.push(current); },
    draftPreferenceValue: (key, value) => value || '',
    richEditor: { flush() { calls.flushed++; }, close() {}, open(current) { calls.editor.push(current); } },
    normalizeWordCount, populateDraftOptions() {}, toolDropdowns: { refresh() {} }, updateComposerActions() {}, renderOutputs(current) { calls.rendered.push(projectOutputs(current).filter(outputIsReady).map(output => output.id)); }, renderProjectSources() {},
    requestAnimationFrame(callback) { callback(); }, setNewVariantCollapsed() {}, setContentCollapsed() {}, restoreComposerPanels() {}, revealOutputRegion() {}, closeProfile() {},
    sessionStorage: { setItem() {} }, window: { scrollTo() {}, matchMedia: () => ({ matches: false }) }, breakpointQuery: () => '',
  });
  runInContext([helpers,
    productionSection('function showSourceAdditionResults(', '\nfunction showProject('),
    productionSection('function showEditorProject(', '\nfunction closeProfile('),
    productionSection('function openEditorTab(', '\nfunction loadProjects('),
  ].join('\n'), context);
  if (addSourceQuery !== null) context.showSourceAdditionResults(addSourceQuery, project.id);
  else context.showEditorProject(project);
  return { nodes, get, calls, context };
}

test('a searched project renders results inside the editor canvas rather than the empty workspace guidance', () => {
  const state = { id: 'search-workspace', title: topic, searchQuery: topic, awaitingOutput: true, linkCards: true, sources: [], outputs: [] };
  const ui = editorSetup(state);
  assert.equal(ui.context.activeProjectId, state.id);
  assert.equal(ui.get('#composer').hidden, false);
  assert.equal(ui.get('#composer').classList.contains('has-search-results'), true);
  assert.equal(ui.get('body').classList.contains('showing-results'), false);
  assert.equal(ui.get('body').classList.contains('showing-composer'), true);
  assert.equal(ui.calls.search.length, 1);
  assert.equal(ui.calls.search[0].project, state);
  assert.equal(ui.calls.search[0].options.workspace, true);
  assert.deepEqual(ui.calls.welcome, []);
  assert.deepEqual(ui.calls.editor, []);
});

test('an ordinary blank workspace still renders its guidance instead of search results', () => {
  const state = { id: 'plain-workspace', title: 'Plain workspace', awaitingOutput: true, sources: [], outputs: [] };
  const ui = editorSetup(state);
  assert.deepEqual(ui.calls.search, []);
  assert.deepEqual(ui.calls.welcome, [state]);
});

test('a completed draft takes priority over stored search results when reopening its project', () => {
  const output = { id: 'draft-1', title: 'Edited article', status: 'ready', draftText: 'Saved draft text' };
  const state = { id: 'ready-workspace', title: topic, searchQuery: topic, awaitingOutput: true, sources: sampleSearchSources(topic), outputs: [output], selectedOutputId: output.id };
  const ui = editorSetup(state);
  assert.deepEqual(ui.calls.search, []);
  assert.equal(ui.calls.editor.length, 1);
  assert.equal(ui.calls.editor[0].draftText, output.draftText);
  assert.deepEqual(ui.calls.welcome, []);
});

function callbackSetup(project) {
  const nodes = new Map();
  const get = selector => { if (!nodes.has(selector)) nodes.set(selector, control()); return nodes.get(selector); };
  get('#composer').classList.add('has-search-results');
  const calls = { shown: [], persisted: [], submitted: [], refreshed: 0, sources: [] };
  const context = createContext({
    projects: [project], activeProjectId: project.id, sourceTargetProjectId: null, sourceImport: null,
    sampleSearchSources, sourceIdentityKey, classifyProjectSearchInput, newProjectUpload: { isBusy: () => false },
    $: get, createSearchExperience: callbacks => ({
      ...callbacks,
      show(current, options) { calls.shown.push({ project: current, options: clone(options) }); },
    }),
    saveProjects() { calls.persisted.push(clone(project)); },
    updateComposerActions() { calls.refreshed++; }, renderProjectSources(current) { calls.sources.push(current.id); },
    submitSource(query) { calls.submitted.push({ query, projectId: context.sourceTargetProjectId }); return true; },
  });
  const callbacks = runInContext(helpers + '\n' + productionSection('const searchExperience = createSearchExperience(', "\n$('#draft-text').addEventListener") + '\nsearchExperience;', context);
  return { calls, context, callbacks, get };
}

test('re-searching from the canvas updates the current project and leaves earlier draft content intact', () => {
  const model = setup();
  model.setQuery(topic);
  model.select(['article-1'], ['article-1']);
  model.project.outputs.push(sampleVariant(model.project, []));
  const before = clone(model.project.outputs);
  const ui = callbackSetup(model.project);
  assert.equal(ui.callbacks.onSearch(' Community   gardens ', null, model.project.id), true);
  assert.equal(ui.context.projects.length, 1);
  assert.equal(model.project.searchQuery, 'Community gardens');
  assert.equal(model.project.sources.length, 1);
  assert.deepEqual(clone(model.project.outputs), before);
  assert.equal(ui.calls.shown.length, 1);
  assert.equal(ui.calls.shown[0].project, model.project);
  assert.equal(ui.calls.shown[0].options.workspace, true);
  assert.deepEqual(ui.calls.submitted, []);
  assert.equal(ui.calls.persisted.at(-1).searchQuery, 'Community gardens');
});

test('workspace search rejects mixed input and stale or archived project callbacks without changing project state', () => {
  const model = setup();
  model.setQuery(topic);
  const ui = callbackSetup(model.project);
  for (const query of ['Gardens https://example.com/story', 'https://', ' ']) {
    assert.equal(ui.callbacks.onSearch(query, null, model.project.id), false);
  }
  ui.context.activeProjectId = 'another-project';
  assert.equal(ui.callbacks.onSearch('Gardens', null, model.project.id), false);
  ui.context.activeProjectId = model.project.id;
  model.project.archivedAt = 1;
  assert.equal(ui.callbacks.onSearch('Gardens', null, model.project.id), false);
  assert.equal(model.project.searchQuery, topic);
  assert.deepEqual(ui.calls.persisted, []);
  assert.deepEqual(ui.calls.shown, []);
  assert.deepEqual(ui.calls.submitted, []);
});

test('pasting a URL into the canvas search imports it into the current project', () => {
  const model = setup();
  model.setQuery(topic);
  const ui = callbackSetup(model.project);
  const url = 'https://example.com/article';
  assert.equal(ui.callbacks.onSearch(url, null, model.project.id), true);
  assert.deepEqual(ui.calls.submitted, [{ query: url, projectId: model.project.id }]);
  assert.equal(model.project.searchQuery, topic);
  assert.deepEqual(ui.calls.shown, []);
});

test('canvas selection callbacks persist current candidates, refresh controls, and ignore obsolete queries', () => {
  const model = setup();
  model.setQuery(topic);
  const ui = callbackSetup(model.project);
  ui.get('#show-sources').setAttribute('aria-expanded', 'true');
  ui.callbacks.onSelectionChange(model.project.id, ['article-3'], ['article-3'], { workspace: true, query: topic });
  assert.deepEqual(model.project.sources.filter(source => source.selected).map(source => source.searchArticleId), ['article-3']);
  assert.equal(ui.calls.persisted.length, 1);
  assert.equal(ui.calls.refreshed, 1);
  assert.deepEqual(ui.calls.sources, [model.project.id]);
  const before = clone(model.project);
  ui.callbacks.onSelectionChange(model.project.id, ['article-7'], ['article-7'], { workspace: true, query: 'Obsolete query' });
  assert.deepEqual(clone(model.project), before);
  assert.equal(ui.calls.persisted.length, 1);
});

test('canvas direction edits synchronize the New Draft field and clear an applied saved setup', () => {
  const model = setup();
  model.setQuery(topic);
  model.project.variantPreset = { id: 'saved-recipe' };
  const ui = callbackSetup(model.project);
  ui.callbacks.onDirectionChange(model.project.id, 'Focus on the local angle');
  assert.equal(model.project.editorialDirection, 'Focus on the local angle');
  assert.equal(ui.get('#composer-editorial-direction').value, 'Focus on the local angle');
  assert.equal(model.project.variantPreset, undefined);
  assert.equal(ui.calls.persisted.at(-1).editorialDirection, 'Focus on the local angle');
});

test('reopening a finished search project clears a stale search view and preserves its draft and sources', () => {
  const output = { id: 'draft-1', title: 'Edited article', status: 'ready', draftText: 'Saved draft text' };
  const state = { id: 'search-workspace', title: topic, searchQuery: topic, awaitingOutput: true, viewOriginalDraft: true, sources: sampleSearchSources(topic), outputs: [output], selectedOutputId: output.id };
  const sources = clone(state.sources);
  const ui = editorSetup(state);
  assert.deepEqual(ui.calls.search, []);
  assert.equal(ui.get('#composer').classList.contains('has-editor'), true);
  assert.equal(ui.get('#composer').classList.contains('has-search-results'), false);
  assert.equal(ui.calls.editor.length, 1);
  assert.equal(ui.calls.editor[0].draftText, output.draftText);
  assert.equal(state.viewOriginalDraft, false);
  assert.equal(state.selectedOutputId, output.id);
  assert.equal(state.searchQuery, topic);
  assert.deepEqual(state.sources, sources);
  assert.deepEqual(state.outputs, [output]);
  assert.equal(ui.calls.saved, 1);
});


test('applying and clearing a saved draft setup keeps workspace search Editorial Direction synchronized', () => {
  const current = { id: 'search-workspace', searchQuery: topic, sources: sampleSearchSources(topic), outputs: [] };
  const direction = 'Focus on local businesses and the opening date';
  const library = { id: 'library-project', outputs: [{
    id: 'favorite-draft', title: 'Saved setup', isFavorite: true,
    toolPreferences: { format: 'standard', audience: '', voice: '' },
    editorialDirection: direction, targetWordCount: 'short',
  }] };
  const nodes = new Map();
  const get = selector => { if (!nodes.has(selector)) nodes.set(selector, control()); return nodes.get(selector); };
  get('#composer').classList.add('has-search-results');
  const synced = [];
  const persisted = [];
  const context = createContext({
    projects: [current, library], activeProjectId: current.id, $: get,
    richEditor: { flush() {} }, ensureComposerProject: () => current,
    applySavedDraftSetup, clearSavedDraftSetup,
    searchExperience: { syncDirection(value) { synced.push(value); get('#results-editorial-direction').value = value; } },
    setNewVariantCollapsed() {}, toolDropdowns: { refresh() {} }, updateComposerActions() {},
    saveProjects() { persisted.push(clone(current)); return true; }, notify() {},
  });
  runInContext(productionSection('function applySavedDraft(', '\nfunction removeSavedDraft('), context);
  context.applySavedDraft(library.id, 'favorite-draft');
  assert.equal(current.editorialDirection, direction);
  assert.equal(get('#composer-editorial-direction').value, direction);
  assert.equal(get('#results-editorial-direction').value, direction);
  assert.deepEqual(synced, [direction]);
  assert.equal(persisted.at(-1).editorialDirection, direction);
  context.applySavedDraft(null, null);
  assert.equal(current.editorialDirection, '');
  assert.equal(get('#composer-editorial-direction').value, '');
  assert.equal(get('#results-editorial-direction').value, '');
  assert.deepEqual(synced, [direction, '']);
  assert.equal(persisted.at(-1).editorialDirection, '');
  assert.equal(current.variantPreset, undefined);
  assert.equal(library.outputs[0].editorialDirection, direction, 'clearing the choice preserves its saved setup');
});

test('canceling an unfinished source addition removes its temporary source and late readiness cannot recreate it', () => {
  const ui = setup();
  ui.setQuery(topic);
  ui.select(['article-4']);
  assert.equal(ui.project.sources.length, 1);
  assert.equal(ui.project.sources[0].addedToCsa, false);
  ui.select([]);
  assert.deepEqual(clone(ui.project.sources), []);
  ui.select([], ['article-4']);
  assert.deepEqual(clone(ui.project.sources), []);
});

test('completed sources remain available when unchecked or when a query changes', () => {
  const ui = setup();
  ui.setQuery(topic);
  ui.select(['article-4'], ['article-4']);
  const source = ui.project.sources[0];
  ui.select([]);
  assert.equal(ui.project.sources.length, 1);
  assert.equal(source.selected, false);
  assert.equal(source.addedToCsa, true);
  ui.setQuery('Community gardens');
  assert.equal(ui.project.sources.length, 1);
  assert.equal(ui.project.sources[0], source);
  ui.setQuery(topic);
  assert.equal(ui.project.sources[0], source);
});

test('reopening a legacy search removes untouched auto-seeded candidates and persists the empty source list', () => {
  const state = { id: 'legacy-workspace', title: topic, searchQuery: topic, awaitingOutput: true, sources: sampleSearchSources(topic).map(source => ({ ...source, selected: false, addedToCsa: false })), outputs: [] };
  const ui = editorSetup(state);
  assert.deepEqual(clone(state.sources), []);
  assert.equal(ui.calls.saved, 1);
  assert.equal(ui.calls.search.length, 1);
  assert.deepEqual(clone(ui.calls.search[0].project.sources), []);
});

test('legacy cleanup preserves edited, selected, completed, and captured sources while removing untouched candidates', () => {
  const stubs = sampleSearchSources(topic).map(source => ({ ...source, selected: false, addedToCsa: false }));
  stubs[0].text = 'My edited material';
  stubs[1].selected = true;
  stubs[2].addedToCsa = true;
  stubs[4].notes = 'Additional saved notes';
  const captured = clone(stubs[3]);
  const state = { id: 'legacy-workspace', sources: stubs, outputs: [{ id: 'saved', title: 'Saved draft', sourceSnapshots: [captured] }] };
  const ui = setup(state);
  ui.setQuery(topic);
  assert.deepEqual(state.sources.map(source => source.searchArticleId), ['article-1', 'article-2', 'article-3', 'article-4', 'article-5']);
  assert.equal(state.sources[0].text, 'My edited material');
  assert.deepEqual(state.outputs[0].sourceSnapshots, [captured]);
  ui.select([], []);
  assert.deepEqual(state.sources.map(source => source.searchArticleId), ['article-1', 'article-3', 'article-4', 'article-5']);
  assert.deepEqual(state.outputs[0].sourceSnapshots, [captured]);
});

test('legacy cleanup preserves source positions used by drafts without captured snapshots', () => {
  const sources = sampleSearchSources(topic).map(source => ({ ...source, selected: false, addedToCsa: false }));
  const state = { id: 'legacy-workspace', sources, outputs: [{ id: 'old-draft', title: 'Old draft', selectedSourceIndexes: [4] }] };
  const ui = setup(state);
  ui.setQuery(topic);
  assert.equal(state.sources, sources);
  assert.equal(state.sources[4].searchArticleId, 'article-5');
});


test('Add New Source search opens the target project canvas while preserving its finished draft and existing material', () => {
  const source = { type: 'text', title: 'Original reporting', text: 'Preserve this reporting', selected: true };
  const output = { id: 'finished', title: 'Finished story', status: 'ready', draftText: 'Preserve the edited article', sourceSnapshots: [clone(source)], revisionUnread: false };
  const project = {
    id: 'existing-project', title: 'My existing project', kind: 'draft', sources: [source], outputs: [output], selectedOutputId: output.id,
    toolPreferences: { format: 'standard', audience: '', voice: '' }, editorialDirection: 'Keep this project direction',
  };
  const before = clone(project);
  const ui = editorSetup(project, { addSourceQuery: 'Community gardens' });
  assert.equal(ui.context.projects.length, 1);
  assert.equal(ui.context.projects[0], project);
  assert.equal(ui.context.activeProjectId, project.id);
  assert.equal(project.searchQuery, 'Community gardens');
  assert.equal(project.sourceSearchOpen, true);
  assert.equal(project.viewOriginalDraft, true);
  assert.equal(project.title, before.title);
  assert.deepEqual(project.sources, before.sources);
  assert.deepEqual(project.outputs, before.outputs);
  assert.deepEqual(project.toolPreferences, before.toolPreferences);
  assert.equal(project.editorialDirection, before.editorialDirection);
  assert.equal(ui.get('#composer').hidden, false);
  assert.equal(ui.get('#composer').classList.contains('has-search-results'), true);
  assert.equal(ui.get('body').classList.contains('showing-composer'), true);
  assert.equal(ui.get('body').classList.contains('showing-results'), false);
  assert.deepEqual(ui.calls.search.map(call => call.project.id), [project.id]);
  assert.equal(ui.calls.search[0].options.workspace, true);
  assert.deepEqual(ui.calls.editor, []);
  assert.deepEqual(ui.calls.welcome, []);
  assert.deepEqual(ui.calls.navigation.slice(0, 2), [
    { action: 'close', name: 'sources', restoreFocus: false, options: { animate: false } },
    { action: 'closeDrawer' },
  ]);
  assert.ok(ui.calls.saved > 0, 'the search context is saved in the existing project');
});

test('Add New Source search on an empty project keeps Sources empty and opens workspace results immediately', () => {
  const project = { id: 'empty-project', title: 'Existing empty project', kind: 'draft', sources: [], outputs: [] };
  const ui = editorSetup(project, { addSourceQuery: topic });
  assert.equal(ui.context.projects.length, 1);
  assert.equal(ui.context.activeProjectId, project.id);
  assert.deepEqual(project.sources, []);
  assert.equal(project.searchQuery, topic);
  assert.equal(project.sourceSearchOpen, true);
  assert.equal(project.viewOriginalDraft, true);
  assert.equal(ui.calls.search.length, 1);
  assert.equal(ui.calls.search[0].project, project);
  assert.equal(ui.calls.search[0].options.workspace, true);
  assert.deepEqual(ui.calls.editor, []);
});

test('an explicitly opened source search can switch to a finished draft and back without losing either view', () => {
  const source = { type: 'text', title: 'Saved source', text: 'Keep this source', selected: true };
  const output = { id: 'finished', title: 'Finished story', status: 'ready', draftText: 'Keep my edits', sourceSnapshots: [clone(source)], revisionUnread: false };
  const project = { id: 'existing-project', title: 'My project', kind: 'draft', sources: [source], outputs: [output], selectedOutputId: output.id };
  const snapshot = clone(output.sourceSnapshots);
  const ui = editorSetup(project, { addSourceQuery: topic });
  ui.context.openEditorTab(output.id);
  assert.equal(project.sourceSearchOpen, true, 'keep the source-search tab available');
  assert.equal(project.viewOriginalDraft, false);
  assert.equal(project.selectedOutputId, output.id);
  assert.equal(ui.calls.editor.length, 1);
  assert.equal(ui.calls.editor[0].draftText, output.draftText);
  assert.equal(ui.get('#composer').classList.contains('has-search-results'), false);
  ui.context.openEditorTab(null);
  assert.equal(project.viewOriginalDraft, true);
  assert.equal(project.sourceSearchOpen, true);
  assert.equal(ui.calls.search.length, 2);
  assert.equal(ui.calls.search.at(-1).project, project);
  assert.equal(ui.calls.search.at(-1).options.workspace, true);
  assert.equal(ui.get('#composer').classList.contains('has-search-results'), true);
  assert.equal(ui.get('#composer').classList.contains('has-editor'), false);
  assert.equal(project.searchQuery, topic);
  assert.equal(output.draftText, 'Keep my edits');
  assert.deepEqual(output.sourceSnapshots, snapshot);
});


test('closing and reopening an editor tab flushes its edits and keeps every Drafted card', () => {
  const project = {
    id: 'closable-project', title: 'School project', sources: [], selectedOutputId: 'first',
    outputs: [
      { id: 'first', title: 'First article', status: 'ready', draftText: 'First saved content' },
      { id: 'second', title: 'Second article', status: 'ready', draftText: 'Second saved content', cmsSentAt: 1000 },
      { id: 'third', title: 'Third article', status: 'ready', draftText: 'Third saved content' },
    ],
  };
  const ui = editorSetup(project);
  const flushSelections = [];
  ui.context.richEditor.flush = () => {
    flushSelections.push(project.selectedOutputId);
    if (project.selectedOutputId === 'first') project.outputs[0].draftText = 'Latest typing before the X click';
  };
  ui.context.closeEditorTab('first');
  assert.deepEqual(flushSelections, ['first'], 'flush before selecting the neighboring draft');
  assert.equal(project.selectedOutputId, 'second');
  assert.equal(ui.calls.editor.at(-1).directionOutputId, 'second');
  assert.equal(ui.calls.persisted.at(-1).outputs[0].draftText, 'Latest typing before the X click');
  assert.deepEqual(ui.calls.rendered.at(-1), ['first', 'second', 'third']);
  const openingCount = ui.calls.editor.length;
  ui.context.closeEditorTab('third');
  assert.equal(project.selectedOutputId, 'second');
  assert.equal(ui.calls.editor.length, openingCount, 'closing an inactive tab must not reset the current editor');
  assert.equal(ui.calls.tabs.at(-1), project);
  ui.context.openEditorTab('first');
  assert.equal(project.selectedOutputId, 'first');
  assert.equal(ui.calls.editor.at(-1).draftText, 'Latest typing before the X click');
  assert.deepEqual(openEditorOutputs(project).map(output => output.id), ['first', 'second']);
  assert.equal(project.outputs[1].cmsSentAt, 1000);
  assert.deepEqual(ui.calls.rendered.at(-1), ['first', 'second', 'third']);
});

test('all closed drafts remain closed after reopening a project and clicking a card restores only that tab', () => {
  const project = {
    id: 'closed-project', title: 'Search project', sources: [], awaitingOutput: true,
    searchQuery: 'Community gardens', linkCards: true, selectedOutputId: 'first',
    outputs: [
      { id: 'first', title: 'First article', status: 'ready', draftText: 'First saved content' },
      { id: 'second', title: 'Second article', status: 'ready', draftText: 'Second saved content' },
    ],
  };
  const originalOutputs = clone(project.outputs);
  const ui = editorSetup(project);
  ui.context.closeEditorTab('first');
  ui.context.closeEditorTab('second');
  assert.equal(project.selectedOutputId, null);
  assert.deepEqual(openEditorOutputs(project), []);
  assert.equal(ui.get('#source-story-title').textContent, 'No open drafts');
  assert.equal(ui.get('#source-story-title').hidden, true);
  assert.equal(ui.get('#source-story-body').textContent, 'No open drafts. Select a card in Drafted to reopen one.');
  assert.equal(ui.get('#output-placeholder').hidden, false);
  assert.equal(ui.get('#main').focused, true);
  assert.deepEqual(ui.calls.search, [], 'an old search query must not replace the closed-tabs empty state');
  assert.deepEqual(ui.calls.rendered.at(-1), ['first', 'second']);
  assert.deepEqual(project.outputs, originalOutputs);

  const restored = clone(ui.calls.persisted.at(-1));
  const reloaded = editorSetup(restored);
  assert.equal(restored.selectedOutputId, null);
  assert.deepEqual(reloaded.calls.editor, [], 'opening the project must not auto-reopen a closed draft');
  assert.equal(reloaded.get('#source-story-title').textContent, 'No open drafts');
  assert.deepEqual(reloaded.calls.rendered.at(-1), ['first', 'second']);
  reloaded.context.openEditorTab('second');
  assert.equal(restored.selectedOutputId, 'second');
  assert.deepEqual(openEditorOutputs(restored).map(output => output.id), ['second']);
  assert.equal(reloaded.calls.editor.at(-1).draftText, 'Second saved content');
  assert.deepEqual(restored.outputs.map(({ revisionUnread, ...output }) => output), originalOutputs);
  assert.equal(restored.outputs[1].revisionUnread, false, 'opening the restored card keeps normal unread acknowledgement');
});

test('closing the final draft returns to an explicitly open source-search tab', () => {
  const output = { id: 'finished', title: 'Finished article', status: 'ready', draftText: 'Keep the saved article' };
  const project = {
    id: 'project-with-search', title: 'Community gardens', kind: 'draft', sources: [], outputs: [output],
    selectedOutputId: output.id, selectedOutputIds: [output.id],
    sourceSearchOpen: true, searchQuery: 'Community gardens', viewOriginalDraft: false,
  };
  const ui = editorSetup(project);
  assert.equal(ui.calls.editor.at(-1).directionOutputId, output.id);
  ui.context.closeEditorTab(output.id);
  assert.equal(project.selectedOutputId, null);
  assert.equal(project.viewOriginalDraft, true);
  assert.equal(project.sourceSearchOpen, true);
  assert.equal(ui.get('#composer').classList.contains('has-search-results'), true);
  assert.equal(ui.get('#composer').classList.contains('has-editor'), false);
  assert.equal(ui.calls.search.at(-1).project, project);
  assert.equal(ui.calls.search.at(-1).options.workspace, true);
  assert.notEqual(ui.get('#source-story-title').textContent, 'No open drafts');
  assert.deepEqual(openEditorOutputs(project), []);
  assert.deepEqual(ui.calls.rendered.at(-1), ['finished']);
  assert.equal(project.outputs[0].draftText, 'Keep the saved article');
  assert.equal(ui.calls.persisted.at(-1).viewOriginalDraft, true);

  ui.context.openEditorTab(output.id);
  assert.equal(project.viewOriginalDraft, false);
  assert.equal(project.selectedOutputId, output.id);
  assert.equal(project.sourceSearchOpen, true, 'reopening the draft keeps Searching Topic available');
  assert.deepEqual(openEditorOutputs(project).map(draft => draft.id), ['finished']);
});


test('an active editor save retry during close still targets the closing draft', () => {
  const project = {
    id: 'retry-project', title: 'Drafts', sources: [], selectedOutputId: 'first',
    outputs: [
      { id: 'first', title: 'First article', status: 'ready', draftText: 'Original first content' },
      { id: 'second', title: 'Second article', status: 'ready', draftText: 'Keep second content' },
    ],
  };
  const ui = editorSetup(project);
  const saveTargets = [];
  const pendingContent = 'Typing that still needs a successful save';
  ui.context.richEditor.flush = () => {
    saveTargets.push(project.selectedOutputId);
    project.outputs.find(output => output.id === project.selectedOutputId).draftText = pendingContent;
    return saveTargets.length > 1;
  };
  ui.context.richEditor.close = () => ui.context.richEditor.flush();
  ui.context.closeEditorTab('first');
  assert.deepEqual(saveTargets, ['first', 'first'], 'the close retry must run before selection changes');
  assert.equal(project.selectedOutputId, 'second');
  assert.equal(project.outputs[0].draftText, pendingContent);
  assert.equal(project.outputs[1].draftText, 'Keep second content');
  assert.equal(ui.calls.editor.at(-1).draftText, 'Keep second content');
});
