// Project keywords are shared by every draft. The UI passes the active role
// when deciding whether to prompt; saved metadata uses the persisted opt-in.
export function isOwnMaterialProject(project) {
  return Boolean(project?.startedFromOwnMaterial === true || project?.ownMaterialOutputId);
}

export function requiresProjectKeywords(project, role) {
  if (role !== undefined) return role === 'Trend Hunter' && isOwnMaterialProject(project);
  return project?.keywordsRequired === true;
}

export function projectKeywords(project) {
  return typeof project?.keywords === 'string' ? project.keywords : '';
}

function hasKeyword(value) {
  return typeof value === 'string' && value.split(',')
    .some(keyword => keyword.replace(/[\s\u200B-\u200D\u2060\uFEFF]/gu, '').length > 0);
}

export function hasRequiredKeywords(project, role) {
  return !requiresProjectKeywords(project, role) || hasKeyword(projectKeywords(project));
}

// Kept for callers that previously read an individual draft's snapshot.
// Historical values are consolidated during migration, never during rendering.
export function draftKeywordContext(project, _output) {
  return project;
}

export function metadataWithProjectKeywords(metadata, project, _output) {
  return { ...metadata, ...(requiresProjectKeywords(project) && hasKeyword(projectKeywords(project)) ? { seoKeywords: projectKeywords(project) } : {}) };
}

export function captureDraftKeywords(project, outputs = project?.outputs || []) {
  if (!requiresProjectKeywords(project) || !Array.isArray(outputs)) return;
  for (const output of outputs) {
    if (!output || typeof output !== 'object') continue;
    output.keywordsRequired = true;
    output.keywords = projectKeywords(project);
    output.metadata = metadataWithProjectKeywords(output.metadata, project);
  }
}

export function saveProjectKeywords(project, value) {
  if (!project || typeof project !== 'object' || Array.isArray(project)) return false;
  project.keywordsRequired = true;
  project.keywords = typeof value === 'string' ? value : '';
  project.keywordsComposerVersion = 2;
  project.metadata = metadataWithProjectKeywords(project.metadata, project);
  captureDraftKeywords(project);
  return true;
}

function manualSnapshot(output) {
  // An explicit empty snapshot must not revive stale generated SEO metadata.
  if (typeof output?.keywords === 'string') return output.keywords;
  return output?.keywordsRequired === true && typeof output.metadata?.seoKeywords === 'string'
    ? output.metadata.seoKeywords : '';
}

function snapshotTime(output) {
  return Math.max(0, ...[output.cmsSentAt, output.processedAt, output.updatedAt, output.createdAt]
    .filter(value => Number.isFinite(value) && value > 0));
}

// December's composer cleared applied input and kept per-draft snapshots.
// Recover that manual input once, then use one authoritative project value.
export function migrateAppliedProjectKeywords(project) {
  if (!project || project.keywordsComposerVersion === 2
    || (!requiresProjectKeywords(project) && !isOwnMaterialProject(project))) return false;
  const outputs = (Array.isArray(project.outputs) ? project.outputs : [])
    .filter(output => output && typeof output === 'object' && !output.deletedAt);
  let keywords = projectKeywords(project);
  if (!hasKeyword(keywords)) {
    const selected = outputs.find(output => output.id === project.selectedOutputId);
    keywords = manualSnapshot(selected);
    if (!hasKeyword(keywords)) {
      keywords = outputs
        .map((output, index) => ({ output, index }))
        .filter(({ output }) => (Number.isFinite(output.cmsSentAt) && output.cmsSentAt > 0)
          || output.status === 'ready'
          || (!output.status && (output.document || output.draftText)))
        .filter(({ output }) => hasKeyword(manualSnapshot(output)))
        .sort((a, b) => snapshotTime(b.output) - snapshotTime(a.output) || b.index - a.index)
        .map(({ output }) => manualSnapshot(output))[0] || '';
    }
  }
  if (hasKeyword(keywords)) saveProjectKeywords(project, keywords);
  else project.keywordsComposerVersion = 2;
  return true;
}
