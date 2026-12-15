import { createEditorExpansion } from './editor-expansion.js?v=20261215-expand-content';
import { normalizeCmsExportMetadata } from './cms-export-metadata.js?v=20261210-export-options';
import { metadataWithProjectKeywords, captureDraftKeywords, migrateAppliedProjectKeywords, saveProjectKeywords } from './project-keywords.js?v=20261210-project-keywords';
import { createKeywordsField } from './keywords-field.js?v=20261211-project-settings-copy';
import { createCmsPreviewRecord, readCmsPreviewRecord, saveCmsPreviewRecord, cmsPreviewUrl } from './cms-preview-model.js?v=20261210-export-options';
import { createAudienceSimilarityLoading } from './audience-similarity-loading.js?v=20261215-panel-scroll';
import { prepareAudienceSimilarities } from './audience-similarity-summary.js?v=20261123-score-first';
import { createAudienceSimilarityDialog } from './audience-similarity-dialog.js?v=20261210-similarity-recalculate';
import { buildEditorialPlans, applyEditorialPlan } from './editorial-plans.js?v=20261119-trend-hunter';
import { createEditorialPlanReview } from './editorial-plan-review.js?v=20261214-planning-fields';
import { INITIAL_DRAFT_WORD_LIMIT, requestedEditorialWordCount } from './editorial-word-count.js?v=20261111-word-count-notice';
import { syncOwnMaterialSource } from './own-material-source.js?v=20261106-material-tabs';
import { listSavedDraftSetups, saveDraftSetup, removeSavedDraftSetup, applySavedDraftSetup, clearSavedDraftSetup } from './saved-draft-setups.js?v=20261119-trend-hunter';
import { createSavedDrafts } from './saved-drafts.js?v=20261120-chip-tooltips';
import { partitionSourceAdditions, sourceIdentityKey, findDuplicateSource } from './source-model.js?v=20261106-own-material-source';
import { createSourceAlreadyAddedDialog } from './source-already-added.js?v=20261026-drafting-card-size';
import { createToast } from './toast.js?v=20261027-toast-timing';
import { updatePresetPreferences } from './preset-settings.js?v=20261120-chip-tooltips';
import { normalizeWordCount, setProjectWordCount } from './variant-word-count.js?v=20261026-drafting-card-size';
import { tokenNumber, breakpointQuery } from './design-system/runtime.js?v=20261029-revision-indicator-location';
import { createIcon as icon } from './icons.js?v=20261026-drafting-card-size';
import { formatSourceLinks, sourceLinkArticles } from './source-links.js?v=20261026-drafting-card-size';
import { resolveArticleMetadata } from './article-metadata.js?v=20261026-drafting-card-size';
import { createPanelDisclosure } from './panel-disclosure.js?v=20261026-drafting-card-size';
import { createTabPanelTransition } from './tab-panel-transition.js?v=20261026-drafting-card-size';
import { bindTabSelection } from './selection-controls.js?v=20261026-drafting-card-size';
import { removeVariant, restoreVariant } from './variant-deletion.js?v=20261120-chip-tooltips';
import { createRoleSelector } from './role-selector.js?v=20261118-optional-plans';
import { createProfile } from './profile.js?v=20261026-drafting-card-size';
import { createSearchExperience, sampleSearchSources } from './search.js?v=20261106-multi-publications';
import { classifyProjectSearchInput } from './project-search-input.js?v=20261102-topic-search';
import { createDashboard, normalizeProjectTitles, projectTitleFromSources } from './dashboard.js?v=20261120-chip-tooltips';
import { createMaterialEditor } from './editor.js?v=20261215-draft-scroll';
import { saveDocuments, downloadDocument, deleteDocuments } from './documents.js?v=20261026-drafting-card-size';
import { removeProjectContent } from './project-deletion.js?v=20261026-drafting-card-size';
import { createContentPreview } from './content-preview.js?v=20261026-drafting-card-size';
import { createProjectAudienceSuggestions } from './project-audience-suggestions.js?v=20261119-trend-hunter';
import { createToolDropdowns } from './tool-dropdowns.js?v=20261210-export-options';
import { populateDraftOptions, draftPreferenceValue, hasDraftSelection, getDraftOptions, setDraftOptionsContext } from './draft-options.js?v=20261119-trend-hunter';
import { createNewProjectUpload } from './new-project-upload.js?v=20261117-word-count-popover';
import { createRailNavigation } from './navigation.js?v=20261215-outlined-rail';
import { createProjectSources } from './sources.js?v=20261106-own-material-source';
import { createDraftSourcesPopover, draftSourcesFor } from './draft-sources-popover.js?v=20261120-chip-tooltips';
import { outputLoadingSelectionKeys, projectOutputs, hasSelectedSources, customVariantName, initializeVariantNames, sampleVariant, outputIsReady, outputSourceCount, outputWordCount, selectedOutputs, selectedPendingOutputs, populateOutputContent, createOutputBadges, reviseSampleOutput, variantPanelState, renderOutputs as renderProjectOutputs } from './outputs.js?v=20261210-project-keywords';
import { createEditorTabs } from './editor-tabs.js?v=20261124-closable-tabs';
import { openEditorOutputs, reopenEditorOutput, closeEditorOutput } from './editor-tab-state.js?v=20261124-closable-tabs';
import { createContentCardEditing } from './content-card-editing.js?v=20261111-direction-badge';
import { createSendDestinationDialog, isSendDestination, sendDestinations } from './send-destination.js?v=20261210-export-options';
import { createVariantFeedback, createFeedbackPill } from './variant-feedback.js?v=20261124-experience-copy';
import { createRevisionButton, updateRevisionButton, createRevisionRequests } from './revision-requests.js?v=20261110-content-tabs';

