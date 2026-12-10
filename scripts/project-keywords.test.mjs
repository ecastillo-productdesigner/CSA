import test from 'node:test';
import assert from 'node:assert/strict';
import { isOwnMaterialProject, requiresProjectKeywords, projectKeywords, hasRequiredKeywords, metadataWithProjectKeywords, draftKeywordContext, captureDraftKeywords, saveProjectKeywords, migrateAppliedProjectKeywords } from '../dist/project-keywords.js';
import { sampleVariant } from '../dist/outputs.js';

const raw = '  Luka Dončić, Dallas Mavericks , NBA Awards  ';
const ownProject = overrides => ({ id: 'project-a', ownMaterialOutputId: 'original', keywordsRequired: true, keywords: '', outputs: [], ...overrides });

test('only Trend Hunter projects started from own material require the prompt', () => {
  for (const project of [ownProject(), { startedFromOwnMaterial: true }]) {
    assert.equal(isOwnMaterialProject(project), true);
    assert.equal(requiresProjectKeywords(project, 'Trend Hunter'), true);
    for (const role of ['Lifestyle & Entertainment', 'Journalist', 'eCommerce', '', null]) {
      assert.equal(requiresProjectKeywords(project, role), false);
      assert.equal(hasRequiredKeywords(project, role), true);
    }
    assert.equal(hasRequiredKeywords(project, 'Trend Hunter'), false);
    assert.equal(hasRequiredKeywords({ ...project, keywords: raw }, 'Trend Hunter'), true);
  }
});

test('adding own material to search or link projects never changes their origin', () => {
  for (const project of [undefined, null, {}, { outputs: [{ ownMaterial: true }] }, { keywordsRequired: true, outputs: [{ ownMaterial: true }] }]) {
    assert.equal(isOwnMaterialProject(project), false);
    assert.equal(requiresProjectKeywords(project, 'Trend Hunter'), false);
    assert.equal(hasRequiredKeywords(project, 'Trend Hunter'), true);
  }
});

test('metadata opt-in uses the persisted requirement instead of inferring it from own material', () => {
  assert.equal(requiresProjectKeywords({ keywordsRequired: true }), true);
  for (const project of [{}, { ownMaterialOutputId: 'original' }, { startedFromOwnMaterial: true }, { outputs: [{ ownMaterial: true }] }]) {
    assert.equal(requiresProjectKeywords(project), false);
    assert.equal(hasRequiredKeywords(project), true);
  }
});

test('required input rejects empty, comma-only and invisible keyword values without normalizing valid input', () => {
  for (const keywords of ['', ' ', ',,', ' , \n, ', '\u200B,\u200C,\u200D,\u2060,\uFEFF', null, undefined]) {
    const project = ownProject({ keywords });
    assert.equal(hasRequiredKeywords(project), false);
    assert.equal(hasRequiredKeywords(project, 'Trend Hunter'), false);
  }
  for (const keywords of [raw, 'Topic,, ,', '台北', 'one keyword']) {
    const project = ownProject({ keywords });
    assert.equal(projectKeywords(project), keywords);
    assert.equal(hasRequiredKeywords(project), true);
  }
});

test('project-wide manual input replaces only SEO keywords and rendering never mutates metadata', () => {
  const metadata = { author: 'Reporter', seoTitle: 'Story', seoKeywords: 'automatic, terms' };
  const project = ownProject({ keywords: raw });
  const output = { keywordsRequired: true, keywords: 'Old per-draft terms' };
  const before = structuredClone({ project, output, metadata });
  assert.equal(draftKeywordContext(project, output), project);
  assert.equal(draftKeywordContext(project, { keywords: '' }), project);
  assert.deepEqual(metadataWithProjectKeywords(metadata, project, output), { ...metadata, seoKeywords: raw });
  assert.equal(metadataWithProjectKeywords(metadata, ownProject(), output).seoKeywords, metadata.seoKeywords);
  assert.deepEqual({ project, output, metadata }, before);
  assert.deepEqual(metadataWithProjectKeywords(metadata, { ownMaterialOutputId: 'original' }, output), metadata);
  assert.deepEqual(metadataWithProjectKeywords(metadata, { keywords: 'Unused draft form' }), metadata);
});

