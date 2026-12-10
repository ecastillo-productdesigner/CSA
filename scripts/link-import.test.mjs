import { captureDraftKeywords, metadataWithProjectKeywords } from '../dist/project-keywords.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import { prepareAudienceSimilarities } from '../dist/audience-similarity-summary.js';
import { randomUUID } from 'node:crypto';
import { parseSourceLinks, formatSourceLinks, sourceLinkArticles } from '../dist/source-links.js';
import { classifyProjectSearchInput } from '../dist/project-search-input.js';
import { sampleSearchSources } from '../dist/search.js';
import { partitionSourceAdditions, findDuplicateSource, sourceIdentityKey } from '../dist/source-model.js';
import { projectTitleFromSources } from '../dist/dashboard.js';
import { normalizeWordCount } from '../dist/variant-word-count.js';
import { createNewProjectUpload } from '../dist/new-project-upload.js';
import { INITIAL_DRAFT_WORD_LIMIT, requestedEditorialWordCount } from '../dist/editorial-word-count.js';
import { projectOutputs, selectedOutputs, outputIsReady, outputWordCount, populateOutputContent, reviseSampleOutput } from '../dist/outputs.js';

// Run the production functions without booting Quill, navigation, or the rest
// of the app. Dependencies below are observable UI/storage boundaries.
const app = await readFile(new URL('../dist/app.js', import.meta.url), 'utf8');
function productionFunction(start, end) {
  const from = app.indexOf(start);
  const until = app.indexOf(end, from);
  assert.ok(from >= 0 && until > from, `Production function boundary: ${start}`);
  return app.slice(from, until);
}
const production = [
  productionFunction('function titleFrom(', '\nfunction createProject('),
  productionFunction('function createProject(', '\nfunction showHome('),
  productionFunction('async function appendProjectSources(', '\nfunction showSourceAdditionResults('),
  productionFunction('function setWorkspaceSearchQuery(', '\nasync function submitSource('),
  productionFunction('async function submitSource(', "\n$('#new-project-query').addEventListener"),
  productionFunction('function cancelOutputProcessing(', '\nfunction resumeOutputProcessing('),
  productionFunction('function renderDeferredOutput(', "\nfor (const id of ['material-dialog', 'new-project-dialog'])"),
].join('\n');