const $ = (selector) => document.querySelector(selector);
const storageKey = 'csa.projects.v1';
const acceptedExtensions = new Set(['pdf', 'docx', 'pptx', 'txt', 'md']);
const sampleStories = [
  {
    id: 'demo-taylor-swift',
    title: 'Taylor Swift Turns a Quiet Café into a Surprise Concert',
    text: 'In this imagined story, Taylor Swift stops for coffee and ends up borrowing a guitar for an impromptu set. The café owner names a cinnamon latte after the unexpected afternoon.',
  },
  {
    id: 'demo-zendaya',
    title: 'Zendaya Reveals Her Secret Collection of Vintage Cameras',
    text: 'In this imagined story, Zendaya opens a small photography exhibition filled with pictures taken on vintage cameras. Every guest leaves with a disposable camera and a challenge to capture something ordinary.',
  },
  {
    id: 'demo-pedro-pascal',
    title: 'Pedro Pascal Hosts a Rooftop Movie Night for His Neighbors',
    text: 'In this imagined story, Pedro Pascal turns a rooftop into an outdoor cinema, complete with mismatched chairs and homemade popcorn. His neighbors vote for a classic comedy and stay for a second screening.',
  },
  {
    id: 'demo-selena-gomez',
    title: 'Selena Gomez Opens a Pop-Up Bakery for One Weekend',
    text: 'In this imagined story, Selena Gomez spends a weekend testing family-inspired pastry recipes at a tiny pop-up bakery. The surprise favorite is a lemon cake served in hand-painted paper boxes.',
  },
];
const savedProjects = loadProjects();
const dashboardSample = {
  id: 'demo-kelly-dashboard',
  title: 'Kelly Clarkson, a local business and the return of social media',
  createdAt: Date.now(),
  dashboard: true,
  kind: 'draft',
  draftText: 'Kelly Clarkson, a local business and the return of social media\n\nAn editable sample project for the CSA dashboard. Bring together the three sample sources below to develop your story.',
  sources: [
    { type: 'text', title: 'Kelly Clarkson and the conversation around local business', text: 'Sample source for this dashboard prototype. Explore the connection between a celebrity story and a local business angle.' },
    { type: 'text', title: 'How social media shapes the story', text: 'Sample source for this dashboard prototype. Collect the key reactions and identify the context behind the conversation.' },
    { type: 'text', title: 'What readers need to know', text: 'Sample source for this dashboard prototype. Organize the story into clear takeaways and verify details before publication.' },
  ],
};
let projects = [
  ...(!savedProjects.some((project) => project.id === dashboardSample.id) ? [dashboardSample] : []),
  ...sampleStories.filter((story) => !savedProjects.some((project) => project.id === story.id)).map((story) => ({
    id: story.id,
    title: story.title,
    createdAt: Date.now(),
    sources: [{ type: 'text', title: 'Fictional sample story', text: `Fictional demo content created for the CSA prototype.\n\n${story.text}` }],
  })),
  ...savedProjects,
];
let activeProjectId = null;
let sourceTargetProjectId = null;
let sourceImport = null;
let deferredOutputProjectId = null;
let materialMode = 'upload';
let selectedFiles = [];
let addingToProject = false;
let materialBusy = false;
const toast = createToast({ root: $('#toast'), message: $('#toast-message'), action: $('#toast-undo') });
const sourceAlreadyAdded = createSourceAlreadyAddedDialog({
  onOpenSource: (source, trigger) => projectSourcesPanel.openPreview(source, trigger),
});
let dashboard = null;
const outputTimers = new Map();
const outputViews = new Map();
populateDraftOptions(document);
const audienceSuggestions = createProjectAudienceSuggestions({
  getProject: () => projects.find(project => project.id === activeProjectId),
  beforeGenerate: () => richEditor.flush(),
  save: saveProjects, notify,
});
const toolDropdowns = createToolDropdowns({ notify, audienceSuggestions, draftOptionsProvider: getDraftOptions });
const newDraftDisclosure = createPanelDisclosure({ body: $('#composer-variant-form'), trigger: $('#toggle-new-variant'), panel: $('.composer-tools'), expanded: true });
const contentDisclosure = createPanelDisclosure({ body: $('#composer-outputs-body'), trigger: $('#toggle-content'), panel: $('#composer-outputs'), label: 'Content', expanded: true });
const outputTabTransition = createTabPanelTransition($('#output-status-content'));
const audienceSimilarityLoading = createAudienceSimilarityLoading({
  list: $('#output-list'), button: $('#check-audience-similarity'), status: $('#output-processing-status'),
  getScrollContainer: outputScrollContainer,
  onBusyChange(busy) { richEditor.setSimilarityBusy(busy); },
});
const newProjectUpload = createNewProjectUpload({
  isBlocked: () => Boolean(sourceImport),
  onIdle: () => renderDeferredOutput(),
  async onCreate(sources) {
    if (sourceTargetProjectId) {
      const target = projects.find(project => project.id === sourceTargetProjectId && !project.deletedAt);
      if (!target) return false;
      return appendProjectSources(sources, target.id);
    } else {
      createProject(sources, { kind: 'draft', awaitingOutput: true });
      if (!window.matchMedia(breakpointQuery()).matches) railNavigation.open('sources');
    }
    return true;
  },
});
const variantFeedback = createVariantFeedback({ save: saveProjects, refreshDropdowns: toolDropdowns.refresh, closeDropdowns: toolDropdowns.close, onOpenCms: (project, output) => openVariantInCms(project.id, output.id) });
const revisionRequests = createRevisionRequests({
  onRevisionRead(project) { saveProjects(); editorTabs.render(project); },
  onSubmit: requestVariantRevision,
  closePanels() { draftSourcesPopover.close(); toolDropdowns.close(); richEditor.closePanels(); },
});
const contentPreview = createContentPreview({
  onChange(text) {
    const project = projects.find(entry => entry.id === activeProjectId);
    if (!project?.contentPreview) return;
    project.contentPreview.text = text;
    if (project.sources[0]) project.sources[0].text = text;
    project.updatedAt = Date.now();
    saveProjects();
    updateComposerActions();
  },
});
const editorTabs = createEditorTabs({ onSelect: openEditorTab, onClose: closeEditorTab, onRevisionRead(project, output) {
  saveProjects();
  const trigger = $('#editor-revision-tools').querySelector('[data-request-revision]');
  if (activeProjectId === project.id && trigger?.dataset.requestRevision === output.id) updateRevisionButton(trigger, output);
} });
const projectSourcesPanel = createProjectSources({
  onRemoveSource: removeProjectSource,
  onDownloadSource: downloadSource,
  onBeforeSelectionChange() { richEditor.flush(); },
  onSelectionChange(projectId) {
    const project = projects.find(entry => entry.id === projectId);
    if (!project) return;
    const removedPendingSearchSource = project.searchQuery && pruneUnusedSearchCandidates(project);
    project.updatedAt = Date.now();
    saveProjects();
    if (activeProjectId === project.id) {
      if (removedPendingSearchSource) renderProjectSources(project);
      if ($('#composer').classList.contains('has-link-cards')) searchExperience.show(project, { embedded: true });
      else if ($('#composer').classList.contains('has-search-results')) searchExperience.refreshSources(project);
      updateComposerActions();
    }
  },
});
const draftSourcesPopover = createDraftSourcesPopover({
  onDownloadSource: downloadSource,
  onOpenSource: (source, trigger) => projectSourcesPanel.openPreview(source, trigger),
});
const roleSelector = createRoleSelector({
  onChange() { toolDropdowns.close(); toolDropdowns.refresh(); updateComposerActions(); updateEditorialPlanAction(projects.find(project => project.id === activeProjectId)); },
  onOpen() { railNavigation.close(); savedDrafts.close(); toolDropdowns.close(); richEditor.closePanels(); draftSourcesPopover.close(); },
  notify,
});
setDraftOptionsContext(() => ({
  role: roleSelector.value,
  sources: projects.find(project => project.id === activeProjectId && !project.deletedAt && !project.archivedAt)?.sources || [],
}));
populateDraftOptions(document);
toolDropdowns.refresh();
const editorialPlanReview = createEditorialPlanReview({
  onConfirm: confirmEditorialPlans,
  onCancel: rememberEditorialPlanEdits,
  closePanels() { roleSelector.close(); railNavigation.closeTransient(); savedDrafts.close(); toolDropdowns.close(); richEditor.closePanels(); draftSourcesPopover.close(); },
});
const audienceSimilarityDialog = createAudienceSimilarityDialog({
  onRecalculate(request) { startAudienceSimilarity(request); },
  onSaveDraft(draft, patch) {
    const project = projects.find(project => !project.deletedAt && !project.archivedAt && projectOutputs(project).includes(draft));
    if (!project || !outputIsReady(draft) || draft.deletedAt || draft.needsRegeneration || project.outputProcessing?.ids?.includes(draft.id)) return false;
    const previous = { ...draft };
    const updatedAt = project.updatedAt;
    patch = { ...patch, metadata: metadataWithProjectKeywords(patch.metadata, project, draft) };
    Object.assign(draft, patch);
    project.updatedAt = patch.updatedAt;
    try { localStorage.setItem(storageKey, JSON.stringify(projects)); }
    catch {
      for (const key of Object.keys(patch)) {
        if (Object.hasOwn(previous, key)) draft[key] = previous[key];
        else delete draft[key];
      }
      project.updatedAt = updatedAt;
      return false;
    }
    savedDrafts.render();
    dashboard?.render(projects);
    if (activeProjectId === project.id) {
      renderOutputs(project);
      if (project.selectedOutputId === draft.id) {
        richEditor.open({ ...project, ...draft, id: project.id, directionOutputId: draft.id, toolPreferences: project.toolPreferences }, { discardPending: true });
        document.title = `${draft.title} — CSA`;
      }
      updateComposerActions();
    }
    return true;
  },
  closePanels() { roleSelector.close(); railNavigation.closeTransient(); savedDrafts.close(); toolDropdowns.close(); richEditor.closePanels(); draftSourcesPopover.close(); },
});
const railNavigation = createRailNavigation({
  onSourcesOpen() { renderProjectSources(projects.find(project => project.id === activeProjectId && project.kind === 'draft') || null); },
  onKeywordsOpen() { keywordsField.openPanel(); },
  onKeywordsClose() { keywordsField.closePanel(); },
  onNewVariantOpen() { setNewVariantCollapsed(false); },
  onVariantsOpen() { setContentCollapsed(false); },
  onOpen: () => { roleSelector.close(); savedDrafts.close(); toolDropdowns.close(); richEditor.closePanels(); draftSourcesPopover.close(); },
});
createProfile({
  onClose: restoreFocus => railNavigation.close('profile', restoreFocus),
  onSessionEnd(logout) {
    richEditor.flush();
    railNavigation.close('profile');
    document.dispatchEvent(new CustomEvent('csa:end-demo-session', { detail: { logout } }));
  },
});
const richEditor = createMaterialEditor({
  onSendToCms: projectId => sendDestinationDialog.open(projectId),
  onOpenCms: openVariantInCms,
  onContentChange: updateComposerActions,
  onToolbarChange: toolDropdowns.refresh,
  onDirectionNoticeDismiss: (projectId, outputId) => dismissWordCountNotice(projectId, outputId),
  onDirectionAddSources(projectId) {
    if (projectId !== activeProjectId) return;
    $('#editor-add-source-button').click();
  },
  onDirectionRequestRevision(projectId, outputId) {
    const project = projects.find(entry => entry.id === projectId && entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
    const output = projectOutputs(project).find(entry => entry.id === outputId && outputIsReady(entry) && !entry.needsRegeneration);
    if (!output || project.outputProcessing) return;
    richEditor.flush();
    revisionRequests.open(project, output);
  },
  notify,
  onSave(snapshot) {
    const project = projects.find(entry => entry.id === snapshot.id);
    if (!project) return false;
    project.sources = snapshot.sources;
    const output = projectOutputs(project).find(entry => entry.id === project.selectedOutputId);
    if (output) {
      for (const key of ['title', 'shareText', 'shareTextEdited', 'document', 'draftText', 'metadata', 'updatedAt']) output[key] = snapshot[key];
      output.metadata = metadataWithProjectKeywords(output.metadata, project, output);
      if (typeof snapshot.titleProvided === 'boolean') output.titleProvided = snapshot.titleProvided;
      if (typeof snapshot.cmsSentContent === 'string') output.cmsSentContent = snapshot.cmsSentContent;
      project.toolPreferences = snapshot.toolPreferences;
      project.updatedAt = snapshot.updatedAt;
      if (project.ownMaterialOutputId === output.id) project.title = snapshot.title;
      if (syncOwnMaterialSource(project, output) && activeProjectId === project.id) {
        if ($('#show-sources').getAttribute('aria-expanded') === 'true') renderProjectSources(project);
        updateComposerActions();
      }
    } else Object.assign(project, snapshot);
    const saved = saveProjects();
    renderOutputs(project);
    return saved;
  },
});
const sendDestinationDialog = createSendDestinationDialog({
  refreshDropdowns: toolDropdowns.refresh,
  closeDropdowns: toolDropdowns.close,
  getTarget(projectId) {
    richEditor.flush();
    const project = projects.find(entry => entry.id === projectId);
    const output = projectOutputs(project).find(entry => entry.id === project?.selectedOutputId && outputIsReady(entry));
    if (activeProjectId !== projectId || !project || project.deletedAt || project.archivedAt || project.viewOriginalDraft
      || project.outputProcessing || !output || output.needsRegeneration || !richEditor.canSend()) return null;
    if (!keywordsField.validate(project, output, () => sendDestinationDialog.open(projectId))) return null;
    return { projectId, outputId: output.id, exportMetadata: output.cmsExportMetadata ?? project.cmsExportMetadata };
  },
  onSend(target, destination, exportMetadata) {
    if (!isSendDestination(destination)) return false;
    return markVariantSentToCms(target.projectId, target.outputId, destination, exportMetadata);
  },
  onSent(target, destinationId) {
    const project = projects.find(entry => entry.id === target.projectId && !entry.deletedAt && !entry.archivedAt);
    const output = projectOutputs(project).find(entry => entry.id === target.outputId && outputIsReady(entry));
    const destination = sendDestinations.find(entry => entry.id === destinationId);
    if (activeProjectId === project?.id && output) variantFeedback.open(project, output, undefined, { exportUrl: destination?.url });
  },
});
const contentCardEditing = createContentCardEditing({
  getProject: () => projects.find(project => project.id === activeProjectId && !project.deletedAt),
  onDelete: outputId => deleteVariant({ projectId: activeProjectId, outputId }),
});


const savedDrafts = createSavedDrafts({
  getEntries: () => listSavedDraftSetups(projects),
  getSelection: () => projects.find(project => project.id === activeProjectId)?.variantPreset,
  isDisabled: () => Boolean(projects.find(project => project.id === activeProjectId)?.outputProcessing),
  onBeforeOpen() { toolDropdowns.close(); contentCardEditing.close(); richEditor.closePanels(); draftSourcesPopover.close(); },
  onApply: applySavedDraft,
  onClear: () => applySavedDraft(null, null),
  onRename(projectId, outputId, name) {
    if (!saveDraftSetup(projects, projectId, outputId, { name })) return false;
    const persisted = saveProjects();
    notify(persisted ? 'Saved settings renamed' : 'Saved settings renamed for this session only');
    return true;
  },
  onRemove: removeSavedDraft,
});

const keywordsField = createKeywordsField({
  refreshDropdowns: toolDropdowns.refresh,
  closeDropdowns: toolDropdowns.close,
  getProject: () => projects.find(project => project.id === activeProjectId && !project.deletedAt && !project.archivedAt),
  getRole: () => roleSelector.value,
  onSave(value, project) {
    if (project.id !== activeProjectId || project.outputProcessing) return false;
    richEditor.flush();
    const keys = ['keywords', 'keywordsRequired', 'keywordsComposerVersion', 'metadata', 'updatedAt'];
    const previous = [project, ...projectOutputs(project)].map(entry => ({ entry,
      fields: keys.map(key => ({ key, present: Object.hasOwn(entry, key), value: entry[key] })) }));
    saveProjectKeywords(project, value);
    project.updatedAt = Date.now();
    if (!saveProjects()) {
      for (const { entry, fields } of previous) for (const { key, present, value } of fields) {
        if (present) entry[key] = value;
        else delete entry[key];
      }
      return false;
    }
    richEditor.setKeywords(project);
    notify('Keywords saved');
    return true;
  },
  onSaveDistributionRole(value, project) {
    if (project.id !== activeProjectId || project.outputProcessing) return false;
    const keys = ['cmsExportMetadata', 'updatedAt'];
    const previous = keys.map(key => ({ key, present: Object.hasOwn(project, key), value: project[key] }));
    project.cmsExportMetadata = normalizeCmsExportMetadata({ ...project.cmsExportMetadata, distributionRole: value });
    project.updatedAt = Date.now();
    if (!saveProjects()) {
      for (const { key, present, value: savedValue } of previous) {
        if (present) project[key] = savedValue;
        else delete project[key];
      }
      return false;
    }
    notify('Distribution role saved');
    return true;
  },
  onReveal() {
    sendDestinationDialog.close();
    if (editorialPlanReview.isOpen) editorialPlanReview.element.close();
    railNavigation.close();
    toolDropdowns.close(); savedDrafts.close(); richEditor.closePanels(); draftSourcesPopover.close();
  },
  onHidden() { railNavigation.close('keywords', false, { animate: false }); },
});

function applySavedDraft(projectId, outputId) {
  richEditor.flush();
  const clearing = projectId === null && outputId === null;
  const project = clearing ? projects.find(entry => entry.id === activeProjectId) : ensureComposerProject(true);
  if (!project || project.outputProcessing) return;
  if (!(clearing ? clearSavedDraftSetup(project) : applySavedDraftSetup(projects, project, projectId, outputId))) return;
  for (const key of ['format', 'audience', 'voice']) $(`#composer-${key}`).value = project.toolPreferences[key];
  $('#composer-editorial-direction').value = project.editorialDirection;
  if ($('#composer').classList.contains('has-search-results')) searchExperience.syncDirection(project.editorialDirection);
  $('#composer-target-word-count').value = project.targetWordCount;
  project.newVariantCollapsed = false;
  project.updatedAt = Date.now();
  setNewVariantCollapsed(false);
  toolDropdowns.refresh();
  updateComposerActions();
  const persisted = saveProjects();
  ($('.create-variant').disabled ? $('#composer-format-trigger') : $('.create-variant')).focus({ preventScroll: true });
  notify(clearing
    ? persisted ? 'Saved settings selection cleared' : 'Saved settings selection cleared for this session only'
    : persisted ? 'Saved settings applied' : 'Draft settings applied for this session only');
}

function removeSavedDraft(projectId, outputId) {
  if (!removeSavedDraftSetup(projects, projectId, outputId)) return false;
  const persisted = saveProjects();
  renderOutputs(projects.find(project => project.id === activeProjectId));
  notify(persisted ? 'Saved settings removed' : 'Draft settings removed for this session only');
  return true;
}

function renderOutputs(project) {
  audienceSimilarityLoading.cancel();
  draftSourcesPopover.close();
  richEditor.closeDirectionForRender();
  $('#show-sources').hidden = project?.kind !== 'draft';
  const view = variantPanelState(project, outputViews.get(project?.id)).view;
  outputViews.set(project?.id, view);
  renderProjectOutputs(project, view);
  updateAudienceSimilarityAction(project, view);
  updateEditorialPlanAction(project);
  contentCardEditing.render(project);
  editorTabs.render(project);
  const selectedOutput = projectOutputs(project).find(output => output.id === project?.selectedOutputId && (outputIsReady(output) || output.needsRegeneration));
  richEditor.setRevisionBusy(Boolean(project?.outputProcessing?.kind === 'revision' && project.outputProcessing.ids.includes(selectedOutput?.id)), outputLoadingSelectionKeys(selectedOutput));
  const labels = $('#editor-variant-labels');
  const ownMaterial = selectedOutput && (selectedOutput.ownMaterial === true || selectedOutput.id === project?.ownMaterialOutputId);
  labels.replaceChildren(...createOutputBadges(selectedOutput, { includeWordCount: false, includeSourceCount: !ownMaterial }), $('#editor-direction-empty'), $('#editor-direction-button'));
  keywordsField.render(project);
  if (ownMaterial) {
    $('#editor-direction-empty').hidden = true;
    $('#editor-direction-button').hidden = true;
  }
  const revisionTools = $('#editor-revision-tools');
  revisionTools.replaceChildren();
  if (selectedOutput && outputIsReady(selectedOutput) && !selectedOutput.needsRegeneration) {
    revisionTools.append(createRevisionButton(selectedOutput, Boolean(project?.outputProcessing)));
    labels.append(createFeedbackPill(selectedOutput, Boolean(project?.outputProcessing)));
  }
  revisionTools.hidden = !revisionTools.childElementCount;
  labels.hidden = !selectedOutput;
}

function updateAudienceSimilarityAction() {
  // Results live on each Drafted card; the retained button only hosts the
  // explicitly requested edit/recalculation loading state.
  $('#audience-similarity-footer').hidden = true;
  $('#check-audience-similarity').disabled = true;
}

function viewAudienceSimilarities(outputId, opener) {
  if (audienceSimilarityLoading.isRunning) return false;
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || project.outputProcessing || outputViews.get(project.id) !== 'created') return false;
  richEditor.flush();
  const prepared = prepareAudienceSimilarities(project);
  if (!prepared.group || !prepared.summaries.has(outputId)) return false;
  const trigger = opener?.isConnected === false
    ? [...$('#output-list').querySelectorAll('[data-view-similarities]')].find(button => button.dataset.viewSimilarities === outputId)
    : opener;
  return audienceSimilarityDialog.open({
    groups: [prepared.group], comparisonResults: prepared.comparisons,
    sourceDraft: prepared.sourceDraft,
    referenceId: outputId, opener: trigger,
  });
}