test('legacy empty requirement flags preserve automatic SEO for other roles', () => {
  const metadata = { seoKeywords: 'museum, exhibit, wildlife', seoTitle: 'Museum exhibit' };
  for (const keywords of ['', ' , \u200B, ', undefined]) {
    const project = ownProject({ keywords, outputs: [{ status: 'ready', metadata: { ...metadata } }] });
    assert.equal(requiresProjectKeywords(project, 'Journalist'), false);
    assert.deepEqual(metadataWithProjectKeywords(metadata, project), metadata);
    captureDraftKeywords(project);
    assert.deepEqual(project.outputs[0].metadata, metadata);
  }
});

test('saving keywords updates original, queued, generated and sent outputs without changing exported history', () => {
  const signature = JSON.stringify(['Sent title', [{ insert: 'Sent text.\n' }], '', { keywords: 'Last sent keywords' }]);
  const outputs = [
    { id: 'original', ownMaterial: true, metadata: { author: 'Reporter' } },
    { id: 'queued', status: 'pending', keywords: 'Old queued value' },
    { id: 'generated', status: 'ready', keywords: '', metadata: { seoKeywords: 'Old SEO' } },
    { id: 'sent', status: 'ready', cmsSentAt: 100, cmsSentContent: signature, cmsDraftId: 'stored-preview' },
  ];
  const project = ownProject({ selectedOutputId: 'generated', outputs, metadata: { author: 'Reporter' } });
  assert.equal(saveProjectKeywords(project, raw), true);
  assert.equal(projectKeywords(project), raw);
  assert.equal(project.keywordsComposerVersion, 2);
  assert.equal(project.metadata.seoKeywords, raw);
  assert.equal(project.metadata.author, 'Reporter');
  assert.equal(hasRequiredKeywords(project, 'Trend Hunter'), true);
  for (const output of outputs) {
    assert.equal(output.keywords, raw);
    assert.equal(output.keywordsRequired, true);
    assert.equal(output.metadata.seoKeywords, raw);
  }
  assert.equal(outputs[0].metadata.author, 'Reporter');
  assert.equal(outputs[3].cmsSentContent, signature);
  assert.equal(outputs[3].cmsDraftId, 'stored-preview');
  assert.equal(outputs[3].cmsSentAt, 100);
  assert.equal(saveProjectKeywords(null, raw), false);
});

test('editing project keywords updates every existing draft and all subsequently queued drafts', () => {
  const project = ownProject({ sources: [], outputs: [] });
  saveProjectKeywords(project, raw);
  const first = sampleVariant(project, []);
  project.outputs.push(first);
  const secondRaw = 'Museums,, Local Families, 台北 ';
  saveProjectKeywords(project, secondRaw);
  const second = sampleVariant(project, []);
  project.outputs.push(second);
  for (const output of project.outputs) {
    assert.equal(output.keywords, secondRaw);
    assert.equal(output.metadata.seoKeywords, secondRaw);
    assert.equal(metadataWithProjectKeywords({}, project, output).seoKeywords, secondRaw);
  }
  assert.equal(project.keywords, secondRaw, 'Queuing a draft never consumes the project keywords');
  const automatic = sampleVariant({ ownMaterialOutputId: 'material', sources: [], outputs: [] }, []);
  assert.equal(Object.hasOwn(automatic, 'keywords'), false);
  assert.equal(Object.hasOwn(automatic, 'keywordsRequired'), false);
});

test('capture compatibility synchronizes older snapshots instead of freezing per-draft values', () => {
  const outputs = [{ keywords: 'Older' }, { keywords: '' }, null, { metadata: { author: 'Reporter' } }];
  const project = ownProject({ keywords: raw, outputs });
  captureDraftKeywords(project);
  for (const output of outputs.filter(Boolean)) assert.equal(output.keywords, raw);
  assert.equal(outputs[3].metadata.author, 'Reporter');
  const automatic = { metadata: { seoKeywords: 'automatic terms' } };
  captureDraftKeywords({ ownMaterialOutputId: 'original', outputs: [automatic] });
  assert.equal(Object.hasOwn(automatic, 'keywords'), false);
  assert.equal(automatic.metadata.seoKeywords, 'automatic terms');
});

test('migration retains valid project input and consolidates older snapshots without clearing it', () => {
  const project = ownProject({ keywords: raw, keywordsComposerVersion: 1, outputs: [
    { id: 'selected', keywords: 'Previous keywords', status: 'ready' },
    { id: 'queued', keywords: '', status: 'pending' },
  ], selectedOutputId: 'selected' });
  assert.equal(migrateAppliedProjectKeywords(project), true);
  assert.equal(project.keywords, raw);
  assert.equal(project.keywordsComposerVersion, 2);
  for (const output of project.outputs) assert.equal(output.keywords, raw);
  const restored = structuredClone(project);
  assert.equal(migrateAppliedProjectKeywords(restored), false);
  assert.deepEqual(restored, project);
});