class Control {
  constructor(tagName = 'div') {
    this.tagName = tagName;
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
    this.disabled = false;
    this.hidden = false;
    this.value = '';
    this.textContent = '';
    this.selectionStart = 0;
    const classes = new Set();
    this.classList = { add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value) };
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  addEventListener(name, callback) { this.listeners.set(name, callback); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  removeAttribute(name) { this.attributes.delete(name); }
  getAttribute(name) { return this.attributes.get(name); }
  querySelectorAll(selector) {
    const tags = selector.split(',').map(value => value.trim());
    return this.children.flatMap(child => [...(tags.includes(child.tagName) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  setCustomValidity(value) { this.validityMessage = value; }
  setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
  fire(name, detail = {}) { return this.listeners.get(name)?.({ target: this, preventDefault() {}, ...detail }); }
  focus() { document.activeElement = this; }
}
const clone = value => JSON.parse(JSON.stringify(value));
const deferred = () => { let resolve; let reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const url = 'https://www.charlotteobserver.com/opinion/article317717272.html';
const title = 'NC Democrats see the strongest start to early voting ‘in the entire country’ | Opinion';
const metadata = (href = url, heading = title) => ({ url: href, title: heading, description: 'A public article description', headlineSource: 'json-ld', metadataStatus: 'resolved' });

function setup(t, { target = null, active = null, projects = [], dialogOpen = true, holdAddition = false, uploadAddsSources = false } = {}) {
  const priorDocument = globalThis.document;
  const tags = { dialog: 'dialog', query: 'textarea', submit: 'button', 'file-input': 'input', 'drop-zone': 'label', 'upload-selection': 'div', 'selected-files': 'ul', 'file-status': 'p', 'use-material': 'button', 'material-error': 'p', 'link-status': 'p', 'link-error': 'p', close: 'button' };
  const nodes = Object.fromEntries(Object.entries(tags).map(([key, tag]) => [key, new Control(tag)]));
  const get = name => nodes[name];
  get('query').value = url;
  get('query').selectionStart = url.length;
  get('submit').textContent = 'Continue';
  get('use-material').textContent = 'Start creating';
  get('drop-zone').append(get('file-input'));
  get('upload-selection').append(get('selected-files'), get('file-status'), get('use-material'));
  get('dialog').append(get('query'), get('submit'), get('close'), get('drop-zone'), get('upload-selection'), get('material-error'));
  get('dialog').open = dialogOpen;
  get('dialog').close = () => {
    get('dialog').open = false;
    document.closeListener?.({ target: { tagName: 'DIALOG' } });
    get('dialog').fire('close');
  };
  const otherInput = new Control('input');
  const alreadyDisabled = new Control('button');
  alreadyDisabled.disabled = true;
  const document = {
    createElement: tag => new Control(tag),
    addEventListener(name, callback, capture) { assert.equal(name, 'close'); assert.equal(capture, true); this.closeListener = callback; },
    querySelector: selector => selector === 'dialog[open]' ? (get('dialog').open ? get('dialog') : null) : selector.startsWith('#new-project-') ? get(selector.slice('#new-project-'.length)) : null,
    querySelectorAll: () => [...get('dialog').querySelectorAll('button, input, textarea'), otherInput, alreadyDisabled],
  };
  globalThis.document = document;
  t.after(() => { if (priorDocument === undefined) delete globalThis.document; else globalThis.document = priorDocument; });
  const pending = deferred();
  const addition = deferred();
  const composer = new Control();
  const querySelector = document.querySelector;
  document.querySelector = selector => selector === '#composer' ? composer : querySelector(selector);
  const calls = { searches: [], resultDisplays: [], navigation: [], resolve: [], saved: [], shown: [], sourcePanels: [], notifications: [], fileSaves: 0, resets: 0, editorCloses: 0, additionWaits: [], additionCounts: [], sourceRenders: [], sourceRenderOptions: [], deletedDocuments: [], duplicatePopups: [] };
  const context = createContext({
    captureDraftKeywords, metadataWithProjectKeywords,
    partitionSourceAdditions, findDuplicateSource, sourceIdentityKey, sourceAlreadyAdded: { open: options => calls.duplicatePopups.push(options) },
    AbortController, setTimeout, crypto: { randomUUID }, document, classifyProjectSearchInput, sampleSearchSources, parseSourceLinks, formatSourceLinks, sourceLinkArticles, projectTitleFromSources, normalizeWordCount,
    projectOutputs, selectedOutputs, outputIsReady, outputWordCount, populateOutputContent, reviseSampleOutput, clearTimeout, prepareAudienceSimilarities,
    INITIAL_DRAFT_WORD_LIMIT, requestedEditorialWordCount,
    projectSourcesPanel: { waitForAddition: (id, source, count) => { calls.additionWaits.push(id); calls.additionCounts.push(count); assert.equal(calls.sourcePanels.at(-1), 'sources', 'Project Sources must open before its loading animation starts'); return holdAddition ? addition.promise : Promise.resolve(true); } },
    renderProjectSources: (project, options) => { calls.sourceRenders.push(project.id); calls.sourceRenderOptions.push(options); },
    updateComposerActions() {},
    searchExperience: { show(project, options) { calls.resultDisplays.push({ project: clone(project), options }); } },
    deleteDocuments: async ids => { calls.deletedDocuments.push(...ids); },
    outputTimers: new Map(), outputViews: new Map(), deferredOutputProjectId: null,
    richEditor: { close: () => { calls.editorCloses++; } },
    $: selector => document.querySelector(selector),
    projects: structuredClone(projects), activeProjectId: active, sourceTargetProjectId: target, sourceImport: null,
    resolveArticleMetadata: (urls, options) => { calls.resolve.push({ urls: clone(urls), options }); return pending.promise; },
    saveProjects: () => { calls.saved.push(clone(context.projects)); return true; },
    showSourceAdditionResults: (query, projectId) => { calls.searches.push({ query, projectId }); },
    showProject: id => { calls.navigation.push({ action: 'show', id }); calls.shown.push(id); context.activeProjectId = id; context.sourceTargetProjectId = null; },
    showEditorProject: project => { calls.shown.push(project.id); context.activeProjectId = project.id; if (get('dialog').open) get('dialog').close(); },
    showHome: () => { context.activeProjectId = null; },
    notify: message => calls.notifications.push(message),
    railNavigation: {
      open: name => calls.sourcePanels.push(name), closeTransient() {},
      close(name, restoreFocus, options) { calls.navigation.push({ action: 'close', name, restoreFocus, options: clone(options) }); },
      closeDrawer() { calls.navigation.push({ action: 'closeDrawer' }); },
    },
    window: { matchMedia: () => ({ matches: false }) }, breakpointQuery: () => '(max-width: 640px)',
  });
  const upload = createNewProjectUpload({
    isBlocked: () => Boolean(context.sourceImport),
    saveFiles: async () => { calls.fileSaves++; return uploadAddsSources ? [{ type: 'file', title: 'Uploaded notes', attachmentId: 'uploaded-notes' }] : []; },
    onCreate: sources => uploadAddsSources ? context.appendProjectSources(sources, target) : true,
    onIdle: () => context.renderDeferredOutput(),
  });
  const reset = upload.reset;
  upload.reset = () => { calls.resets++; return reset(); };
  context.newProjectUpload = upload;
  runInContext(production, context, { filename: 'app-link-import-integration.js' });
  function selectFile() {
    get('file-input').files = [{ name: 'Original.txt', size: 12, lastModified: 1 }];
    get('file-input').fire('change');
  }
  return { context, get, pending, addition, calls, upload, selectFile, otherInput, alreadyDisabled, submit: input => context.submitSource(input ?? get('query').value) };
}

test('duplicate submission resolves each pasted URL once and creates one project with the exact metadata', async t => {
  const ui = setup(t);
  ui.get('query').value = `${url}\n${url}`;
  const work = ui.submit();
  assert.equal(ui.calls.resolve.length, 1);
  assert.deepEqual(ui.calls.resolve[0].urls, [url]);
  assert.equal(ui.calls.resolve[0].options.signal.aborted, false);
  assert.equal(await ui.submit(), false);
  assert.equal(ui.calls.resolve.length, 1);
  assert.equal(ui.get('submit').textContent, 'Getting Source Details…');
  assert.equal(ui.get('link-status').textContent, 'Getting source details');
  assert.equal(ui.get('dialog').getAttribute('aria-busy'), 'true');
  assert.equal(ui.get('drop-zone').getAttribute('aria-disabled'), 'true');
  assert.equal(ui.get('query').disabled, true);
  ui.pending.resolve([metadata()]);
  assert.equal(await work, true);
  assert.equal(ui.context.projects.length, 1);
  const project = ui.context.projects[0];
  assert.equal(project.title, title);
  assert.equal(project.kind, 'draft');
  assert.equal(project.awaitingOutput, true);
  assert.equal(project.linkCards, true);
  assert.deepEqual(clone(project.sources), [{ type: 'link', url, title, description: 'A public article description', excerpt: 'A public article description', headlineSource: 'json-ld', metadataStatus: 'resolved', selected: true, addedToCsa: false }]);
  assert.equal(ui.calls.saved.at(-1)[0].sources[0].title, title);
  assert.equal(ui.calls.shown.length, 1);
  assert.equal(ui.context.sourceImport, null);
  assert.equal(ui.get('dialog').open, false);
});

test('source addition uses the captured target and persists metadata through the actual append function', async t => {
  const existing = { id: 'target', title: 'Existing project', sources: [{ type: 'text', title: 'Keep this source', text: 'Saved original' }] };
  const ui = setup(t, { target: 'target', active: 'target', projects: [existing, { id: 'other', title: 'Other', sources: [] }] });
  const work = ui.submit();
  ui.pending.resolve([metadata()]);
  assert.equal(await work, true);
  assert.equal(ui.context.projects.length, 2);
  const target = ui.context.projects.find(project => project.id === 'target');
  assert.equal(target.sources.length, 2);
  assert.equal(target.sources[0].text, 'Saved original');
  assert.equal(target.sources[1].title, title);
  assert.equal(target.sources[1].description, 'A public article description');
  assert.equal(target.sources[1].headlineSource, 'json-ld');
  assert.equal(target.linkCards, undefined);
  assert.equal(target.viewOriginalDraft, undefined);
  assert.equal(ui.context.projects.find(project => project.id === 'other').sources.length, 0);
  assert.equal(ui.context.sourceTargetProjectId, null);
  assert.equal(ui.calls.saved.at(-1).find(project => project.id === 'target').sources[1].title, title);
  assert.deepEqual(ui.calls.shown, ['target']);
});

for (const scenario of ['active changed', 'target changed', 'dialog closed', 'request aborted']) {
  test(`a stale import cannot create a project after ${scenario}`, async t => {
    const ui = setup(t, { active: 'origin' });
    const work = ui.submit();
    if (scenario === 'active changed') ui.context.activeProjectId = 'different';
    if (scenario === 'target changed') ui.context.sourceTargetProjectId = 'different';
    if (scenario === 'dialog closed') ui.get('dialog').close();
    if (scenario === 'request aborted') ui.context.sourceImport.controller.abort();
    ui.pending.resolve([metadata()]);
    assert.equal(await work, false);
    assert.equal(ui.context.projects.length, 0);
    assert.equal(ui.calls.saved.length, 0);
    assert.equal(ui.calls.shown.length, 0);
    assert.equal(ui.context.sourceImport, null);
    assert.equal(ui.get('dialog').getAttribute('aria-busy'), undefined);
    assert.equal(ui.get('submit').textContent, 'Continue');
  });
}

test('a target deleted during fetching receives no sources and is never replaced by a new project', async t => {
  const ui = setup(t, { target: 'target', active: 'target', projects: [{ id: 'target', title: 'Existing', sources: [] }] });
  const work = ui.submit();
  ui.context.projects[0].deletedAt = 10;
  ui.pending.resolve([metadata()]);
  assert.equal(await work, false);
  assert.equal(ui.context.projects.length, 1);
  assert.equal(ui.context.projects[0].sources.length, 0);
  assert.equal(ui.calls.saved.length, 0);
  assert.equal(ui.calls.shown.length, 0);
});

test('success restores prior control states and cannot leave an enabled upload action after its selection was reset', async t => {
  const ui = setup(t);
  ui.selectFile();
  assert.equal(ui.get('selected-files').children.length, 1);
  assert.equal(ui.get('use-material').disabled, false);
  const work = ui.submit();
  assert.equal(ui.upload.isBusy(), true);
  assert.equal(ui.otherInput.disabled, true);
  await ui.get('use-material').fire('click');
  assert.equal(ui.calls.fileSaves, 0, 'file creation cannot overlap the link import');
  ui.pending.resolve([metadata()]);
  assert.equal(await work, true);
  assert.equal(ui.get('selected-files').children.length, 0);
  assert.equal(ui.get('upload-selection').hidden, true);
  assert.equal(ui.get('use-material').disabled, true, 'close reset must win over the prior enabled control snapshot');
  assert.equal(ui.get('file-input').disabled, false);
  assert.equal(ui.otherInput.disabled, false);
  assert.equal(ui.alreadyDisabled.disabled, true);
  assert.equal(ui.get('query').disabled, false);
  assert.equal(ui.get('drop-zone').getAttribute('aria-disabled'), undefined);
  assert.equal(ui.get('link-status').textContent, '');
  assert.equal(ui.calls.resets >= 2, true);
});

test('an interrupted import keeps the open dialog selection intact while restoring control states', async t => {
  const ui = setup(t, { active: 'origin' });
  ui.selectFile();
  const work = ui.submit();
  ui.context.activeProjectId = 'different';
  ui.pending.resolve([metadata()]);
  assert.equal(await work, false);
  assert.equal(ui.get('dialog').open, true);
  assert.equal(ui.get('selected-files').children.length, 1);
  assert.equal(ui.get('use-material').disabled, false);
  assert.equal(ui.get('file-input').disabled, false);
  assert.equal(ui.alreadyDisabled.disabled, true);
});

test('a resolver error still creates readable fallback sources in input order and releases the busy state', async t => {
  const ui = setup(t);
  const second = 'https://news.example.com/a-readable-story.html';
  ui.get('query').value = `${url}\n${second}`;
  const work = ui.submit();
  ui.pending.reject(new Error('Metadata unavailable'));
  assert.equal(await work, true);
  const sources = ui.context.projects[0].sources;
  assert.deepEqual(clone(sources.map(source => source.url)), [url, second]);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].metadataStatus, 'fallback');
  assert.equal(sources[1].title, 'a readable story');
  assert.equal(ui.context.sourceImport, null);
  assert.equal(ui.get('query').disabled, false);
});


test('a draft completing during a headline import is saved without closing the dialog or discarding the new project', async t => {
  const output = { id: 'pending', title: 'Existing pending story', status: 'pending' };
  const original = { id: 'origin', title: 'Existing project', sources: [], outputs: [output], selectedOutputIds: ['pending'], outputProcessing: { ids: ['pending'], openOutputId: 'pending' } };
  const ui = setup(t, { active: 'origin', projects: [original] });
  const work = ui.submit();
  const project = ui.context.projects[0];
  ui.context.finishOutputProcessing(project);
  assert.equal(project.outputs[0].status, 'ready');
  assert.equal(project.outputProcessing, undefined);
  assert.equal(ui.calls.saved.length, 1, 'background completion still persists');
  assert.equal(ui.get('dialog').open, true, 'background refresh must leave the active import dialog open');
  assert.equal(ui.calls.editorCloses, 0);
  assert.deepEqual(ui.calls.shown, []);
  assert.equal(ui.context.deferredOutputProjectId, 'origin');
  ui.pending.resolve([metadata()]);
  assert.equal(await work, true);
  assert.equal(ui.context.projects.length, 2);
  assert.equal(ui.context.projects[0].sources[0].title, title);
  assert.equal(ui.calls.shown.length, 1, 'the new project opens without an old-project refresh stealing focus');
  assert.equal(ui.calls.shown[0], ui.context.projects[0].id);
  assert.equal(ui.context.deferredOutputProjectId, null);
});


test('a shorter draft finishes with a saved pending notice without interrupting a new project headline import', async t => {
  const output = { id: 'pending', title: 'Existing pending story', status: 'pending', editorialDirection: 'Write 750 words' };
  const original = { id: 'origin', title: 'Existing project', sources: [], outputs: [output], selectedOutputIds: ['pending'], outputProcessing: { ids: ['pending'], openOutputId: 'pending', editorialDirections: ['Write 750 words'] } };
  const ui = setup(t, { active: 'origin', projects: [original] });
  const work = ui.submit();
  const project = ui.context.projects[0];
  ui.context.finishOutputProcessing(project);
  assert.equal(project.outputs[0].status, 'ready');
  assert.equal(project.outputProcessing, undefined);
  assert.equal(project.outputs[0].shorterDraftCreated, true);
  assert.equal(project.outputs[0].wordCountNoticePending, true);
  assert.ok(outputWordCount(project.outputs[0]) < 750);
  assert.equal(ui.calls.saved.length, 1, 'The completed draft and pending notice survive a reload');
  assert.equal(ui.calls.saved[0][0].outputs[0].wordCountNoticePending, true);
  assert.equal(ui.get('dialog').open, true);
  assert.equal(ui.calls.editorCloses, 0);
  assert.deepEqual(ui.calls.shown, []);
  assert.equal(ui.context.deferredOutputProjectId, 'origin');
  ui.pending.resolve([metadata()]);
  assert.equal(await work, true);
  assert.equal(ui.calls.shown.length, 1);
  assert.notEqual(ui.calls.shown[0], 'origin', 'The new project stays active when its import finishes');
  assert.equal(project.outputProcessing, undefined);
  assert.equal(project.outputs[0].status, 'ready');
  assert.equal(project.outputs[0].wordCountNoticePending, true, 'The completed draft keeps its notice for the next time it opens');
  assert.equal(ui.context.deferredOutputProjectId, null);
});

const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test('a draft completing during an Add Source upload renders when its busy addition finishes', async t => {
  const output = { id: 'pending', title: 'Existing pending story', status: 'pending', editorialDirection: 'Write 750 words' };
  const original = { id: 'origin', title: 'Existing project', sources: [], outputs: [output], selectedOutputIds: ['pending'], outputProcessing: { ids: ['pending'], openOutputId: 'pending', editorialDirections: ['Write 750 words'] } };
  const ui = setup(t, { target: 'origin', active: 'origin', projects: [original], holdAddition: true, uploadAddsSources: true });
  ui.selectFile();
  const work = ui.get('use-material').fire('click');
  await flush();
  const project = ui.context.projects[0];
  assert.equal(ui.get('dialog').open, false, 'The source addition has already closed its picker');
  assert.equal(ui.upload.isBusy(), true, 'The upload remains busy through the source addition animation');
  assert.deepEqual(ui.calls.shown, ['origin']);
  ui.context.finishOutputProcessing(project);
  assert.equal(project.outputProcessing, undefined);
  assert.equal(project.outputs[0].status, 'ready');
  assert.equal(project.outputs[0].wordCountNoticePending, true);
  assert.equal(ui.context.deferredOutputProjectId, 'origin');
  assert.deepEqual(ui.calls.shown, ['origin'], 'Completion cannot interrupt the upload');
  ui.addition.resolve(true);
  await work;
  await flush();
  assert.equal(ui.upload.isBusy(), false);
  assert.equal(ui.context.deferredOutputProjectId, null);
  assert.deepEqual(ui.calls.shown, ['origin', 'origin'], 'Upload idle resumes the completed editor without another dialog close');
  assert.equal(project.outputs[0].wordCountNoticePending, true, 'The editor still needs to show the notice');
});

test('adding a source closes the picker and waits before changing or saving project sources', async t => {
  const project = { id: 'target', title: 'Existing', sources: [{ type: 'text', title: 'Original', text: 'Keep this' }] };
  const ui = setup(t, { target: 'target', active: 'target', projects: [project], holdAddition: true });
  const work = ui.submit();
  ui.pending.resolve([metadata()]);
  await flush();
  assert.deepEqual(ui.calls.additionWaits, ['target']);
  assert.equal(ui.get('dialog').open, false);
  assert.deepEqual(ui.calls.sourcePanels, ['sources']);
  assert.equal(ui.context.projects[0].sources.length, 1);
  assert.equal(ui.calls.saved.length, 0);
  assert.equal(ui.calls.notifications.length, 0);
  ui.addition.resolve(true);
  assert.equal(await work, true);
  assert.equal(ui.context.projects[0].sources.length, 2);
  assert.deepEqual(ui.calls.sourceRenders, ['target']);
  assert.equal(ui.calls.sourceRenderOptions[0].forNewDraft, true);
  assert.deepEqual(ui.calls.additionCounts, [1]);
  assert.deepEqual(ui.calls.notifications, ['1 source added']);
});

test('source additions finish in their original project without taking over the project opened during loading', async t => {
  const ui = setup(t, { target: 'target', active: 'target', projects: [
    { id: 'target', title: 'Existing', sources: [] }, { id: 'other', title: 'Other', sources: [] },
  ], holdAddition: true });
  const work = ui.submit();
  ui.pending.resolve([metadata()]);
  await flush();
  ui.context.activeProjectId = 'other';
  ui.addition.resolve(true);
  assert.equal(await work, true);
  assert.equal(ui.context.projects[0].sources.length, 1);
  assert.equal(ui.context.projects[1].sources.length, 0);
  assert.equal(ui.context.activeProjectId, 'other');
  assert.deepEqual(ui.calls.shown, ['target'], 'completion does not open the target again');
  assert.deepEqual(ui.calls.sourceRenders, []);
});

test('deleting a project during source loading releases its new documents without reopening it', async t => {
  const ui = setup(t, { target: 'target', active: 'target', projects: [{ id: 'target', title: 'Existing', sources: [] }], holdAddition: true });
  const work = ui.context.appendProjectSources([{ type: 'file', title: 'New document', attachmentId: 'new-document' }], 'target');
  assert.deepEqual(ui.calls.additionWaits, ['target']);
  ui.context.projects[0].deletedAt = 10;
  ui.context.activeProjectId = null;
  ui.addition.resolve(true);
  assert.equal(await work, true);
  assert.equal(ui.context.projects[0].sources.length, 0);
  assert.deepEqual(ui.calls.deletedDocuments, ['new-document']);
  assert.equal(ui.calls.saved.length, 0);
  assert.equal(ui.calls.notifications.length, 0);
});

test('an already-added source does not show a ten-second loading state or duplicate its row', async t => {
  const ui = setup(t, { target: 'target', active: 'target', projects: [{ id: 'target', title: 'Existing', sources: [{ type: 'link', url, title }] }] });
  const work = ui.submit();
  ui.pending.resolve([metadata()]);
  assert.equal(await work, true);
  assert.equal(ui.context.projects[0].sources.length, 1);
  assert.deepEqual(ui.calls.additionWaits, []);
  assert.deepEqual(ui.calls.notifications, []);
  assert.equal(ui.calls.duplicatePopups.length, 1);
  assert.equal(ui.calls.duplicatePopups[0].count, 1);
});


test('a mixed batch adds only new sources then shows the duplicate popup once', async t => {
  const original = { type: 'text', title: 'Original', text: 'Keep this', selected: true };
  const fresh = { type: 'text', title: 'New', text: 'New source' };
  const ui = setup(t, { target: 'target', active: 'target', projects: [{ id: 'target', title: 'Existing', sources: [original] }], holdAddition: true });
  const work = ui.context.appendProjectSources([original, fresh, fresh], 'target');
  assert.equal(ui.context.projects[0].sources.length, 1);
  ui.addition.resolve(true);
  assert.equal(await work, true);
  assert.equal(ui.context.projects[0].sources.length, 2);
  assert.deepEqual(ui.calls.notifications, ['1 source added']);
  assert.equal(ui.calls.duplicatePopups.length, 1);
  assert.equal(ui.calls.duplicatePopups[0].count, 2);
});

test('duplicate documents discard only the unused new upload and preserve the saved attachment', async t => {
  const original = { type: 'file', title: 'Notes.pdf', attachmentId: 'saved-file' };
  const ui = setup(t, { target: 'target', active: 'target', projects: [{ id: 'target', title: 'Existing', sources: [original] }] });
  assert.equal(await ui.context.appendProjectSources([{ ...original, attachmentId: 'unused-upload' }, original], 'target'), true);
  assert.deepEqual(ui.calls.deletedDocuments, ['unused-upload']);
  assert.equal(ui.context.projects[0].sources.length, 1);
  assert.equal(ui.context.projects[0].sources[0].attachmentId, 'saved-file');
  assert.equal(ui.calls.duplicatePopups[0].count, 2);
  assert.deepEqual(ui.calls.additionWaits, []);
});


test('a multi-source import passes only the unique new-source count to the animation and stages the added selection', async t => {
  const duplicate = { type: 'text', title: 'Existing', text: 'Existing source' };
  const fresh = { type: 'text', title: 'New one', text: 'New one' };
  const second = { type: 'text', title: 'New two', text: 'New two' };
  const ui = setup(t, { target: 'target', active: 'target', projects: [{ id: 'target', title: 'Project', sources: [duplicate] }], holdAddition: true });
  const work = ui.context.appendProjectSources([duplicate, fresh, fresh, second], 'target');
  assert.deepEqual(ui.calls.additionCounts, [2]);
  ui.addition.resolve(true);
  assert.equal(await work, true);
  assert.equal(ui.context.projects[0].sources.length, 3);
  assert.equal(ui.context.projects[0].sources[1].selected, true);
  assert.equal(ui.context.projects[0].sources[2].selected, true);
  assert.equal(ui.calls.sourceRenderOptions[0].forNewDraft, true);
});


test('a new pasted-link project opens Project Sources before loading and selects every added source', async t => {
  const ui = setup(t, { holdAddition: true });
  const second = 'https://example.com/second-story';
  const work = ui.submit(`${url}\n${second}`);
  ui.pending.resolve([metadata(), metadata(second, 'Second story')]);
  await flush();
  const project = ui.context.projects[0];
  assert.equal(project.title, title);
  assert.deepEqual(clone(project.sources), [], 'source rows wait for the adding animation');
  assert.deepEqual(ui.calls.shown, [project.id], 'open the new workspace once');
  assert.deepEqual(ui.calls.sourcePanels, ['sources']);
  assert.deepEqual(ui.calls.additionCounts, [2]);
  assert.equal(ui.get('dialog').open, false);
  assert.ok(ui.context.sourceImport);
  ui.addition.resolve(true);
  assert.equal(await work, true);
  assert.deepEqual(clone(project.sources.map(source => [source.url, source.selected])), [[url, true], [second, true]]);
  assert.equal(ui.calls.sourceRenderOptions[0].forNewDraft, true);
  assert.equal(project.sourceStory, undefined, 'import does not generate a draft');
});

test('adding a link preserves the current draft and its captured source snapshots', async t => {
  const output = { id: 'saved-draft', title: 'Saved draft', status: 'ready', draftText: 'Keep my edits.', sourceSnapshots: [{ type: 'text', title: 'Captured', text: 'Original material' }] };
  const project = { id: 'target', title: 'Existing story', sources: [], outputs: [output], selectedOutputId: output.id, viewOriginalDraft: false };
  const ui = setup(t, { target: project.id, active: project.id, projects: [project] });
  const work = ui.submit();
  ui.pending.resolve([metadata()]);
  assert.equal(await work, true);
  const saved = ui.context.projects[0];
  assert.equal(saved.selectedOutputId, output.id);
  assert.equal(saved.viewOriginalDraft, false);
  assert.deepEqual(clone(saved.outputs), [output]);
});


test('a topic opens the search workspace with empty Sources and its drawer closed', async t => {
  const ui = setup(t);
  assert.equal(await ui.submit('  Local   school openings  '), true);
  assert.equal(ui.get('dialog').open, false);
  assert.equal(ui.calls.resolve.length, 0);
  assert.equal(ui.context.projects.length, 1);
  const result = ui.context.projects[0];
  assert.equal(result.kind, 'draft');
  assert.equal(result.dashboard, true);
  assert.equal(result.awaitingOutput, true);
  assert.equal(result.linkCards, true);
  assert.equal(result.title, 'Local school openings');
  assert.equal(result.searchQuery, 'Local school openings');
  assert.deepEqual(clone(result.sources), []);
  assert.deepEqual(ui.calls.saved.at(-1)[0], clone(result), 'the query and empty source list persist before opening the workspace');
  assert.deepEqual(ui.calls.navigation, [
    { action: 'close', name: 'sources', restoreFocus: false, options: { animate: false } },
    { action: 'closeDrawer' },
    { action: 'show', id: result.id },
  ]);
  assert.deepEqual(ui.calls.shown, [result.id]);
  assert.deepEqual(ui.calls.searches, []);
  assert.deepEqual(ui.calls.resultDisplays, []);
  assert.deepEqual(ui.calls.sourcePanels, []);
  assert.deepEqual(ui.calls.additionWaits, []);
  assert.deepEqual(ui.calls.notifications, [], 'viewing results must not announce that sources were added');
});

test('a repeated topic creates a fresh workspace without changing earlier searches or drafts', async t => {
  const previousSearch = { id: 'matching-search', title: 'School Openings', createdAt: 1, kind: 'search', dashboard: false, sources: [{ type: 'search', title: 'School Openings' }], selectedArticleIds: ['article-2'], addedArticleIds: ['article-2'] };
  const previousDraft = {
    id: 'matching-draft', title: 'School openings', kind: 'draft', dashboard: true,
    sources: [{ type: 'text', title: 'Original source', text: 'Keep this source', selected: false }],
    toolPreferences: { format: 'standard', audience: 'general', voice: '' },
    outputs: [{ id: 'saved-output', title: 'Edited article', draftText: 'Keep my edits', status: 'ready' }],
    selectedOutputId: 'saved-output', editorialDirection: 'Keep my instructions',
  };
  const ui = setup(t, { projects: [previousSearch, previousDraft] });
  assert.equal(await ui.submit('school openings'), true);
  const first = clone(ui.context.projects[0]);
  assert.equal(first.kind, 'draft');
  assert.equal(first.dashboard, true);
  assert.notEqual(first.id, previousSearch.id);
  assert.notEqual(first.id, previousDraft.id);
  assert.equal(await ui.submit('school openings'), true);
  const second = ui.context.projects[0];
  assert.notEqual(second.id, first.id);
  assert.equal(ui.context.projects.length, 4);
  assert.deepEqual(clone(ui.context.projects.slice(1)), [first, previousSearch, previousDraft]);
  assert.deepEqual(ui.calls.shown, [first.id, second.id]);
  assert.deepEqual(ui.calls.searches, []);
  assert.deepEqual(ui.calls.resultDisplays, []);
  assert.equal(ui.calls.resolve.length, 0);
});

test('archived and deleted topic searches stay unchanged when a fresh draft workspace opens', async t => {
  const sources = [{ type: 'search', title: 'School openings' }];
  const prior = [
    { id: 'archived-search', sources, kind: 'search', archivedAt: 1 },
    { id: 'deleted-search', sources, kind: 'search', deletedAt: 1 },
  ];
  const ui = setup(t, { projects: prior });
  assert.equal(await ui.submit('School openings'), true);
  assert.equal(ui.context.projects.length, 3);
  const created = ui.context.projects[0];
  assert.equal(created.kind, 'draft');
  assert.equal(created.dashboard, true);
  assert.notEqual(created.id, 'archived-search');
  assert.notEqual(created.id, 'deleted-search');
  assert.deepEqual(clone(ui.context.projects.slice(1)), prior);
  assert.deepEqual(ui.calls.shown, [created.id]);
});

test('an Add Source topic routes its query to the captured project without creating a project', async t => {
  const existing = { id: 'target-project', kind: 'draft', sources: [] };
  const ui = setup(t, { projects: [existing], active: existing.id, target: existing.id });
  assert.equal(await ui.submit('  Local school openings  '), true);
  assert.deepEqual(ui.calls.searches, [{ query: 'Local school openings', projectId: existing.id }]);
  assert.equal(ui.context.sourceTargetProjectId, existing.id);
  assert.equal(ui.context.projects.length, 1);
  assert.equal(ui.get('dialog').open, false);
  assert.deepEqual(ui.calls.shown, []);
  assert.equal(ui.calls.resolve.length, 0);
});

test('invalid mixed input and a missing Add Source target cannot open topic results', async t => {
  const ui = setup(t, { target: 'missing-project' });
  assert.equal(await ui.submit('School openings'), false);
  ui.context.sourceTargetProjectId = null;
  for (const input of ['School openings https://example.com/news', 'https://', '   ']) {
    assert.equal(await ui.submit(input), false);
  }
  assert.deepEqual(ui.calls.searches, []);
  assert.deepEqual(ui.calls.shown, []);
  assert.equal(ui.context.projects.length, 0);
  assert.equal(ui.calls.resolve.length, 0);
  assert.equal(ui.get('dialog').open, true);
});

test('starter validation enables topics and links but explains mixed or malformed URLs', t => {
  const ui = setup(t);
  for (const value of ['Local school openings', url]) {
    ui.get('query').value = value;
    assert.equal(ui.context.updateStarterInput(), true);
    assert.equal(ui.get('submit').disabled, false);
    assert.equal(ui.get('query').getAttribute('aria-invalid'), 'false');
    assert.equal(ui.get('query').validityMessage, '');
    assert.equal(ui.get('link-error').hidden, true);
  }
  ui.get('query').value = `School openings ${url}`;
  assert.equal(ui.context.updateStarterInput(), false);
  assert.equal(ui.get('submit').disabled, true);
  assert.equal(ui.get('query').getAttribute('aria-invalid'), 'true');
  assert.match(ui.get('query').validityMessage, /Keep topics and links separate/);
  assert.equal(ui.get('link-error').hidden, false);
  ui.get('query').value = '';
  assert.equal(ui.context.updateStarterInput(), false);
  assert.equal(ui.get('query').getAttribute('aria-invalid'), 'false');
  assert.equal(ui.get('link-error').hidden, true);
});

test('topic submission cannot interrupt a source import already in progress', async t => {
  const ui = setup(t);
  ui.context.sourceImport = { controller: new AbortController() };
  assert.equal(await ui.submit('Local school openings'), false);
  assert.equal(ui.get('dialog').open, true);
  assert.equal(ui.context.projects.length, 0);
  assert.deepEqual(ui.calls.searches, []);
  assert.equal(ui.calls.resolve.length, 0);
});


for (const addingSources of [false, true]) {
  test(`entering ${addingSources ? 'Add Source' : 'standalone'} search closes the persistent mobile Sources panel before showing results`, () => {
    const nodes = new Map();
    const get = selector => {
      if (!nodes.has(selector)) {
        const node = new Control();
        node.focus = () => {};
        nodes.set(selector, node);
      }
      return nodes.get(selector);
    };
    let sourcesOpen = true;
    let drawerOpen = true;
    const closures = [];
    const shown = [];
    const saved = [];
    let flushed = 0;
    const targetProject = { id: 'original-project', title: 'Existing project', kind: 'draft', sources: [], outputs: [] };
    const searchProject = { id: 'topic-search', title: 'School openings', kind: 'search', sources: [{ type: 'search', title: 'School openings' }] };
    const context = createContext({
      crypto: { randomUUID }, projects: [searchProject, targetProject], activeProjectId: 'original-project', sourceTargetProjectId: 'original-project', sampleSearchSources, sourceIdentityKey,
      document: { body: get('body') }, $: get,
      window: { matchMedia: () => ({ matches: true }), scrollTo() {} },
      closeComposer() {}, closeProfile() {},
      richEditor: { flush() { flushed++; } },
      saveProjects() { saved.push(clone(targetProject)); },
      showEditorProject(project) {
        assert.equal(sourcesOpen, false, 'Sources must be closed before the existing workspace is shown');
        assert.equal(drawerOpen, false, 'the left drawer must be closed before the existing workspace is shown');
        get('body').classList.add('showing-composer');
        shown.push({ project: clone(project), options: { workspace: true } });
      },
      railNavigation: {
        // Sources intentionally survives transient-panel cleanup on mobile.
        closeTransient() {},
        closeDrawer() {
          assert.equal(sourcesOpen, false, 'close Sources before collapsing the drawer');
          drawerOpen = false;
        },
        close(name, restoreFocus, options) {
          closures.push({ name, restoreFocus, options: clone(options) });
          if (name === 'sources') sourcesOpen = false;
        },
      },
      searchExperience: {
        show(project, options) {
          assert.equal(sourcesOpen, false, 'Sources must be gone when results appear');
          shown.push({ project: clone(project), options });
        },
      },
    });
    runInContext(productionFunction('function setWorkspaceSearchQuery(', '\nfunction startSearch(') + '\n' + productionFunction('function showSourceAdditionResults(', '\nfunction renderSourceStory('), context);
    if (addingSources) context.showSourceAdditionResults('School openings', 'original-project');
    else context.showProject('topic-search');
    assert.deepEqual(closures, [{ name: 'sources', restoreFocus: false, options: { animate: false } }]);
    assert.equal(shown.length, 1);
    assert.equal(get('body').classList.contains('showing-results'), !addingSources);
    if (addingSources) {
      assert.equal(shown[0].project.id, targetProject.id);
      assert.equal(shown[0].project.searchQuery, 'School openings');
      assert.equal(shown[0].project.sourceSearchOpen, true);
      assert.equal(shown[0].project.viewOriginalDraft, true);
      assert.equal(shown[0].options.workspace, true);
      assert.equal(get('body').classList.contains('showing-composer'), true);
      assert.equal(context.sourceTargetProjectId, null);
      assert.equal(drawerOpen, false);
      assert.equal(context.projects.length, 2);
      assert.deepEqual(saved, [clone(targetProject)]);
      assert.equal(flushed, 1);
    } else {
      assert.equal(shown[0].project.id, 'topic-search');
      assert.deepEqual(saved, []);
    }
  });
}


function searchDraftCallbacks(projects = []) {
  const calls = [];
  const context = createContext({
    projects, sourceTargetProjectId: 'unrelated-project',
    createSearchExperience: callbacks => callbacks,
    titleFrom: value => value.trim(),
    createProject(sources, options) { calls.push({ action: 'create', sources: clone(sources), options: clone(options) }); },
    async appendProjectSources(sources, projectId) { calls.push({ action: 'append', sources: clone(sources), projectId }); },
    railNavigation: {
      close(name, restoreFocus, options) { calls.push({ action: 'close', name, restoreFocus, options: clone(options) }); },
      closeDrawer() { calls.push({ action: 'closeDrawer' }); },
    },
  });
  const callbacks = runInContext(productionFunction('const searchExperience = createSearchExperience(', "\n$('#draft-text').addEventListener") + '\nsearchExperience;', context);
  return { callbacks, calls };
}

const selectedSearchArticle = { title: 'Library opening plans', source: 'Local Journal', date: '2026-11-02', paragraphs: ['The library plans to reopen.', 'The second paragraph adds details.'] };
const selectedSearchSource = { type: 'text', title: selectedSearchArticle.title, text: 'Fictional sample article · Local Journal · 2026-11-02\n\nThe library plans to reopen.\n\nThe second paragraph adds details.' };

test('Draft from search opens the source-first workspace with Sources and its drawer closed', async () => {
  const ui = searchDraftCallbacks();
  await ui.callbacks.onDraft({ query: 'Library reopening', articles: [selectedSearchArticle], editorialDirection: 'Focus on the reopening date', sourceProjectId: null });
  assert.deepEqual(ui.calls, [
    { action: 'close', name: 'sources', restoreFocus: false, options: { animate: false } },
    { action: 'closeDrawer' },
    { action: 'create', sources: [selectedSearchSource], options: { title: 'Library reopening', kind: 'draft', awaitingOutput: true, editorialDirection: 'Focus on the reopening date', linkCards: true } },
  ]);
});

test('Add Sources from search appends to its captured project instead of opening a new workspace', async () => {
  const ui = searchDraftCallbacks([{ id: 'original-project', sources: [] }]);
  await ui.callbacks.onDraft({ query: 'Library reopening', articles: [selectedSearchArticle], editorialDirection: '', sourceProjectId: 'original-project' });
  assert.deepEqual(ui.calls, [{ action: 'append', sources: [selectedSearchSource], projectId: 'original-project' }]);
});
