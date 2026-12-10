import { normalizeCmsExportMetadata } from './cms-export-metadata.js?v=20261210-export-options';
import { requiresProjectKeywords, projectKeywords, hasRequiredKeywords } from './project-keywords.js?v=20261210-project-keywords';

// Keywords belong to the project; the rail edits them and the dialog gates
// the first action that needs them. Neither surface owns a draft snapshot.
export function createKeywordsField({ getProject, getRole = () => '', onSave, onSaveDistributionRole = () => false,
  refreshDropdowns = () => {}, closeDropdowns = () => {}, onReveal = () => {}, onHidden = () => {} }) {
  const button = document.querySelector('#show-keywords');
  const panelInput = document.querySelector('#project-keywords-input');
  const panelError = document.querySelector('#project-keywords-error');
  const panelSave = document.querySelector('#project-keywords-save');
  const keywordForm = document.querySelector('#project-keywords-form');
  const distributionForm = document.querySelector('#project-distribution-form');
  const distributionRole = document.querySelector('#project-distribution-role');
  const distributionError = document.querySelector('#project-distribution-error');
  const distributionSave = document.querySelector('#project-distribution-save');
  const dialog = document.querySelector('#project-keywords-dialog');
  const dialogInput = document.querySelector('#project-keywords-dialog-input');
  const dialogError = document.querySelector('#project-keywords-dialog-error');
  const dialogSave = document.querySelector('#project-keywords-dialog-save');
  let projectId = null;
  let panelDirty = false;
  let panelEditing = false;
  let distributionDirty = false;
  let request = null;
  let saving = false;
  const availableProject = project => Boolean(project && !project.deletedAt && !project.archivedAt);
  const eligible = project => availableProject(project) && requiresProjectKeywords(project, getRole());
  const savedDistributionRole = project => normalizeCmsExportMetadata(project?.cmsExportMetadata).distributionRole;
  const errorText = 'Enter at least one keyword to continue.';

  function setError(input, error, message = '') {
    error.hidden = !message;
    error.textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function close() {
    request = null;
    if (dialog.open) dialog.close();
    setError(dialogInput, dialogError);
  }

  function currentRequest(pending) {
    const project = getProject();
    return pending && project?.id === pending.projectId && eligible(project)
      && !project.outputProcessing && project.selectedOutputId === pending.selectedOutputId;
  }

  function updatePanelMode(project) {
    const saved = eligible(project) && hasRequiredKeywords(project, getRole());
    const readOnly = saved && !panelEditing;
    panelInput.readOnly = readOnly;
    panelSave.type = readOnly ? 'button' : 'submit';
    panelSave.textContent = readOnly ? 'Edit Keywords' : 'Save Keywords';
    panelSave.classList.toggle('secondary-button', readOnly);
    panelSave.classList.toggle('primary-button', !readOnly);
  }

  function render(project = getProject()) {
    const available = availableProject(project);
    const keywordsAvailable = eligible(project);
    const changed = projectId !== project?.id;
    if (changed || !keywordsAvailable || (request && !currentRequest(request))) close();
    if (changed) {
      projectId = project?.id;
      panelDirty = false;
      panelEditing = false;
      distributionDirty = false;
      setError(panelInput, panelError);
      setError(distributionRole, distributionError);
    }
    button.hidden = !available;
    button.disabled = !available;
    const disabled = !available || Boolean(project?.outputProcessing) || saving;
    panelInput.disabled = disabled || !keywordsAvailable;
    panelSave.disabled = disabled || !keywordsAvailable;
    keywordForm.hidden = !keywordsAvailable;
    distributionForm.hidden = !available;
    if (!distributionDirty) distributionRole.value = savedDistributionRole(project);
    distributionRole.disabled = disabled;
    distributionSave.disabled = disabled || distributionRole.value === savedDistributionRole(project);
    refreshDropdowns();
    updatePanelMode(project);
    dialogInput.disabled = disabled || !keywordsAvailable;
    dialogSave.disabled = disabled || !keywordsAvailable;
    if (!panelDirty && panelInput.value !== projectKeywords(project)) panelInput.value = projectKeywords(project);
    if (!available) onHidden();
  }

  function openPanel() {
    const project = getProject();
    if (!availableProject(project)) return false;
    close();
    closeDropdowns();
    panelDirty = false;
    panelEditing = false;
    distributionDirty = false;
    setError(panelInput, panelError);
    setError(distributionRole, distributionError);
    render(project);
    return true;
  }

  function closePanel() {
    closeDropdowns();
    distributionDirty = false;
    distributionRole.value = savedDistributionRole(getProject());
    setError(distributionRole, distributionError);
    panelDirty = false;
    panelEditing = false;
    updatePanelMode(getProject());
    panelInput.value = projectKeywords(getProject());
    setError(panelInput, panelError);
    distributionSave.disabled = true;
    refreshDropdowns();
  }

  function validate(project = getProject(), output = null, resume = null) {
    if (!eligible(project) || hasRequiredKeywords(project, getRole())) return true;
    if (project?.id !== getProject()?.id || project.outputProcessing) return false;
    if (dialog.open && currentRequest(request)) {
      dialogInput.focus();
      return false;
    }
    onReveal();
    render(project);
    request = { projectId: project.id, selectedOutputId: project.selectedOutputId, outputId: output?.id, resume };
    dialogInput.value = projectKeywords(project);
    setError(dialogInput, dialogError);
    dialog.showModal();
    dialogInput.focus();
    return false;
  }

  function save(fromDialog) {
    const project = getProject();
    const pending = request;
    const input = fromDialog ? dialogInput : panelInput;
    const error = fromDialog ? dialogError : panelError;
    if (saving || !eligible(project) || project.outputProcessing || (!fromDialog && panelInput.readOnly)
      || (fromDialog && (!dialog.open || !currentRequest(pending)))) return;
    if (!hasRequiredKeywords({ ...project, keywords: input.value }, getRole())) {
      setError(input, error, errorText);
      input.focus();
      return;
    }
    saving = true;
    render(project);
    let saved = false;
    try { saved = onSave(input.value, project) === true; }
    catch { saved = false; }
    finally { saving = false; }
    if (!saved) {
      render();
      if (project.id === getProject()?.id && eligible(project)) {
        setError(input, error, 'Couldn’t save keywords. Please try again.');
        input.focus();
      }
      return;
    }
    panelDirty = false;
    panelEditing = false;
    setError(panelInput, panelError);
    const resume = fromDialog && request === pending && currentRequest(pending) ? pending.resume : null;
    if (fromDialog) close();
    render();
    if (typeof resume === 'function') resume();
  }

  distributionRole.addEventListener('change', () => {
    if (distributionRole.disabled) return;
    distributionDirty = true;
    setError(distributionRole, distributionError);
    render();
  });
  distributionForm.addEventListener('submit', event => {
    event.preventDefault();
    const project = getProject();
    if (saving || !availableProject(project) || project.outputProcessing || distributionSave.disabled) return;
    const value = normalizeCmsExportMetadata({ distributionRole: distributionRole.value }).distributionRole;
    saving = true;
    closeDropdowns();
    render(project);
    let saved = false;
    try { saved = onSaveDistributionRole(value, project) === true; }
    catch { saved = false; }
    finally { saving = false; }
    if (saved) distributionDirty = false;
    render();
    if (!saved && project.id === getProject()?.id && availableProject(project)) {
      setError(distributionRole, distributionError, 'Couldn’t save the distribution role. Please try again.');
      document.querySelector('#project-distribution-role-trigger')?.focus();
    }
  });

  for (const [input, error] of [[panelInput, panelError], [dialogInput, dialogError]]) {
    input.addEventListener('input', () => {
      if (input.disabled || (input === panelInput && input.readOnly)) return;
      if (input === panelInput) panelDirty = true;
      if (hasRequiredKeywords({ ...getProject(), keywords: input.value }, getRole())) setError(input, error);
    });
  }
  panelSave.addEventListener('click', event => {
    if (panelSave.disabled || !panelInput.readOnly) return;
    // Changing the button to submit must not save on the same activation.
    event.preventDefault();
    panelEditing = true;
    setError(panelInput, panelError);
    render();
    panelInput.focus();
  });
  keywordForm.addEventListener('submit', event => { event.preventDefault(); save(false); });
  document.querySelector('#project-keywords-dialog-form').addEventListener('submit', event => { event.preventDefault(); save(true); });
  for (const dismiss of dialog.querySelectorAll('[data-keywords-dismiss]')) dismiss.addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open) request = null; });
  return { render, validate, close, openPanel, closePanel };
}