function startAudienceSimilarity(request = {}) {
  if (audienceSimilarityLoading.isRunning || !Array.isArray(request.draftIds)) return;
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || project.outputProcessing || outputViews.get(project.id) !== 'created') return;
  if (request.editedDraft && !projectOutputs(project).includes(request.editedDraft)) return;
  richEditor.flush();
  const prepared = prepareAudienceSimilarities(project);
  const draftIds = prepared.drafts.map(draft => draft.id);
  if (request.editedDraft && !draftIds.includes(request.editedDraft.id)) {
    notify('Changes saved. This draft needs body text to compare similarities');
    return;
  }
  if (!prepared.group || !draftIds.includes(request.referenceId)
    || request.draftIds.length !== draftIds.length || request.draftIds.some((id, index) => id !== draftIds[index])) return;
  setContentCollapsed(false);
  if (window.matchMedia(breakpointQuery()).matches) railNavigation.open('variants');
  const items = [...$('#output-list').querySelectorAll('.output-open')]
    .filter(control => draftIds.includes(control.dataset.outputId))
    .map(control => control.closest('li'));
  audienceSimilarityLoading.start({ items, onComplete() {
    const currentProject = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
    if (currentProject !== project || project.outputProcessing || outputViews.get(project.id) !== 'created') return;
    richEditor.flush();
    const current = prepareAudienceSimilarities(project);
    const currentIds = current.drafts.map(draft => draft.id);
    if (!current.group || currentIds.length !== draftIds.length || currentIds.some((id, index) => id !== draftIds[index])) return;
    if ($('#output-list').getClientRects?.().length === 0) return;
    const opener = [...$('#output-list').querySelectorAll('[data-view-similarities]')]
      .find(button => button.dataset.viewSimilarities === request.referenceId);
    audienceSimilarityDialog.open({ ...request, groups: [current.group], comparisonResults: current.comparisons,
      sourceDraft: current.sourceDraft, opener });
  } });
}

function outputScrollContainer() {
  const list = $('#output-list');
  return window.matchMedia(breakpointQuery()).matches ? list : list.closest('.composer-rail') || list;
}

function revealOutputRegion(first, last = first) {
  if (!first?.getClientRects().length || !last?.getClientRects().length) return;
  const container = outputScrollContainer();
  if (!container?.getClientRects().length) return;
  const viewport = container.getBoundingClientRect();
  const top = viewport.top + container.clientTop;
  const bottom = top + container.clientHeight;
  const firstBounds = first.getBoundingClientRect();
  const lastBounds = last.getBoundingClientRect();
  const inset = tokenNumber('foundation.space.3');
  if (firstBounds.top < top) container.scrollTop += firstBounds.top - top - inset;
  else if (lastBounds.bottom > bottom) container.scrollTop += lastBounds.bottom - bottom + inset;
}

function selectOutputView(view) {
  const project = projects.find(entry => entry.id === activeProjectId);
  if (!project || !['pending', 'created'].includes(view)) return;
  if (outputViews.get(project.id) === view) return;
  audienceSimilarityLoading.cancel();
  outputTabTransition.run(() => {
    outputViews.set(project.id, view);
    renderOutputs(project);
    if (window.matchMedia(breakpointQuery()).matches) $('#output-list').scrollTop = 0;
    else revealOutputRegion($('#composer-outputs .composer-outputs-header'), $('#composer-outputs .output-status-tabs'));
  });
}
bindTabSelection({
  root: $('#composer-outputs .output-status-tabs'),
  items: document.querySelectorAll('#composer-outputs [data-output-view]'),
  getValue: tab => tab.dataset.outputView,
  panel: $('#output-status-content'),
  onSelect: selectOutputView,
});

function renderProjectSources(project, { forNewDraft = false } = {}) {
  const variant = project?.viewOriginalDraft ? null : projectOutputs(project).find(output => output.id === project?.selectedOutputId) || null;
  const result = projectSourcesPanel.render(project, { variant, forNewDraft });
  if (result?.selectionChanged) {
    saveProjects();
    updateComposerActions();
  }
}

function removeProjectSource(projectId, source) {
  richEditor.flush();
  const project = projects.find(entry => entry.id === projectId && !entry.deletedAt);
  if (!project) return;
  const index = project.sources.indexOf(source);
  const key = sourceIdentityKey(source);
  if (index < 0 && !projectOutputs(project).some(output => draftSourcesFor(project, output).some(snapshot => sourceIdentityKey(snapshot) === key))) return;
  const before = projectOutputs(project).map(output => [output, output.selectedSourceIndexes]);
  const previousKeys = project.removedSourceKeys;
  const wasHidden = previousKeys?.includes(key);
  const updatedAt = project.updatedAt;
  project.removedSourceKeys = [...new Set([...(previousKeys || []), key])];
  if (index >= 0) {
    project.sources.splice(index, 1);
    for (const [output, indexes] of before) {
      if (Array.isArray(indexes)) output.selectedSourceIndexes = indexes.filter(value => value !== index).map(value => value > index ? value - 1 : value);
    }
  }
  project.updatedAt = Date.now();
  if (!saveProjects()) {
    if (index >= 0) project.sources.splice(index, 0, source);
    if (previousKeys === undefined) delete project.removedSourceKeys; else project.removedSourceKeys = previousKeys;
    before.forEach(([output, indexes]) => { output.selectedSourceIndexes = indexes; });
    project.updatedAt = updatedAt;
    notify('Couldn’t delete source. Try again');
    return;
  }
  renderProjectSources(project);
  if ($('#composer').classList.contains('has-link-cards')) searchExperience.show(project, { embedded: true });
  else if ($('#composer').classList.contains('has-search-results')) searchExperience.refreshSources(project);
  updateComposerActions();
  const focus = [...$('#editor-source-list').querySelectorAll('.editor-source-more')];
  (focus[Math.min(Math.max(index, 0), focus.length - 1)] || $('#editor-add-source-button')).focus({ preventScroll: true });
  notify('Source deleted', () => {
    if (project.deletedAt || !projects.includes(project)) return;
    richEditor.flush();
    const currentIndexes = projectOutputs(project).map(output => [output, output.selectedSourceIndexes]);
    const currentKeys = project.removedSourceKeys;
    const currentUpdatedAt = project.updatedAt;
    const insertAt = index >= 0 ? Math.min(index, project.sources.length) : -1;
    if (insertAt >= 0) {
      project.sources.splice(insertAt, 0, source);
      for (const [output, indexes] of currentIndexes) {
        if (!Array.isArray(indexes)) continue;
        const restored = indexes.map(value => value >= insertAt ? value + 1 : value);
        if (before.some(([previous, values]) => previous.id === output.id && values?.includes(index))) restored.push(insertAt);
        output.selectedSourceIndexes = [...new Set(restored)].sort((a, b) => a - b);
      }
    }
    if (!wasHidden) project.removedSourceKeys = (currentKeys || []).filter(value => value !== key);
    project.updatedAt = Date.now();
    if (!saveProjects()) {
      if (insertAt >= 0) project.sources.splice(insertAt, 1);
      project.removedSourceKeys = currentKeys;
      project.updatedAt = currentUpdatedAt;
      currentIndexes.forEach(([output, indexes]) => { output.selectedSourceIndexes = indexes; });
      notify('Couldn’t restore source. Try again');
      return;
    }
    if (activeProjectId === project.id) {
      renderProjectSources(project);
      if ($('#composer').classList.contains('has-link-cards')) searchExperience.show(project, { embedded: true });
      else if ($('#composer').classList.contains('has-search-results')) searchExperience.refreshSources(project);
      updateComposerActions();
    }
    notify('Source restored');
  });
}

function deleteVariant({ projectId, outputId }) {
  richEditor.flush();
  const persist = next => localStorage.setItem(storageKey, JSON.stringify(next));
  const refresh = () => {
    savedDrafts.render();
    const project = projects.find(entry => entry.id === projectId && !entry.deletedAt);
    if (project && activeProjectId === projectId && !$('#composer').hidden) {
      const contentPanelOpen = $('#composer-outputs').dataset.mobileOpen === 'true';
      showEditorProject(project);
      if (contentPanelOpen && window.matchMedia(breakpointQuery()).matches) railNavigation.open('variants');
    } else {
      dashboard?.render(projects);
    }
  };
  let deletion;
  try { deletion = removeVariant(projects, projectId, outputId, persist); }
  catch { notify('Couldn’t delete draft. Try again'); return false; }
  if (!deletion) return false;
  projects = deletion.projects;
  refresh();
  notify('Draft deleted', () => {
    richEditor.flush();
    let restored;
    try { restored = restoreVariant(projects, deletion.undo, persist); }
    catch { notify('Couldn’t restore draft. Try again'); return; }
    if (!restored) { notify('Couldn’t restore draft'); return; }
    projects = restored.projects;
    refresh();
    notify('Draft restored');
  });
  return true;
}

function openEditorTab(outputId) {
  richEditor.flush();
  const project = projects.find(entry => entry.id === activeProjectId);
  if (project && !outputId) {
    const selected = selectedPendingOutputs(project);
    const pending = projectOutputs(project).filter(output => !outputIsReady(output));
    const target = pending.find(output => output.id === project.lastPendingOutputId) || selected[0] || pending[0];
    project.selectedOutputIds = [...new Set([...selected.map(output => output.id), ...(target ? [target.id] : [])])];
    project.lastPendingOutputId = target?.id || null;
    project.selectedOutputId = null;
    project.viewOriginalDraft = true;
    saveProjects();
    showEditorProject(project);
    return;
  }
  const output = projectOutputs(project).find(output => output.id === outputId && (outputIsReady(output) || output.needsRegeneration));
  if (!project || !output) return;
  reopenEditorOutput(project, outputId);
  if (output.revisionUnread && output.revisionRequestUnread == null) output.revisionRequestUnread = true;
  output.revisionUnread = false;
  if (project.selectedOutputId !== outputId || project.viewOriginalDraft || !outputViews.has(project.id)) {
    const ownMaterial = output.id === project.ownMaterialOutputId || output.ownMaterial === true;
    outputViews.set(project.id, outputIsReady(output) && !ownMaterial ? 'created' : 'pending');
  }
  project.selectedOutputIds = outputIsReady(output) ? [outputId] : [...new Set([...selectedPendingOutputs(project).map(output => output.id), outputId])];
  project.selectedOutputId = outputId;
  project.viewOriginalDraft = false;
  saveProjects();
  showEditorProject(project, { revealActiveCard: true });
}

function closeEditorTab(outputId) {
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || !openEditorOutputs(project).some(output => output.id === outputId)) return;
  // Flush against the current draft before changing which draft receives edits.
  richEditor.flush();
  const wasActive = project.selectedOutputId === outputId && !project.viewOriginalDraft;
  // Close while saves still target this draft, including a retry after storage failure.
  if (wasActive) richEditor.close();
  closeEditorOutput(project, outputId);
  if (wasActive) {
    const next = openEditorOutputs(project).find(output => output.id === project.selectedOutputId);
    project.selectedOutputIds = next && outputIsReady(next)
      ? [next.id]
      : [...new Set([...selectedPendingOutputs(project).filter(output => output.id !== outputId).map(output => output.id), ...(next ? [next.id] : [])])];
    project.viewOriginalDraft = Boolean(!next && project.sourceSearchOpen && project.searchQuery);
  }
  saveProjects();
  if (wasActive) showEditorProject(project);
  else editorTabs.render(project);
  if (!openEditorOutputs(project).length && !project.viewOriginalDraft) {
    $('#main').focus({ preventScroll: true });
  }
}

function loadProjects() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (!Array.isArray(saved)) return [];
    let keywordsMigrated = false;
    const restored = saved.filter((project) => project && typeof project.id === 'string' && typeof project.title === 'string' && Number.isFinite(project.createdAt) && Array.isArray(project.sources) && project.sources.every((source) => source && ['link', 'search', 'file', 'text'].includes(source.type) && typeof source.title === 'string' && (source.text === undefined || typeof source.text === 'string') && (source.url === undefined || typeof source.url === 'string'))).map(project => {
      for (const output of projectOutputs(project)) {
        if (!Array.isArray(output.sourceSnapshots) && Array.isArray(output.selectedSourceIndexes)) {
          output.sourceSnapshots = draftSourcesFor(project, output).map(source => structuredClone(source));
        }
        output.sourceCount = outputSourceCount(output);
      }
      if (migrateAppliedProjectKeywords(project)) keywordsMigrated = true;
      return project;
    });
    if (normalizeProjectTitles(restored) || keywordsMigrated) {
      try { localStorage.setItem(storageKey, JSON.stringify(restored)); }
      catch { /* Clean names remain available for this session. */ }
    }
    initializeVariantNames(restored);
    return restored;
  } catch {
    return [];
  }
}

function saveProjects() {
  let saved = true;
  try {
    localStorage.setItem(storageKey, JSON.stringify(projects));
  } catch {
    saved = false;
    notify('Storage unavailable. Changes are saved for this session only');
  }
  savedDrafts.render();
  dashboard?.render(projects);
  return saved;
}

function notify(message, action = null) { toast.show(message, action); }

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}