test('migration recovers the selected manual snapshot after the old composer was reset', () => {
  for (const keywords of ['', ' , \u200B, ', undefined]) {
    const project = ownProject({ keywords, keywordsComposerVersion: 1, selectedOutputId: 'selected', outputs: [
      { id: 'selected', status: 'ready', processedAt: 20, keywords: raw },
      { id: 'newer', status: 'ready', processedAt: 30, keywords: 'Newer other draft' },
      { id: 'queued', status: 'pending' },
    ] });
    assert.equal(migrateAppliedProjectKeywords(project), true);
    assert.equal(project.keywords, raw);
    for (const output of project.outputs) assert.equal(output.metadata.seoKeywords, raw);
  }
});

test('migration falls back to the newest ready or sent manual snapshot', () => {
  const project = ownProject({ keywordsComposerVersion: 1, selectedOutputId: 'empty', outputs: [
    { id: 'empty', keywords: '', metadata: { seoKeywords: 'Stale terms' } },
    { id: 'generated', status: 'ready', processedAt: 20, keywords: 'Earlier generated keywords' },
    { id: 'sent', cmsSentAt: 30, keywordsRequired: true, metadata: { seoKeywords: raw } },
    { id: 'queued', status: 'pending', createdAt: 50, keywords: 'Queued terms' },
    { id: 'deleted', status: 'ready', processedAt: 60, deletedAt: 70, keywords: 'Deleted terms' },
  ] });
  migrateAppliedProjectKeywords(project);
  assert.equal(project.keywords, raw);
  assert.equal(project.keywordsComposerVersion, 2);
});

test('legacy completed drafts without status can supply their manual snapshot', () => {
  for (const content of [{ draftText: 'Legacy generated story.' }, { document: { ops: [{ insert: 'Legacy story.\n' }] } }]) {
    const project = ownProject({ outputs: [{ id: 'legacy', keywords: raw, ...content }] });
    migrateAppliedProjectKeywords(project);
    assert.equal(project.keywords, raw);
  }
});

test('migration never treats automatic SEO or an explicitly empty snapshot as supplied keywords', () => {
  for (const output of [
    { id: 'automatic', status: 'ready', metadata: { seoKeywords: 'extracted, automatic' } },
    { id: 'empty', status: 'ready', keywordsRequired: true, keywords: '', metadata: { seoKeywords: 'stale, automatic' } },
    { id: 'pending', status: 'pending', keywords: raw },
    { id: 'canceled', status: 'canceled', draftText: 'Unfinished', keywords: raw },
  ]) {
    const project = ownProject({ outputs: [output] });
    const beforeOutput = structuredClone(output);
    migrateAppliedProjectKeywords(project);
    assert.equal(project.keywords, '');
    assert.deepEqual(output, beforeOutput);
  }
});

test('migration preserves automatic own-material projects without enabling manual SEO', () => {
  const project = { ownMaterialOutputId: 'original', outputs: [{ id: 'original', status: 'ready', metadata: { seoKeywords: 'automatic, terms' } }] };
  migrateAppliedProjectKeywords(project);
  assert.equal(project.keywordsComposerVersion, 2);
  assert.equal(requiresProjectKeywords(project), false);
  assert.equal(Object.hasOwn(project, 'keywords'), false);
  assert.equal(project.outputs[0].metadata.seoKeywords, 'automatic, terms');
  for (const unrelated of [undefined, null, {}, { keywords: raw }, { outputs: [{ keywords: raw, ownMaterial: true }] }]) {
    const before = structuredClone(unrelated);
    assert.equal(migrateAppliedProjectKeywords(unrelated), false);
    assert.deepEqual(unrelated, before);
  }
});

test('legacy own-material manual input can restore persisted opt-in when its flag was missing', () => {
  const project = { ownMaterialOutputId: 'original', selectedOutputId: 'draft', outputs: [{ id: 'draft', keywords: raw }] };
  migrateAppliedProjectKeywords(project);
  assert.equal(project.keywordsRequired, true);
  assert.equal(project.keywords, raw);
  assert.equal(project.metadata.seoKeywords, raw);
});