function titleFrom(text) {
  const line = text.trim().split('\n')[0].replace(/^#+\s*/, '');
  return line.length > 70 ? `${line.slice(0, 67)}…` : line;
}

function createProject(sources, options = {}) {
  const first = sources[0];
  const project = {
    id: crypto.randomUUID(),
    title: options.title || (first?.type === 'link' ? projectTitleFromSources(sources) || 'Untitled story' : first ? titleFrom(first.title) : 'Untitled story'),
    createdAt: Date.now(),
    sources,
    dashboard: first?.type !== 'search',
    ...(first?.type === 'search' ? { addedArticleIds: [] } : {}),
    ...(options.kind ? { kind: options.kind } : {}),
    ...(options.draftText !== undefined ? { draftText: options.draftText } : {}),
    ...(options.document ? { document: options.document } : {}),
    ...(options.awaitingOutput ? { awaitingOutput: true } : {}),
    ...(options.contentPreview ? { contentPreview: options.contentPreview } : {}),
    ...(options.linkCards ? { linkCards: true } : {}),
    ...(options.searchQuery ? { searchQuery: options.searchQuery } : {}),
    editorialDirection: typeof options.editorialDirection === 'string' ? options.editorialDirection : '',
    targetWordCount: normalizeWordCount(options.targetWordCount),
    ...(options.toolPreferences ? { toolPreferences: options.toolPreferences } : {}),
  };
  projects.unshift(project);
  saveProjects();
  if (options.open !== false) showProject(project.id);
  return project;
}

function showHome(focusInput = true) {
  sourceTargetProjectId = null;
  activeProjectId = null;
  closeComposer();
  railNavigation.closeTransient();
  searchExperience.hide();
  document.body.classList.remove('showing-results');
  $('#workspace').hidden = true;
  $('#project-start').hidden = true;
  $('#home').hidden = false;
  $('#source-input').value = '';
  $('#start-button').disabled = true;
  closeProfile();
  dashboard?.render(projects);
  document.title = 'CSA — Your creative workspace';
  window.scrollTo({ top: 0 });
  if (focusInput) queueMicrotask(() => {
    if (!$('#home').hidden) $(window.matchMedia(breakpointQuery()).matches ? '#new-project' : '#dashboard-new-project')?.focus();
  });
  dashboard?.reveal();
}

function showSourceStart() {
  activeProjectId = null;
  closeComposer();
  railNavigation.closeTransient();
  searchExperience.hide();
  document.body.classList.remove('showing-results');
  $('#home').hidden = true;
  $('#workspace').hidden = true;
  $('#project-start').hidden = false;
  $('#source-input').value = '';
  $('#start-button').disabled = true;
  closeProfile();
  document.title = 'New project — CSA';
  window.scrollTo({ top: 0 });
  $('#source-input').focus();
}

function closeComposer() {
  keywordsField.close();
  keywordsField.render(null);
  audienceSimilarityLoading.cancel();
  savedDrafts.close();
  editorTabs.suspend();
  draftSourcesPopover.close();
  sendDestinationDialog.close();
  toolDropdowns.close();
  richEditor.close();
  $('#show-sources').hidden = true;
  try { sessionStorage.removeItem('csa.editor.active.v1'); } catch { /* Navigation still works without storage. */ }
  if ($('#new-project-dialog').open) $('#new-project-dialog').close();
  $('#composer').hidden = true;
  $('#composer').classList.remove('has-editor', 'has-output', 'has-link-cards', 'has-search-results');
  $('#output-placeholder').hidden = true;
  $('.create-variant').disabled = true;
  $('#composer-editorial-direction').value = '';
  $('#composer-target-word-count').value = 'short';
  document.body.classList.remove('showing-composer', 'editing-material');
}

function showProjectStart() {
  roleSelector.close();
  savedDrafts.close();
  richEditor.flush();
  railNavigation.closeTransient();
  toolDropdowns.close();
  closeProfile();
  openProjectDialog();
}

function startOwnMaterial() {
  if (newProjectUpload.isBusy() || !$('#new-project-dialog').open) return false;
  const target = sourceTargetProjectId
    ? projects.find(entry => entry.id === sourceTargetProjectId && !entry.deletedAt && !entry.archivedAt)
    : null;
  if (sourceTargetProjectId && !target) return false;
  richEditor.flush();
  const project = target || createProject([], { title: 'Untitled story', kind: 'draft', open: false });
  if (!target) {
    project.startedFromOwnMaterial = true;
    project.keywordsRequired = roleSelector.value === 'Trend Hunter';
    project.keywordsComposerVersion = 2;
    project.keywords = '';
  }
  const output = {
    id: crypto.randomUUID(), ownMaterial: true, title: 'Untitled story', titleProvided: false, createdAt: Date.now(),
    status: 'ready', contentInitialized: true, contentVersion: 3,
    draftText: '', document: { ops: [{ insert: '\n' }] },
    shareText: '', shareTextEdited: true,
    labels: [], toolPreferences: { format: '', audience: '', voice: '' },
    sourceSnapshots: [], selectedSourceIndexes: [], sourceCount: 0,
    editorialDirection: '', targetWordCount: project.targetWordCount,
    metadata: { author: '', tags: '' },
  };
  if (target) {
    project.outputs = projectOutputs(project);
    const activeIndex = project.outputs.findIndex(entry => entry.id === project.selectedOutputId);
    project.outputs.splice(activeIndex < 0 ? project.outputs.length : activeIndex + 1, 0, output);
  } else {
    project.outputs = [output];
    project.ownMaterialOutputId = output.id;
  }
  project.selectedOutputId = output.id;
  project.selectedOutputIds = [output.id];
  project.viewOriginalDraft = false;
  project.updatedAt = Date.now();
  outputViews.set(project.id, 'pending');
  saveProjects();
  sourceTargetProjectId = null;
  $('#new-project-dialog').close();
  railNavigation.close('sources', false, { animate: false });
  railNavigation.closeDrawer();
  if (target) showEditorProject(project);
  else showProject(project.id);
  return true;
}

function openProjectDialog(reset = true, sourceProjectId = null) {
  if (newProjectUpload.isBusy()) return;
  sourceTargetProjectId = sourceProjectId;
  const materialLabel = sourceProjectId ? 'Add your own material' : 'Start from your own material';
  $('#new-project-material').hidden = false;
  $('#new-project-material').setAttribute('aria-label', materialLabel);
  $('#new-project-material-label').textContent = materialLabel;
  $('#new-project-material-description').textContent = sourceProjectId ? 'Type or paste text to use as a source' : 'Paste an existing draft or start writing';
  $('#new-project-dialog-title').textContent = sourceProjectId ? 'Add Source' : 'New Project';
  $('.new-project-close').setAttribute('aria-label', sourceProjectId ? 'Close add source modal' : 'Close new project modal');
  if (reset) { $('#new-project-query').value = ''; newProjectUpload.reset(); }
  $('#new-project-use-material').textContent = sourceProjectId ? 'Add to Project' : 'Start creating';
  if (!$('#new-project-dialog').open) $('#new-project-dialog').showModal();
  updateStarterInput();
  const focusTarget = window.matchMedia(breakpointQuery()).matches ? $('.new-project-close') : $('#new-project-query');
  focusTarget.focus({ preventScroll: true });
}

$('#editor-add-source-button').addEventListener('click', () => {
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || sourceImport || newProjectUpload.isBusy()) return;
  richEditor.flush();
  richEditor.closePanels();
  contentCardEditing.close();
  railNavigation.closeTransient();
  toolDropdowns.close();
  openProjectDialog(true, project.id);
});

function returnFromSourceAddition(projectId = sourceTargetProjectId) {
  const project = projects.find(entry => entry.id === projectId && !entry.deletedAt && !entry.archivedAt);
  sourceTargetProjectId = null;
  if ($('#new-project-dialog').open) $('#new-project-dialog').close();
  if ($('#material-dialog').open) $('#material-dialog').close();
  if (project) { showEditorProject(project); railNavigation.open('sources'); }
  else showHome();
}

async function appendProjectSources(sources, projectId = sourceTargetProjectId) {
  const project = projects.find(entry => entry.id === projectId && !entry.deletedAt);
  if (!project) return false;
  let { additions, duplicates } = partitionSourceAdditions(project.sources, sources);
  sourceTargetProjectId = null;
  if ($('#new-project-dialog').open) $('#new-project-dialog').close();
  showEditorProject(project);
  railNavigation.open('sources');
  if (additions.length) {
    if (!await projectSourcesPanel.waitForAddition(project.id, additions.length === 1 ? additions[0] : null, additions.length)) return false;
    // A background addition must not reopen a project the person left or deleted.
    if (project.deletedAt || !projects.includes(project)) {
      await deleteDocuments(additions.map(source => source.attachmentId).filter(Boolean));
      return true;
    }
    const current = partitionSourceAdditions(project.sources, additions);
    additions = current.additions;
    duplicates.push(...current.duplicates);
    project.sources.push(...additions.map(source => ({ ...source, selected: true })));
    project.updatedAt = Date.now();
    saveProjects();
    if (activeProjectId === project.id && !project.archivedAt && !$('#composer').hidden) {
      renderProjectSources(project, { forNewDraft: true });
      if ($('#composer').classList.contains('has-link-cards')) searchExperience.show(project, { embedded: true });
      else if ($('#composer').classList.contains('has-search-results')) searchExperience.refreshSources(project);
      updateComposerActions();
    }
  }
  const retainedAttachments = new Set(project.sources.map(source => source.attachmentId).filter(Boolean));
  await deleteDocuments([...new Set(duplicates.map(source => source.attachmentId).filter(id => id && !retainedAttachments.has(id)))]);
  if (additions.length) notify(`${additions.length} ${additions.length === 1 ? 'source' : 'sources'} added`);
  if (duplicates.length && activeProjectId === project.id && !project.archivedAt) {
    sourceAlreadyAdded.open({ count: duplicates.length, source: findDuplicateSource(project.sources, duplicates[0]), trigger: $('#editor-add-source-button') });
  }
  return true;
}

function showSourceAdditionResults(query, targetProjectId) {
  const project = projects.find(entry => entry.id === targetProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project) return false;
  richEditor.flush();
  railNavigation.close('sources', false, { animate: false });
  railNavigation.closeDrawer();
  sourceTargetProjectId = null;
  setWorkspaceSearchQuery(project, query);
  project.sourceSearchOpen = true;
  project.viewOriginalDraft = true;
  project.updatedAt = Date.now();
  saveProjects();
  showEditorProject(project);
  return true;
}

function showProject(id) {
  sourceTargetProjectId = null;
  const project = projects.find((entry) => entry.id === id);
  if (!project || project.deletedAt) return;
  if (project.kind === 'links') { project.kind = 'draft'; project.linkCards = true; project.awaitingOutput = true; saveProjects(); }
  if (project.kind === 'draft') {
    richEditor.flush();
    const selected = projectOutputs(project).find(output => output.id === project.selectedOutputId);
    if (selected && (selected.id === project.ownMaterialOutputId || selected.ownMaterial === true)) outputViews.set(project.id, 'pending');
    project.toolPreferences = { format: '', audience: '', voice: '' };
    showEditorProject(project);
    return;
  }
  closeComposer();
  railNavigation.closeTransient();
  activeProjectId = id;
  $('#project-start').hidden = true;
  if (project.sources.length === 1 && project.sources[0].type === 'search') {
    railNavigation.close('sources', false, { animate: false });
    railNavigation.closeTransient();
    $('#home').hidden = true;
    $('#workspace').hidden = true;
    document.body.classList.add('showing-results');
    searchExperience.show(project);
    document.title = `${project.title} — Search — CSA`;
    closeProfile();
    $('#main').focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
    return;
  }
  searchExperience.hide();
  document.body.classList.remove('showing-results');
  $('#home').hidden = true;
  $('#workspace').hidden = false;
  $('#workspace-heading').textContent = project.title;
  $('.workspace-intro').textContent = project.kind === 'draft' ? 'An editable starting point for your story.' : 'A little space for your next idea.';
  $('#draft-editor').hidden = project.kind !== 'draft';
  $('#draft-text').value = typeof project.draftText === 'string' ? project.draftText : '';
  $('.sources-heading h2').textContent = project.kind === 'draft' ? 'Source articles' : 'Your material';
  $('.workspace-note').textContent = project.kind === 'draft' ? 'Your draft and source excerpts are saved on this device.' : 'Your project is saved on this device. Content processing is coming next.';
  document.title = `${project.title} — CSA`;
  $('#source-list').replaceChildren(...project.sources.map((source) => {
    const card = element('li', 'source-card');
    const info = element('div', 'source-info');
    const url = source.type === 'link' ? safeUrl(source.url) : null;
    if (url) {
      const link = element('a', '', source.title);
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      info.append(link);
    } else {
      info.append(element('strong', '', source.title));
    }
    const labels = { link: 'Website link', search: 'Search idea', text: 'Pasted text', file: 'Local file' };
    const detail = source.type === 'file' && Number.isFinite(source.size) ? ` · ${formatBytes(source.size)}` : '';
    info.append(element('small', '', labels[source.type] + detail));
    if (source.text) info.append(element('p', '', source.text));
    if (source.attachmentId) {
      const download = element('button', 'text-button document-download', 'Download Document');
      download.type = 'button';
      download.setAttribute('aria-label', `Download ${source.title}`);
      download.addEventListener('click', () => downloadSource(source));
      info.append(download);
    }
    card.append(icon(source.type === 'link' ? 'link' : source.type === 'search' ? 'search' : 'file'), info);
    return card;
  }));
  closeProfile();
  $('#main').focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function renderSourceStory(project) {
  const latestOutput = project.viewOriginalDraft ? null : projectOutputs(project).filter(outputIsReady).sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))[0];
  const welcome = Boolean(project.linkCards && !latestOutput);
  $('#output-placeholder').classList.toggle('has-project-welcome', welcome);
  $('#source-story-content').classList.toggle('project-welcome', welcome);
  $('#source-story-title').hidden = welcome;
  if (welcome) {
    contentPreview.hide();
    $('#source-story-title').textContent = 'Let’s start your story';
    const guidance = element('p', '', 'To start, choose a Format, Audience, or Voice in ');
    const newDraft = element('button', 'project-welcome-action', 'New Draft');
    newDraft.type = 'button';
    newDraft.setAttribute('aria-controls', 'composer-tools');
    newDraft.addEventListener('click', () => {
      railNavigation.open('newVariant');
      $('#composer-tools-heading').focus({ preventScroll: true });
    });
    guidance.append(element('span', 'project-welcome-label', 'New Draft'), newDraft);
    $('#source-story-body').replaceChildren(guidance);
    $('#output-placeholder').scrollTop = 0;
    return;
  }
  if (project.contentPreview && !latestOutput) {
    contentPreview.render(project.contentPreview);
    $('#output-placeholder').scrollTop = 0;
    return;
  }
  if (project.viewOriginalDraft) {
    const originalText = Array.isArray(project.document?.ops)
      ? project.document.ops.map(op => typeof op?.insert === 'string' ? op.insert : '').join('') : project.draftText || '';
    if (originalText.trim()) {
      contentPreview.render({ text: `# ${project.title}\n\n${originalText.trim()}` }, { readOnly: true });
      $('#output-placeholder').scrollTop = 0;
      return;
    }
  }
  contentPreview.hide();
  let story;
  if (latestOutput) {
    if (populateOutputContent(latestOutput)) saveProjects();
    const ops = Array.isArray(latestOutput.document?.ops) ? latestOutput.document.ops : [];
    const text = ops.map(op => typeof op?.insert === 'string' ? op.insert : '').join('') || latestOutput.draftText || '';
    story = { title: latestOutput.title, paragraphs: text.split(/\n+/).map(paragraph => paragraph.trim()).filter(Boolean) };
  } else story = project.sourceStory;
  if (!latestOutput && (!story || typeof story.title !== 'string' || !Array.isArray(story.paragraphs) || !story.paragraphs.length || !story.paragraphs.every(paragraph => typeof paragraph === 'string'))) {
    const sample = sampleVariant(project, []);
    populateOutputContent(sample);
    const paragraphs = sample.draftText.split(/\n\s*\n/);
    story = { title: sample.title, paragraphs: [...paragraphs.slice(0, 3), ...paragraphs.slice(-2)] };
    project.sourceStory = story;
    saveProjects();
  }
  contentPreview.render({ text: [`# ${story.title}`, ...story.paragraphs].join('\n\n') }, { readOnly: true });
  $('#output-placeholder').scrollTop = 0;
}

function dismissWordCountNotice(projectId, outputId) {
  const project = projects.find(entry => entry.id === projectId && !entry.deletedAt && !entry.archivedAt);
  const output = projectOutputs(project).find(entry => entry.id === outputId);
  if (!output?.wordCountNoticePending) return;
  delete output.wordCountNoticePending;
  saveProjects();
}

function showPendingWordCountNotice(project, output) {
  if (!output?.wordCountNoticePending || !output.shorterDraftCreated || !outputIsReady(output) || output.needsRegeneration || project.outputProcessing) return;
  // Let the completed draft paint before opening its saved Editorial Direction.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!projects.includes(project) || project.deletedAt || project.archivedAt || activeProjectId !== project.id || $('#composer').hidden
      || project.viewOriginalDraft || project.selectedOutputId !== output.id || !projectOutputs(project).includes(output)
      || !output.wordCountNoticePending || !outputIsReady(output) || output.needsRegeneration || project.outputProcessing) return;
    if (document.querySelector('dialog[open]') || sourceImport || newProjectUpload.isBusy()) { deferredOutputProjectId = project.id; return; }
    richEditor.showWordCountNotice();
  }));
}

function showEditorProject(project, { revealActiveCard = false } = {}) {
  const preserveRailScroll = activeProjectId === project.id && !$('#composer').hidden;
  const previousRailScrollTop = $('.composer-rail').scrollTop;
  if (project.searchQuery && pruneUnusedSearchCandidates(project)) saveProjects();
  closeComposer();
  captureDraftKeywords(project);
  railNavigation.closeTransient();
  activeProjectId = project.id;
  populateDraftOptions(document);
  searchExperience.hide();
  document.body.classList.remove('showing-results');
  document.body.classList.add('showing-composer');
  for (const section of ['home', 'workspace', 'project-start']) $(`#${section}`).hidden = true;
  $('#composer').hidden = false;
  resumeOutputProcessing(project, false);
  const allEditableOutputs = projectOutputs(project).filter(output => outputIsReady(output) || output.needsRegeneration);
  const editableOutputs = openEditorOutputs(project);
  const readyOutputs = editableOutputs.filter(outputIsReady).sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  const replacingSourceView = Boolean(project.viewOriginalDraft && editableOutputs.length);
  const showingSourceSearch = Boolean(project.sourceSearchOpen && project.searchQuery && project.viewOriginalDraft);
  const selectedOutput = showingSourceSearch ? null : editableOutputs.find(output => output.id === project.selectedOutputId) || readyOutputs[0] || editableOutputs[0];
  if (selectedOutput) {
    project.selectedOutputId = selectedOutput.id;
    project.viewOriginalDraft = false;
    project.selectedOutputIds = outputIsReady(selectedOutput) && !replacingSourceView ? [selectedOutput.id] : [...new Set([...selectedPendingOutputs(project).map(output => output.id), selectedOutput.id])];
    if (outputIsReady(selectedOutput)) populateOutputContent(selectedOutput);
    syncOwnMaterialSource(project, selectedOutput);
    saveProjects();
  }
  const allDraftTabsClosed = allEditableOutputs.length > 0 && !editableOutputs.length && !project.viewOriginalDraft;
  if (allDraftTabsClosed) {
    project.selectedOutputId = null;
    contentPreview.hide();
    $('#composer').classList.add('has-output');
    $('#composer-heading').textContent = 'Story workspace';
    $('#output-placeholder').classList.add('has-project-welcome');
    $('#source-story-content').classList.add('project-welcome');
    $('#source-story-title').hidden = true;
    $('#source-story-title').textContent = 'No open drafts';
    $('#source-story-body').replaceChildren(element('p', '', 'No open drafts. Select a card in Drafted to reopen one.'));
    $('#output-placeholder').hidden = false;
    $('#output-placeholder').scrollTop = 0;
  } else if (project.viewOriginalDraft || (project.awaitingOutput && !selectedOutput)) {
    $('#composer').classList.add('has-output');
    $('#composer-heading').textContent = 'Story workspace';
    if (project.searchQuery) {
      $('#composer').classList.add('has-search-results');
      searchExperience.show(project, { workspace: true });
    } else {
      renderSourceStory(project);
      $('#output-placeholder').hidden = false;
    }
    for (const key of ['format', 'audience', 'voice']) $(`#composer-${key}`).value = draftPreferenceValue(key, project.toolPreferences?.[key]);
    $('#main').focus({ preventScroll: true });
  } else {
    document.body.classList.add('editing-material');
    $('#composer').classList.add('has-editor');
    $('#composer-heading').textContent = 'Story editor';
    richEditor.open(selectedOutput ? { ...project, ...selectedOutput, shareText: typeof selectedOutput.shareText === 'string' ? selectedOutput.shareText : undefined, shareTextEdited: selectedOutput.shareTextEdited === true, editorialDirection: typeof selectedOutput.editorialDirection === 'string' ? selectedOutput.editorialDirection : '', id: project.id, directionOutputId: selectedOutput.id, toolPreferences: project.toolPreferences } : project);
  }
  $('#composer-editorial-direction').value = typeof project.editorialDirection === 'string' ? project.editorialDirection : '';
  $('#composer-target-word-count').value = normalizeWordCount(project.targetWordCount);
  toolDropdowns.refresh();
  updateComposerActions();
  renderOutputs(project);
  if ($('#show-sources').getAttribute('aria-expanded') === 'true') renderProjectSources(project);
  requestAnimationFrame(() => {
    if (activeProjectId !== project.id || $('#composer').hidden) return;
    const mobile = window.matchMedia(breakpointQuery()).matches;
    if (!mobile) $('.composer-rail').scrollTop = preserveRailScroll ? previousRailScrollTop : 0;
    if (revealActiveCard || mobile) revealOutputRegion($('#output-list [data-active="true"]'));
  });
  restoreComposerPanels(project);
  closeProfile();
  document.title = `${selectedOutput?.title || project.title} — CSA`;
  try { sessionStorage.setItem('csa.editor.active.v1', project.id); } catch { /* Drafts still save to local project storage. */ }
  window.scrollTo({ top: 0 });
  showPendingWordCountNotice(project, selectedOutput);
}

function closeProfile() {
  railNavigation.close('profile');
}

function updateComposerActions() {
  const project = projects.find(project => project.id === activeProjectId);
  keywordsField.render(project);
  const hasSources = hasSelectedSources(project);
  const hasContent = ($('#composer').classList.contains('has-link-cards') || $('#composer').classList.contains('has-search-results')) ? hasSources : !$('#material-editor').hidden ? richEditor.hasContent() : !$('#output-placeholder').hidden && ($('#content-preview').hidden || contentPreview.hasContent());
  const processing = Boolean(project?.outputProcessing);
  const processingLabel = project?.outputProcessing?.kind === 'revision' ? 'Revising Draft' : 'Creating Draft';
  const canConfigure = (hasSources || hasContent || Boolean(project?.variantPreset)) && !processing;
  for (const key of ['format', 'audience', 'voice']) {
    const select = $(`#composer-${key}`);
    select.disabled = !canConfigure;
    select.title = canConfigure ? '' : processing ? processingLabel : 'Add content first';
  }
  toolDropdowns.refresh();
  savedDrafts.render();
  const hasSelection = hasDraftSelection(Object.fromEntries(['format', 'audience', 'voice'].map(key => [key, $(`#composer-${key}`).value])));
  const enabled = hasSources && hasSelection && !processing;
  $('.create-variant').disabled = !enabled;
  $('.create-variant').title = processing ? processingLabel : !hasSources ? 'Select a source first' : !hasSelection ? 'Select a setting first' : 'Add to List';
}

function ensureComposerProject(allowEmpty = false) {
  let project = projects.find(entry => entry.id === activeProjectId);
  if (project || $('#composer').hidden) return project;
  const preferences = Object.fromEntries(['format', 'audience', 'voice'].map(name => [name, $(`#composer-${name}`).value]));
  const direction = $('#composer-editorial-direction').value;
  if (!allowEmpty && !Object.values(preferences).some(Boolean) && !direction.trim()) return null;
  project = createProject([], { kind: 'draft', awaitingOutput: true, toolPreferences: preferences, editorialDirection: direction, targetWordCount: $('#composer-target-word-count').value, open: false });
  activeProjectId = project.id;
  $('#show-sources').hidden = false;
  document.title = `${project.title} — CSA`;
  try { sessionStorage.setItem('csa.editor.active.v1', project.id); } catch { /* Project storage still keeps the guidance and selections. */ }
  return project;
}

createEditorExpansion({
  trigger: $('#editor-expand'), canvas: $('.composer-canvas'), editor: $('#material-editor'), workspace: $('#composer'),
  occludedElements: [$('#navigation-drawer'), $('.composer-rail')],
  onBeforeExpand() {
    roleSelector.close(); railNavigation.closeTransient(); savedDrafts.close(); toolDropdowns.close();
    richEditor.closePanels(); draftSourcesPopover.close(); contentCardEditing.close();
  },
});

function updateComposerCollapseControl() {
  const mobile = window.matchMedia(breakpointQuery()).matches;
  const trigger = $('#toggle-new-variant');
  const action = `${newDraftDisclosure.expanded ? 'Collapse' : 'Expand'} ${mobile ? 'New Draft' : 'New Draft and Content'}`;
  trigger.setAttribute('aria-controls', mobile ? 'composer-variant-form' : 'composer-variant-form composer-outputs');
  trigger.setAttribute('aria-label', action);
  trigger.title = newDraftDisclosure.expanded ? action : '';
  const icon = trigger.querySelector('[data-panel-collapse-icon]');
  if (icon) icon.textContent = newDraftDisclosure.expanded ? 'right_panel_open' : 'assignment';
  const rail = $('.composer-rail');
  const canOpen = !mobile && !newDraftDisclosure.expanded;
  rail.tabIndex = canOpen ? 0 : -1;
  rail.setAttribute('aria-label', canOpen ? 'Project tools and contents. Press Enter to open panel.' : 'Project tools and contents');
}

function setComposerCollapsed(collapsed, { animate = false, persist = true } = {}) {
  collapsed = Boolean(collapsed);
  if (newDraftDisclosure.expanded === collapsed || contentDisclosure.expanded === collapsed) richEditor.closeDirection();
  if (collapsed) {
    const rail = $('.composer-rail');
    if (rail.contains(document.activeElement)) $('#toggle-new-variant').focus({ preventScroll: true });
    toolDropdowns.close(); savedDrafts.close(); contentCardEditing.close(); draftSourcesPopover.close();
  }
  // The desktop drawer animates horizontally as one unit, like the left drawer.
  newDraftDisclosure.setExpanded(!collapsed, { animate: false });
  contentDisclosure.setExpanded(!collapsed, { animate: false });
  if (collapsed) $('.composer-rail').scrollTop = 0;
  updateComposerCollapseControl();
  const project = projects.find(entry => entry.id === activeProjectId);
  if (persist && project && (project.newVariantCollapsed !== collapsed || project.contentCollapsed !== collapsed)) {
    project.newVariantCollapsed = collapsed;
    project.contentCollapsed = collapsed;
    saveProjects();
  }
}

function setNewVariantCollapsed(collapsed, { animate = false, persist = true } = {}) {
  if (!window.matchMedia(breakpointQuery()).matches) {
    setComposerCollapsed(collapsed, { animate, persist });
    return;
  }
  if (newDraftDisclosure.expanded === collapsed) richEditor.closeDirection();
  if (collapsed) { toolDropdowns.close(); savedDrafts.close(); }
  newDraftDisclosure.setExpanded(!collapsed, { animate });
  updateComposerCollapseControl();
}

$('#toggle-new-variant').addEventListener('click', () => {
  setNewVariantCollapsed(newDraftDisclosure.expanded, { animate: true });
});

$('.composer-rail').addEventListener('click', event => {
  if (newDraftDisclosure.expanded || window.matchMedia(breakpointQuery()).matches || document.querySelector('dialog[open]')) return;
  if (event.target.closest('button, a, input, textarea, select')) return;
  setComposerCollapsed(false, { animate: true });
});
$('.composer-rail').addEventListener('keydown', event => {
  if (event.target !== $('.composer-rail') || !['Enter', ' '].includes(event.key)) return;
  if (newDraftDisclosure.expanded || window.matchMedia(breakpointQuery()).matches || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  setComposerCollapsed(false, { animate: true });
  $('#toggle-new-variant').focus({ preventScroll: true });
});

function setContentCollapsed(collapsed, { animate = false, persist = true } = {}) {
  if (!window.matchMedia(breakpointQuery()).matches) {
    setComposerCollapsed(collapsed, { animate, persist });
    return;
  }
  if (contentDisclosure.expanded === collapsed) richEditor.closeDirection();
  if (collapsed) { contentCardEditing.close(); draftSourcesPopover.close(); }
  contentDisclosure.setExpanded(!collapsed, { animate });
}

$('#toggle-content').addEventListener('click', () => {
  setContentCollapsed(contentDisclosure.expanded, { animate: true });
});

function restoreComposerPanels(project) {
  if (window.matchMedia(breakpointQuery()).matches) {
    setNewVariantCollapsed(Boolean(project.newVariantCollapsed), { persist: false });
    setContentCollapsed(Boolean(project.contentCollapsed), { persist: false });
  } else {
    // A legacy mixed state should reveal both sections instead of hiding either one.
    setComposerCollapsed(project.newVariantCollapsed === true && project.contentCollapsed === true);
  }
}

const composerDisclosureMedia = window.matchMedia(breakpointQuery());
composerDisclosureMedia.addEventListener('change', () => {
  const project = projects.find(entry => entry.id === activeProjectId);
  if (!project || $('#composer').hidden) return;
  if (composerDisclosureMedia.matches) {
    // Mobile overlays open separately without changing the saved desktop state.
    setNewVariantCollapsed(false, { persist: false });
    setContentCollapsed(false, { persist: false });
  } else restoreComposerPanels(project);
});
updateComposerCollapseControl();

$('.create-variant').addEventListener('click', () => {
  if ($('.create-variant').disabled) return;
  const selections = ['format', 'audience', 'voice'].flatMap(key => {
    const select = $(`#composer-${key}`);
    return select.value ? [{ key, value: select.value, label: select.options[select.selectedIndex].textContent }] : [];
  });
  richEditor.flush();
  const project = projects.find(entry => entry.id === activeProjectId);
  if (!project || project.outputProcessing || !hasSelectedSources(project) || !hasDraftSelection(Object.fromEntries(['format', 'audience', 'voice'].map(key => [key, $(`#composer-${key}`).value])))) return;
  if (!keywordsField.validate(project, null, () => $('.create-variant').click())) return;
  project.editorialDirection = $('#composer-editorial-direction').value;
  setProjectWordCount(project, $('#composer-target-word-count').value);
  const output = sampleVariant(project, selections);
  project.lastPendingOutputId = output.id;
  project.selectedOutputIds = [...selectedPendingOutputs(project).map(entry => entry.id), output.id];
  project.selectedOutputId = null;
  project.viewOriginalDraft = true;
  delete project.variantPreset;
  project.outputs = [output, ...projectOutputs(project)];
  outputViews.set(project.id, 'pending');
  project.newVariantCollapsed = false;
  setNewVariantCollapsed(false);
  project.toolPreferences = { format: '', audience: '', voice: '' };
  project.editorialDirection = '';
  $('#composer-editorial-direction').value = '';
  for (const key of ['format', 'audience', 'voice']) $(`#composer-${key}`).value = '';
  toolDropdowns.close();
  toolDropdowns.refresh();
  updateComposerActions();
  project.updatedAt = Date.now();
  saveProjects();
  showEditorProject(project);
  if (window.matchMedia(breakpointQuery()).matches) railNavigation.open('newVariant');
  $('#composer-format-trigger')?.focus({ preventScroll: true });
});

$('#output-list').addEventListener('click', event => {
  const similarity = event.target.closest('[data-view-similarities]');
  if (similarity) {
    if (!similarity.disabled) viewAudienceSimilarities(similarity.dataset.viewSimilarities, similarity);
    return;
  }
  const project = projects.find(entry => entry.id === activeProjectId);
  if (!project) return;
  const direction = event.target.closest('[data-variant-direction]');
  if (direction) { openVariantDirection(direction); return; }
  const sources = event.target.closest('[data-variant-sources]');
  if (sources) { openVariantSources(sources); return; }
  const save = event.target.closest('[data-save-output]');
  if (save) {
    if (project.outputProcessing || save.disabled) return;
    const outputId = save.dataset.saveOutput;
    richEditor.flush();
    const output = projectOutputs(project).find(entry => entry.id === outputId);
    if (!output) return;
    if (output.isFavorite) removeSavedDraft(project.id, output.id);
    else {
      if (!saveDraftSetup(projects, project.id, output.id)) return;
      const persisted = saveProjects();
      renderOutputs(project);
      notify(persisted ? 'Draft settings saved' : 'Draft settings saved for this session only');
    }
    [...$('#output-list').querySelectorAll('[data-save-output]')].find(button => button.dataset.saveOutput === outputId)?.focus({ preventScroll: true });
    return;
  }
  if (event.target.closest('.output-card-actions')) return;
  const card = event.target.closest('.output-card')?.querySelector('.output-open');
  if (!card || card.disabled) return;
  const output = projectOutputs(project).find(entry => entry.id === card.dataset.outputId);
  if (!output) return;
  if (!outputIsReady(output)) {
    if (project.outputProcessing) return;
    richEditor.flush();
    const ids = new Set(selectedPendingOutputs(project).map(entry => entry.id));
    if (ids.has(output.id)) ids.delete(output.id); else ids.add(output.id);
    project.selectedOutputIds = [...ids];
    saveProjects();
    const restoreFocus = document.activeElement === card;
    renderOutputs(project);
    if (restoreFocus) [...$('#output-list').querySelectorAll('.output-open')].find(button => button.dataset.outputId === output.id)?.focus({ preventScroll: true });
    return;
  }
  if (outputViews.get(project.id) !== 'created' || project.deletedAt || project.archivedAt) return;
  openEditorTab(output.id);
});

function openVariantDirection(button) {
  if (button.disabled) return;
  const outputId = button.dataset.variantDirection;
  const wasOpen = button.getAttribute('aria-expanded') === 'true';
  richEditor.flush();
  toolDropdowns.close();
  draftSourcesPopover.close();
  contentCardEditing.close();
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  const output = projectOutputs(project).find(entry => entry.id === outputId);
  const trigger = button.isConnected ? button : [...$('#output-list').querySelectorAll('[data-variant-direction]')].find(entry => entry.dataset.variantDirection === outputId);
  if (!project || !output || !trigger || trigger.disabled) { richEditor.closeDirection(); return; }
  if (wasOpen) { richEditor.closeDirection(); dismissWordCountNotice(project.id, output.id); trigger.focus({ preventScroll: true }); return; }
  richEditor.showDirectionFor(trigger, output, project.id);
}

function openVariantSources(button) {
  const outputId = button.dataset.variantSources;
  const container = button.closest('#editor-variant-labels') || button.closest('#output-list');
  const wasOpen = button.getAttribute('aria-expanded') === 'true';
  richEditor.flush();
  toolDropdowns.close();
  richEditor.closePanels();
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  const output = projectOutputs(project).find(entry => entry.id === outputId);
  const trigger = button.isConnected ? button : [...(container?.querySelectorAll('[data-variant-sources]') || [])].find(entry => entry.dataset.variantSources === outputId);
  if (!project || !output || !trigger) { draftSourcesPopover.close(); return; }
  if (wasOpen && !draftSourcesPopover.isOpen) { trigger.focus({ preventScroll: true }); return; }
  draftSourcesPopover.toggle(trigger, { project, output });
}

$('#editor-variant-labels').addEventListener('click', event => {
  const feedback = event.target.closest('[data-variant-feedback]');
  if (feedback) {
    richEditor.flush();
    const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
    const output = projectOutputs(project).find(entry => entry.id === feedback.dataset.variantFeedback && outputIsReady(entry) && !entry.needsRegeneration);
    if (output && !project.outputProcessing) {
      toolDropdowns.close();
      richEditor.closePanels();
      variantFeedback.open(project, output, feedback.dataset.feedbackRating);
    }
    return;
  }
  const button = event.target.closest('[data-variant-sources]');
  if (button) openVariantSources(button);
});

$('#editor-revision-tools').addEventListener('click', event => {
  const revision = event.target.closest('[data-request-revision]');
  if (!revision || revision.disabled) return;
  richEditor.flush();
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  const output = projectOutputs(project).find(entry => entry.id === revision.dataset.requestRevision && outputIsReady(entry) && !entry.needsRegeneration);
  if (output && !project.outputProcessing) revisionRequests.open(project, output);
});

function requestVariantRevision({ projectId, outputId, instructions }) {
  richEditor.flush();
  const project = projects.find(entry => entry.id === projectId && entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  const output = projectOutputs(project).find(entry => entry.id === outputId && outputIsReady(entry) && !entry.needsRegeneration);
  const text = typeof instructions === 'string' ? instructions.trim() : '';
  if (!output || project.outputProcessing || !text || text.length > 8000) return false;
  const requestedAt = Date.now();
  const previousUpdatedAt = project.updatedAt;
  project.updatedAt = requestedAt;
  project.outputProcessing = { kind: 'revision', ids: [outputId], openOutputId: outputId, instructions: text, requestedAt, readyAt: requestedAt + tokenNumber('component.drafting.revision-duration') };
  if (!saveProjects()) { delete project.outputProcessing; project.updatedAt = previousUpdatedAt; return false; }
  outputViews.set(project.id, 'created');
  renderOutputs(project);
  updateComposerActions();
  resumeOutputProcessing(project);
  requestAnimationFrame(() => {
    if (activeProjectId !== projectId || $('#composer').hidden) return;
    revealOutputRegion($('#output-list [data-revising="true"]'));
  });
  return true;
}

function cancelOutputProcessing(project, job) {
  if (project.outputProcessing !== job) return;
  const pendingIds = job.ids.filter(id => projectOutputs(project).some(output => output.id === id && !outputIsReady(output)));
  project.selectedOutputIds = [...new Set([...selectedOutputs(project).map(output => output.id), ...pendingIds])];
  outputViews.set(project.id, 'pending');
  delete project.outputProcessing;
  saveProjects();
  if (activeProjectId === project.id && !$('#composer').hidden) {
    renderOutputs(project);
    updateComposerActions();
    $('#create-output').focus({ preventScroll: true });
  }
}

function finishOutputProcessing(project, renderWhenReady = true) {
  const job = project.outputProcessing;
  if (!job || !projects.includes(project) || project.deletedAt || project.archivedAt) return;
  clearTimeout(outputTimers.get(project.id));
  outputTimers.delete(project.id);
  const outputs = job.ids.map(id => projectOutputs(project).find(output => output.id === id));
  if (job.kind !== 'revision' && (outputs.some(output => !output) || (job.editorialDirections && outputs.some((output, index) => (output.editorialDirection || '') !== job.editorialDirections[index])))) {
    cancelOutputProcessing(project, job);
    return;
  }
  const ids = new Set(job.ids);
  project.selectedOutputIds = [...new Set([...selectedOutputs(project).map(output => output.id), ...ids])];
  const active = activeProjectId === project.id && !$('#composer').hidden;
  const deferRender = document.querySelector('dialog[open]') || sourceImport || newProjectUpload.isBusy();
  if (active && !deferRender) richEditor.close();
  for (const output of projectOutputs(project)) {
    if (ids.has(output.id)) {
      if (job.kind === 'revision') {
        reviseSampleOutput(output, job.instructions, job.requestedAt);
        delete output.wordCountNoticePending;
      }
      else {
        output.status = 'ready';
        delete output.needsRegeneration;
        output.processedAt = Date.now();
        populateOutputContent(output);
        const requested = requestedEditorialWordCount(output.editorialDirection);
        delete output.shorterDraftAccepted;
        if (requested > INITIAL_DRAFT_WORD_LIMIT && outputWordCount(output) < requested) {
          output.shorterDraftCreated = true;
          output.wordCountNoticePending = true;
        } else {
          delete output.shorterDraftCreated;
          delete output.wordCountNoticePending;
        }
      }
    }
  }
  if (job.kind !== 'revision') captureDraftKeywords(project);
  if (job.kind !== 'revision' && Array.isArray(project.closedEditorOutputIds)) {
    project.closedEditorOutputIds = project.closedEditorOutputIds.filter(id => !ids.has(id));
  }
  const latestCreated = projectOutputs(project).find(output => output.id === job.openOutputId && outputIsReady(output)) || projectOutputs(project).filter(output => ids.has(output.id) && outputIsReady(output)).sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))[0];
  if (latestCreated) outputViews.set(project.id, 'created');
  if (latestCreated && job.kind !== 'revision') { project.selectedOutputId = latestCreated.id; project.viewOriginalDraft = false; }
  delete project.selectedPendingOutputIds;
  delete project.outputProcessing;
  // Calculate as part of drafting/revision completion, before the ready UI appears.
  prepareAudienceSimilarities(project);
  if (job.kind === 'revision') project.updatedAt = Date.now();
  saveProjects();
  if (active && renderWhenReady) {
    if (deferRender) deferredOutputProjectId = project.id;
    else { railNavigation.closeTransient(); showEditorProject(project); }
  }
  if (job.kind === 'revision') notify('Revision complete');
}

function resumeOutputProcessing(project, renderWhenReady = true) {
  const job = project.outputProcessing;
  if (!job || !Array.isArray(job.ids) || !Number.isFinite(job.readyAt)) return;
  if (job.readyAt <= Date.now()) { finishOutputProcessing(project, renderWhenReady); return; }
  if (!outputTimers.has(project.id)) outputTimers.set(project.id, setTimeout(() => {
    outputTimers.delete(project.id);
    if (project.outputProcessing === job) finishOutputProcessing(project);
    else resumeOutputProcessing(project);
  }, job.readyAt - Date.now()));
}

function startOutputProcessing(project, outputs) {
  if (project.outputProcessing || !outputs.length) return false;
  if (!keywordsField.validate(project, outputs[0], () => startOutputProcessing(project, outputs))) return false;
  richEditor.flush();
  captureDraftKeywords(project, outputs);
  project.outputProcessing = {
    ids: outputs.map(output => output.id),
    editorialDirections: outputs.map(output => output.editorialDirection || ''),
    openOutputId: outputs[0].id,
    readyAt: Date.now() + tokenNumber('component.drafting.processing-duration')
  };
  if (!saveProjects()) { delete project.outputProcessing; return false; }
  renderOutputs(project);
  updateComposerActions();
  resumeOutputProcessing(project);
  return true;
}

// Keep unfinished planning separate from approved plans used for drafting.
const editorialPlanEdits = new Map();

function rememberEditorialPlanEdits({ projectId, plans }) {
  const project = projects.find(entry => entry.id === projectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || !Array.isArray(plans)) return;
  const pendingIds = new Set(projectOutputs(project).filter(output => !outputIsReady(output) || output.needsRegeneration).map(output => output.id));
  const edits = editorialPlanEdits.get(projectId) || new Map();
  for (const plan of plans) {
    if (!pendingIds.has(plan?.outputId)) continue;
    edits.set(plan.outputId, Object.fromEntries(['angle', 'focus', 'structure', 'tone'].map(key => [key, plan[key]])));
  }
  editorialPlanEdits.set(projectId, edits);
}

function updateEditorialPlanAction(project) {
  const outputs = selectedPendingOutputs(project);
  const review = $('#review-output');
  review.hidden = roleSelector.value !== 'Trend Hunter' || outputs.length < 2;
  review.disabled = Boolean(project?.outputProcessing) || review.hidden;
  $('#create-output-label').textContent = 'Draft';
}

function confirmEditorialPlans({ projectId, plans }) {
  const project = projects.find(entry => entry.id === projectId && entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || project.outputProcessing || roleSelector.value !== 'Trend Hunter' || !Array.isArray(plans)) return false;
  const outputs = selectedPendingOutputs(project);
  const planIds = new Set(plans.map(plan => plan?.outputId));
  if (outputs.length < 2 || plans.length !== outputs.length || planIds.size !== outputs.length ||
      outputs.some(output => !planIds.has(output.id)) ||
      plans.some(plan => ['angle', 'focus', 'structure', 'tone'].some(key => typeof plan?.[key] !== 'string' || !plan[key].trim()))) return false;
  if (!keywordsField.validate(project, outputs[0], () => confirmEditorialPlans({ projectId, plans }))) return false;
  const previous = outputs.map(output => ({ output, hadPlan: Object.hasOwn(output, 'editorialPlan'), plan: output.editorialPlan }));
  for (const output of outputs) applyEditorialPlan(output, plans.find(plan => plan.outputId === output.id));
  if (startOutputProcessing(project, outputs)) {
    const edits = editorialPlanEdits.get(projectId);
    for (const output of outputs) edits?.delete(output.id);
    return true;
  }
  for (const entry of previous) {
    if (entry.hadPlan) entry.output.editorialPlan = entry.plan;
    else delete entry.output.editorialPlan;
  }
  return false;
}

$('#create-output').addEventListener('click', () => {
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || project.outputProcessing) return;
  const outputs = selectedPendingOutputs(project);
  if (!outputs.length) return;
  startOutputProcessing(project, outputs);
});

$('#review-output').addEventListener('click', () => {
  const project = projects.find(entry => entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
  if (!project || project.outputProcessing || roleSelector.value !== 'Trend Hunter') return;
  const outputs = selectedPendingOutputs(project);
  if (outputs.length < 2) return;
  richEditor.flush();
  const edits = editorialPlanEdits.get(project.id);
  const plans = buildEditorialPlans(outputs).map(plan => ({ ...plan, ...edits?.get(plan.outputId) }));
  editorialPlanReview.open({ projectId: project.id, plans, opener: $('#review-output') });
});

$('#composer-editorial-direction').addEventListener('input', () => {
  const project = ensureComposerProject();
  if (!project) return;
  if (project.editorialDirection !== $('#composer-editorial-direction').value) delete project.variantPreset;
  project.editorialDirection = $('#composer-editorial-direction').value;
  if ($('#composer').classList.contains('has-search-results')) searchExperience.syncDirection(project.editorialDirection);
  project.updatedAt = Date.now();
  saveProjects();
});
$('#composer-target-word-count').addEventListener('change', () => {
  const project = ensureComposerProject();
  if (!project) return;
  setProjectWordCount(project, $('#composer-target-word-count').value);
  project.updatedAt = Date.now();
  saveProjects();
  updateComposerActions();
});
for (const key of ['format', 'audience', 'voice']) $(`#composer-${key}`).addEventListener('change', () => {
  const preferences = Object.fromEntries(['format', 'audience', 'voice'].map(name => [name, $(`#composer-${name}`).value]));
  const project = ensureComposerProject();
  if (project) {
    updatePresetPreferences(project, preferences);
    project.updatedAt = Date.now();
    saveProjects();
  }
  updateComposerActions();
});

$('#source-input').addEventListener('input', () => {
  $('#start-button').disabled = !['links', 'search'].includes(classifyProjectSearchInput($('#source-input').value).kind);
});

$('#start-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $('#source-input').value.trim();
  submitSource(input);
});

function setWorkspaceSearchQuery(project, query) {
  pruneUnusedSearchCandidates(project);
  project.searchQuery = query;
}

function pruneUnusedSearchCandidates(project) {
  const outputs = Array.isArray(project.outputs) ? project.outputs : [];
  // Old drafts can refer to sources by position; removing rows would shift that history.
  if (outputs.some(output => !Array.isArray(output.sourceSnapshots) && output.selectedSourceIndexes?.length)) return false;
  const capturedKeys = new Set(outputs.flatMap(output => Array.isArray(output.sourceSnapshots) ? output.sourceSnapshots : [])
    .filter(source => source && typeof source === 'object').map(sourceIdentityKey));
  const candidates = new Map();
  const sourceFields = new Set(['type', 'title', 'text', 'selected', 'addedToCsa', 'searchQuery', 'searchArticleId']);
  const retained = project.sources.filter(source => {
    if (source.selected !== false || source.addedToCsa !== false || typeof source.searchQuery !== 'string' || !source.searchArticleId
      || Object.keys(source).some(key => !sourceFields.has(key)) || capturedKeys.has(sourceIdentityKey(source))) return true;
    if (!candidates.has(source.searchQuery)) candidates.set(source.searchQuery, sampleSearchSources(source.searchQuery));
    const candidate = candidates.get(source.searchQuery).find(entry => entry.searchArticleId === source.searchArticleId);
    return !candidate || source.type !== candidate.type || source.title !== candidate.title || source.text !== candidate.text;
  });
  if (retained.length === project.sources.length) return false;
  project.sources = retained;
  return true;
}

function applyWorkspaceSearchSelection(project, selection, addedArticleIds, query) {
  if (query !== project.searchQuery) return false;
  const selected = new Set(selection);
  const ready = new Set(addedArticleIds || []);
  for (const candidate of sampleSearchSources(query)) {
    let source = project.sources.find(saved => saved.searchQuery === query && saved.searchArticleId === candidate.searchArticleId);
    if (!source && selected.has(candidate.searchArticleId)) {
      source = { ...candidate, selected: false, addedToCsa: false };
      project.sources.push(source);
      project.removedSourceKeys = (project.removedSourceKeys || []).filter(key => key !== sourceIdentityKey(source));
    }
    if (!source) continue;
    source.selected = selected.has(source.searchArticleId);
    source.addedToCsa = source.addedToCsa === true || ready.has(source.searchArticleId);
  }
  pruneUnusedSearchCandidates(project);
  return true;
}

function startSearch(query) {
  railNavigation.close('sources', false, { animate: false });
  railNavigation.closeDrawer();
  const project = createProject([], { title: titleFrom(query), kind: 'draft', awaitingOutput: true, linkCards: true, searchQuery: query, open: false });
  setWorkspaceSearchQuery(project, query);
  saveProjects();
  showProject(project.id);
}

async function submitSource(input) {
  const parsed = classifyProjectSearchInput(input);
  if (!['links', 'search'].includes(parsed.kind) || sourceImport || newProjectUpload.isBusy()) return false;
  const targetProjectId = sourceTargetProjectId;
  const originProjectId = activeProjectId;
  if (targetProjectId && !projects.some(project => project.id === targetProjectId && !project.deletedAt && !project.archivedAt)) return false;
  const dialog = $('#new-project-dialog');
  if (parsed.kind === 'search') {
    if (dialog.open) dialog.close();
    if (targetProjectId) showSourceAdditionResults(parsed.query, targetProjectId);
    else startSearch(parsed.query);
    return true;
  }
  const urls = [...new Set(parsed.urls)];
  const fromDialog = dialog.open;
  const request = { controller: new AbortController() };
  sourceImport = request;
  const controls = [...document.querySelectorAll('#new-project-dialog button, #new-project-dialog input, #new-project-dialog textarea, #start-form button, #start-form input, #source-input, .results-search-form button, .results-search-form input')].map(control => [control, control.disabled]);
  for (const [control] of controls) control.disabled = true;
  const button = $('#new-project-submit');
  const label = button.textContent;
  button.textContent = 'Getting Source Details…';
  dialog.setAttribute('aria-busy', 'true');
  $('#new-project-drop-zone').setAttribute('aria-disabled', 'true');
  $('#new-project-link-status').textContent = 'Getting source details';
  try {
    let metadata;
    try { metadata = await resolveArticleMetadata(urls, { signal: request.controller.signal }); }
    catch { metadata = urls.map(url => ({ url, metadataStatus: 'fallback', headlineSource: 'url' })); }
    if (request.controller.signal.aborted || sourceImport !== request
      || sourceTargetProjectId !== targetProjectId || activeProjectId !== originProjectId
      || (fromDialog && !dialog.open)) return false;
    const sources = sourceLinkArticles(metadata).map(article => ({
      type: 'link', title: article.title, url: article.url,
      description: article.description || '', excerpt: article.excerpt,
      headlineSource: article.headlineSource || 'url', metadataStatus: article.metadataStatus || 'fallback',
      selected: true, addedToCsa: false,
    }));
    if (targetProjectId) {
      const target = projects.find(project => project.id === targetProjectId && !project.deletedAt);
      if (!target) return false;
      if (dialog.open) dialog.close();
      return await appendProjectSources(sources, targetProjectId);
    } else {
      if (dialog.open) dialog.close();
      const project = createProject([], { title: projectTitleFromSources(sources) || 'Untitled story', kind: 'draft', awaitingOutput: true, linkCards: true, open: false });
      return await appendProjectSources(sources, project.id);
    }
    return true;
  } finally {
    if (sourceImport === request) sourceImport = null;
    button.textContent = label;
    dialog.removeAttribute('aria-busy');
    $('#new-project-drop-zone').removeAttribute('aria-disabled');
    $('#new-project-link-status').textContent = '';
    for (const [control, disabled] of controls) control.disabled = disabled;
    if (fromDialog && !dialog.open) newProjectUpload.reset();
    updateStarterInput();
    renderDeferredOutput();
  }
}

function updateStarterInput() {
  const field = $('#new-project-query');
  const formatted = formatSourceLinks(field.value);
  if (formatted !== field.value) {
    const caret = field.selectionStart + formatted.length - field.value.length;
    field.value = formatted;
    field.setSelectionRange(Math.max(0, caret), Math.max(0, caret));
  }
  const kind = classifyProjectSearchInput(field.value).kind;
  const valid = ['links', 'search'].includes(kind);
  const invalid = kind === 'invalid';
  field.setCustomValidity(invalid ? 'Enter a topic or paste valid article URLs. Keep topics and links separate.' : '');
  field.setAttribute('aria-invalid', String(invalid));
  const error = $('#new-project-link-error');
  if (error) error.hidden = !invalid;
  $('#new-project-submit').disabled = newProjectUpload.isBusy() || !valid;
  return valid;
}
$('#new-project-query').addEventListener('input', updateStarterInput);
$('#new-project-query').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  if (event.metaKey || event.ctrlKey) {
    event.preventDefault();
    if (updateStarterInput()) $('#new-project-search-form').requestSubmit();
  }
});
$('#new-project-search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (newProjectUpload.isBusy() || !updateStarterInput()) return;
  const input = $('#new-project-query').value.trim();
  void submitSource(input);
});
async function downloadSource(source) {
  try { await downloadDocument(source); }
  catch (error) { notify(error.message || 'Couldn’t download document. Try again'); }
}

$('.brand').addEventListener('click', () => showHome());
$('#new-project').addEventListener('click', showProjectStart);
$('#new-project-material').addEventListener('click', startOwnMaterial);
$('#back-home').addEventListener('click', () => showHome());
$('#back-dashboard').addEventListener('click', () => showHome());

function setMaterialMode(mode) {
  materialMode = mode;
  for (const button of document.querySelectorAll('[data-tab]')) {
    const selected = button.dataset.tab === mode;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  $('#upload-panel').hidden = mode !== 'upload';
  $('#paste-panel').hidden = mode !== 'paste';
  clearError();
  updateMaterialButton();
}

function openMaterial(mode, append = false) {
  addingToProject = append;
  selectedFiles = [];
  $('#file-input').value = '';
  $('#material-text').value = '';
  $('#selected-files').replaceChildren();
  $('#material-title').textContent = append ? 'Add your material' : 'Start with your material';
  $('#material-cancel').textContent = 'Cancel';
  $('#file-status').textContent = '';
  $('#use-material').textContent = append ? 'Add to Project' : 'Start Creating';
  setMaterialMode(mode);
  closeProfile();
  $('#material-dialog').showModal();
  if (mode === 'paste') $('#material-text').focus();
}

for (const button of document.querySelectorAll('[data-material]')) button.addEventListener('click', () => openMaterial(button.dataset.material));
$('#add-material').addEventListener('click', () => openMaterial('upload', true));
for (const button of document.querySelectorAll('[data-tab]')) {
  button.addEventListener('click', () => setMaterialMode(button.dataset.tab));
  button.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      setMaterialMode(event.key === 'Home' ? 'upload' : event.key === 'End' ? 'paste' : materialMode === 'upload' ? 'paste' : 'upload');
      $(`#${materialMode}-tab`).focus();
    }
  });
}

function uploadElement(id) {
  return $(`#${id}`);
}

function updateMaterialButton() {
  uploadElement('use-material').disabled = materialBusy || (materialMode === 'upload' ? selectedFiles.length === 0 : !$('#material-text').value.trim());
}

function clearError() {
  uploadElement('material-error').hidden = true;
  uploadElement('material-error').textContent = '';
}

function showError(message) {
  uploadElement('material-error').textContent = message;
  uploadElement('material-error').hidden = false;
}

function formatBytes(size) {
  return size < 1024 ? `${size} B` : size < 1048576 ? `${Math.round(size / 1024)} KB` : `${(size / 1048576).toFixed(1)} MB`;
}

function renderFiles() {
  uploadElement('selected-files').replaceChildren(...selectedFiles.map((file, index) => {
    const item = element('li');
    const remove = element('button', 'icon-button');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${file.name}`);
    remove.append(icon('close'));
    remove.addEventListener('click', () => {
      selectedFiles.splice(index, 1);
      clearError();
      renderFiles();
      (uploadElement('selected-files').querySelector('button') || uploadElement('file-input')).focus();
    });
    item.append(element('span', '', `${file.name} · ${formatBytes(file.size)}`), remove);
    return item;
  }));
  uploadElement('file-status').textContent = selectedFiles.length ? `${selectedFiles.length} ${selectedFiles.length === 1 ? 'document' : 'documents'} selected` : '';
  updateMaterialButton();
}

function selectFiles(files) {
  if (materialBusy) return;
  clearError();
  const rejected = [];
  for (const file of files) {
    const extension = file.name.split('.').pop().toLowerCase();
    if (!acceptedExtensions.has(extension) || file.size === 0 || file.size > 10 * 1024 * 1024) {
      rejected.push(file.name);
    } else if (!selectedFiles.some((entry) => entry.name === file.name && entry.size === file.size && entry.lastModified === file.lastModified)) {
      if (selectedFiles.length < 20) selectedFiles.push(file);
      else rejected.push(file.name);
    }
  }
  if (rejected.length) showError(`Couldn't add ${rejected.join(', ')}. Choose a non-empty, supported file up to 10 MB, with no more than 20 files at a time.`);
  renderFiles();
}

{
  const input = $('#file-input');
  const zone = $('#drop-zone');
  input.addEventListener('change', event => {
    selectFiles(event.target.files);
    event.target.value = '';
  });
  zone.addEventListener('dragover', event => { event.preventDefault(); zone.classList.add('dragging'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragging'));
  zone.addEventListener('drop', event => {
    event.preventDefault(); zone.classList.remove('dragging');
    selectFiles(event.dataTransfer.files);
  });
}
$('#material-text').addEventListener('input', () => { clearError(); updateMaterialButton(); });

async function useMaterial() {
  if (materialBusy) return;
  const dialog = $('#material-dialog');
  const button = uploadElement('use-material');
  const label = button.textContent;
  materialBusy = true;
  button.textContent = materialMode === 'upload' ? 'Saving Documents…' : 'Saving…';
  dialog.setAttribute('aria-busy', 'true');
  for (const control of dialog.querySelectorAll('button, input, textarea')) control.disabled = true;
  clearError();
  try {
    let sources;
    if (materialMode === 'paste') {
      const text = $('#material-text').value.trim();
      if (!text) return;
      sources = [{ type: 'text', title: titleFrom(text), text }];
    } else {
      if (!selectedFiles.length) return;
      sources = await saveDocuments(selectedFiles);
    }
    dialog.close();
    if (sourceTargetProjectId) { await appendProjectSources(sources); return; }
    const existing = addingToProject && projects.find((project) => project.id === activeProjectId);
    if (existing) {
      existing.sources.push(...sources);
      saveProjects();
      showProject(existing.id);
    } else {
      createProject(sources);
    }
  } catch (error) {
    showError(error.name === 'QuotaExceededError' ? 'There is not enough browser storage for these documents. Try fewer or smaller files.' : 'These documents could not be saved in this browser. Please try again with fewer files.');
  } finally {
    materialBusy = false;
    button.textContent = label;
    dialog.removeAttribute('aria-busy');
    for (const control of dialog.querySelectorAll('button, input, textarea')) control.disabled = false;
    updateMaterialButton();
  }
}
$('#use-material').addEventListener('click', useMaterial);

$('#material-dialog').addEventListener('cancel', event => { if (materialBusy) event.preventDefault(); });

function renderDeferredOutput() {
  if (!deferredOutputProjectId || document.querySelector('dialog[open]') || sourceImport || newProjectUpload.isBusy()) return;
  const projectId = deferredOutputProjectId;
  deferredOutputProjectId = null;
  const project = projects.find(entry => entry.id === projectId && !entry.deletedAt && !entry.archivedAt);
  if (project && activeProjectId === projectId && !$('#composer').hidden) showEditorProject(project);
}
$('#new-project-dialog').addEventListener('close', () => { newProjectUpload.reset(); });
document.addEventListener('close', event => {
  // Dialog close does not bubble; wait until its cleanup and navigation settle.
  if (event.target?.tagName === 'DIALOG') setTimeout(renderDeferredOutput, 0);
}, true);
for (const id of ['material-dialog', 'new-project-dialog']) $(`#${id}`).addEventListener('cancel', event => {
  if (id === 'new-project-dialog' && newProjectUpload.isBusy()) { event.preventDefault(); return; }
  if (sourceTargetProjectId && !materialBusy) { event.preventDefault(); returnFromSourceAddition(); }
});

for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => {
  if (button.dataset.close === 'new-project-dialog' && newProjectUpload.isBusy()) return;
  if (button.dataset.close === 'delete-project-dialog' && $('#delete-project-dialog').getAttribute('aria-busy') === 'true') return;
  if (sourceTargetProjectId && ['new-project-dialog', 'material-dialog'].includes(button.dataset.close)) returnFromSourceAddition();
  else $(`#${button.dataset.close}`).close();
});
for (const dialog of document.querySelectorAll('dialog')) {
  if (dialog.id === 'article-preview-dialog' || dialog.dataset.manualDismiss === 'true') continue;
  dialog.addEventListener('click', (event) => {
    if (dialog.id === 'delete-project-dialog' && dialog.getAttribute('aria-busy') === 'true') return;
    if (dialog.id === 'send-destination-dialog' && dialog.dataset.busy === 'true') return;
    if (dialog.id === 'new-project-dialog' && newProjectUpload.isBusy()) return;
    if (['material-dialog', 'new-project-dialog'].includes(dialog.id) && materialBusy) return;
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) {
      if (sourceTargetProjectId && ['new-project-dialog', 'material-dialog'].includes(dialog.id)) returnFromSourceAddition();
      else dialog.close();
    }
  });
}

const searchExperience = createSearchExperience({
  onOpenSource: (source, trigger) => projectSourcesPanel.openPreview(source, trigger),
  onDuplicateSource(trigger, article) {
    const project = projects.find(entry => entry.id === activeProjectId);
    const source = project?.sources.find(source => source.url === article?.url);
    sourceAlreadyAdded.open({ source, trigger });
  },
  onSearch(query, sourceProjectId, workspaceProjectId) {
    if (workspaceProjectId) {
      const project = projects.find(entry => entry.id === workspaceProjectId && entry.id === activeProjectId && !entry.deletedAt && !entry.archivedAt);
      if (!project || sourceImport || newProjectUpload.isBusy()) return false;
      const parsed = classifyProjectSearchInput(query);
      if (parsed.kind === 'search') {
        setWorkspaceSearchQuery(project, parsed.query);
        project.updatedAt = Date.now();
        saveProjects();
        searchExperience.show(project, { workspace: true });
        updateComposerActions();
        if ($('#show-sources').getAttribute('aria-expanded') === 'true') renderProjectSources(project);
        return true;
      }
      if (parsed.kind !== 'links') return false;
      sourceTargetProjectId = workspaceProjectId;
    } else sourceTargetProjectId = sourceProjectId;
    return submitSource(query);
  },
  onBack(sourceProjectId) {
    if (sourceProjectId) returnFromSourceAddition(sourceProjectId);
    else showHome();
  },
  onDirectionChange(id, direction) {
    const project = projects.find(entry => entry.id === id);
    if (project) {
      if (project.editorialDirection !== direction) delete project.variantPreset;
      project.editorialDirection = direction;
      if (id === activeProjectId && $('#composer').classList.contains('has-search-results')) $('#composer-editorial-direction').value = direction;
      saveProjects();
    }
  },
  onSelectionChange(id, selection, addedArticleIds, context) {
    const project = projects.find((entry) => entry.id === id);
    if (project) {
      if (context?.workspace) {
        if (!applyWorkspaceSearchSelection(project, selection, addedArticleIds, context.query)) return;
        project.updatedAt = Date.now();
        saveProjects();
        updateComposerActions();
        if ($('#show-sources').getAttribute('aria-expanded') === 'true') renderProjectSources(project);
        return;
      }
      project.selectedArticleIds = selection;
      if (Array.isArray(addedArticleIds)) project.addedArticleIds = addedArticleIds;
      if (project.linkCards) {
        project.sources.filter(source => source.type === 'link').forEach((source, index) => {
          const id = `link-${index + 1}`;
          source.selected = selection.includes(id);
          if (Array.isArray(addedArticleIds)) source.addedToCsa = addedArticleIds.includes(id);
        });
        updateComposerActions();
        if ($('#show-sources').getAttribute('aria-expanded') === 'true') renderProjectSources(project);
      }
      saveProjects();
    }
  },
  async onDraft({ query, articles, editorialDirection, sourceProjectId }) {
    const sources = articles.map((article) => article.url
      ? { type: 'link', title: article.title, url: article.url, excerpt: article.excerpt, description: article.description || '', headlineSource: article.headlineSource, metadataStatus: article.metadataStatus }
      : { type: 'text', title: article.title, text: `Fictional sample article · ${article.source} · ${article.date}\n\n${article.paragraphs.join('\n\n')}` });
    if (sourceProjectId) {
      if (projects.some(project => project.id === sourceProjectId && !project.deletedAt && !project.archivedAt)) await appendProjectSources(sources, sourceProjectId);
      return;
    }
    railNavigation.close('sources', false, { animate: false });
    railNavigation.closeDrawer();
    createProject(sources, { title: articles[0]?.url ? articles[0].title : titleFrom(query), kind: 'draft', awaitingOutput: true, linkCards: true, editorialDirection });
  },
});

$('#draft-text').addEventListener('input', () => {
  const project = projects.find((entry) => entry.id === activeProjectId);
  if (project?.kind === 'draft') { project.draftText = $('#draft-text').value; saveProjects(); }
});

function moveProject(id, destination) {
  richEditor.flush();
  const project = projects.find((entry) => entry.id === id);
  if (!project) return;
  const previous = { archivedAt: project.archivedAt, deletedAt: project.deletedAt };
  if (destination === 'archive') project.archivedAt = Date.now();
  else project.deletedAt = Date.now();
  saveProjects();
  if (activeProjectId === id) showHome();
  notify(destination === 'archive' ? 'Project archived' : 'Project moved to Trash', () => {
    Object.assign(project, previous);
    saveProjects();
    notify('Project restored');
  });
}

function openVariantInCms(projectId, outputId) {
  const project = projects.find(entry => entry.id === projectId && !entry.deletedAt && !entry.archivedAt);
  const output = projectOutputs(project).find(entry => entry.id === outputId && outputIsReady(entry));
  if (!project || !output || !Number.isFinite(output.cmsSentAt) || output.cmsSentAt <= 0) return false;
  let record = readCmsPreviewRecord(output.cmsDraftId);
  if (!record || record.projectId !== projectId || record.outputId !== outputId) {
    const destination = sendDestinations.find(entry => entry.id === output.cmsDestinationId);
    record = createCmsPreviewRecord(project, output, destination, { useSentSnapshot: true });
    if (!saveCmsPreviewRecord(record)) { notify('Couldn’t open the CMS preview'); return false; }
    output.cmsDraftId = record.id;
    saveProjects();
  }
  window.open(cmsPreviewUrl(record.id, window.location.href), '_blank', 'noopener,noreferrer');
  return true;
}


function markVariantSentToCms(projectId, outputId, destinationId, exportMetadata) {
  const project = projects.find(entry => entry.id === projectId);
  const variant = projectOutputs(project).find(output => output.id === project?.selectedOutputId && outputIsReady(output));
  if (!project || activeProjectId !== projectId || project.deletedAt || project.archivedAt || project.viewOriginalDraft
    || project.outputProcessing || !variant || variant.id !== outputId || variant.needsRegeneration) return false;
  if (!richEditor.canSend() || !keywordsField.validate(project, variant)) return false;
  const destination = sendDestinations.find(entry => entry.id === destinationId);
  const exportedAt = Date.now();
  const record = createCmsPreviewRecord(project, { ...variant, cmsSentAt: exportedAt,
    cmsExportMetadata: normalizeCmsExportMetadata(exportMetadata ?? variant.cmsExportMetadata ?? project.cmsExportMetadata),
  }, destination);
  const previous = readCmsPreviewRecord(variant.cmsDraftId);
  if (previous?.projectId === projectId && previous.outputId === outputId) record.createdAt = previous.createdAt;
  if (!saveCmsPreviewRecord(record)) { notify('Couldn’t prepare the CMS preview'); return false; }
  variant.cmsDraftId = record.id;
  variant.cmsDestinationId = destination?.id || '';
  variant.cmsExportMetadata = { ...record.exportMetadata };
  variant.cmsSentAt = exportedAt;
  variant.cmsSentContent = richEditor.markSent();
  project.updatedAt = variant.cmsSentAt;
  const saved = saveProjects();
  editorTabs.render(project);
  notify(saved ? 'Draft marked as sent (demo). CMS isn’t connected' : 'Draft marked as sent for this session only (demo). CMS isn’t connected');
  return true;
}




async function deleteProjectPermanently(id) {
  richEditor.flush();
  let removal;
  try {
    removal = removeProjectContent(projects, id, next => localStorage.setItem(storageKey, JSON.stringify(next)));
  } catch { return false; }
  if (!removal) return false;
  projects = removal.projects;
  savedDrafts.render();
  clearTimeout(outputTimers.get(id));
  outputTimers.delete(id);
  dashboard.render(projects);
  if (activeProjectId === id) showHome(false);
  try { await deleteDocuments(removal.attachmentIds); }
  catch {
    notify('Project deleted. Some uploaded files remain in browser storage');
    return true;
  }
  notify('Project permanently deleted');
  return true;
}

dashboard = createDashboard({
  onNew: showProjectStart,
  onOpen: showProject,
  onDelete: deleteProjectPermanently,
});
dashboard.render(projects);
dashboard.reveal();
for (const project of projects) resumeOutputProcessing(project);
try {
  const savedEditor = sessionStorage.getItem('csa.editor.active.v1');
  if (savedEditor && projects.some(project => project.id === savedEditor && !project.deletedAt && !project.archivedAt)) showProject(savedEditor);
} catch { /* Start on the dashboard when session storage is unavailable. */ }
