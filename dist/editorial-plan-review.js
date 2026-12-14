import { createIcon } from './icons.js?v=20261026-drafting-card-size';
import { createDraftingAnimation } from './drafting-animation.js?v=20261214-planning-fields';
import { tokenNumber } from './design-system/runtime.js?v=20261026-drafting-card-size';

const fields = [
  ['angle', 'Editorial Angle'],
  ['focus', 'Content Focus'],
  ['structure', 'Content Structure'],
  ['tone', 'Tone'],
];
const text = value => typeof value === 'string' ? value : '';
const clonePlans = plans => plans.map(plan => ({ ...plan }));

export function createEditorialPlanReview({ host = document.body, id = 'editorial-plan-review-dialog', onConfirm, onCancel = () => {}, closePanels = () => {} } = {}) {
  const doc = host.ownerDocument || document;
  const view = doc.defaultView || globalThis;
  const node = (tag, className = '', content) => {
    const element = doc.createElement(tag);
    element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  };
  const button = (className, content) => {
    const element = node('button', className, content);
    element.type = 'button';
    return element;
  };
  const settingChips = (plan, className, tag = 'div') => {
    const chips = node(tag, className);
    for (const key of ['format', 'audience', 'voice']) {
      if (text(plan[key]).trim() && !/^none selected$/i.test(text(plan[key]).trim())) chips.append(node('span', `output-badge output-badge--${key}`, plan[key]));
    }
    chips.hidden = !chips.children.length;
    return chips;
  };
  const draftTitle = (plan, index) => plan.title || `Draft ${index + 1}`;
  const dialog = node('dialog', 'editorial-plan-review-dialog');
  dialog.id = id;
  dialog.setAttribute('aria-labelledby', `${id}-title`);
  const header = node('div', 'editorial-plan-review-header');
  const heading = node('div', 'editorial-plan-review-heading');
  const title = node('h2', '', 'Review and Edit Plans');
  title.id = `${id}-title`;
  heading.append(title);
  const dismiss = button('icon-button');
  dismiss.setAttribute('aria-label', 'Close editorial plan review');
  dismiss.append(createIcon('close'));
  header.append(heading, dismiss);
  const body = node('div', 'editorial-plan-review-body');
  const strip = node('div', 'editorial-plan-review-card-strip');
  const tabs = node('div', 'editorial-plan-review-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Content to Draft');
  const details = node('section', 'editorial-plan-review-details');
  details.id = `${id}-details`;
  details.setAttribute('role', 'tabpanel');
  strip.append(tabs);
  const planningStatus = node('p', 'visually-hidden');
  planningStatus.setAttribute('role', 'status');
  planningStatus.setAttribute('aria-atomic', 'true');
  body.append(strip, details, planningStatus);
  const error = node('p', 'editorial-plan-review-error');
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const footer = node('div', 'dialog-footer editorial-plan-review-footer');
  const back = button('secondary-button', 'Back');
  const confirm = button('primary-button', 'Draft with These Plans');
  footer.append(back, confirm);
  dialog.append(header, body, error, footer);
  host.append(dialog);

  let target = null;
  let active = 0;
  let opener = null;
  let accepted = false;
  let destroyed = false;
  let submitting = false;
  let tabButtons = [];
  let chipRows = [];
  let revealedFields = 0;
  let fieldViews = [];
  let planningGeneration = 0;
  const planningTimers = new Set();

  function destroyFieldAnimations() {
    for (const field of fieldViews) field.animation?.destroy();
    fieldViews = [];
  }

  function stopPlanning() {
    planningGeneration += 1;
    for (const timer of planningTimers) view.clearTimeout(timer);
    planningTimers.clear();
    destroyFieldAnimations();
    planningStatus.textContent = '';
  }

  function revealFields() {
    for (const field of fieldViews) {
      if (field.index >= revealedFields || !field.input.hidden) continue;
      field.input.value = text(field.plan[field.key]);
      field.input.hidden = false;
      field.input.disabled = false;
      field.element.setAttribute('aria-busy', 'false');
      field.loader.hidden = true;
      field.animation?.destroy();
      field.animation = null;
    }
    details.setAttribute('aria-busy', String(revealedFields < fields.length));
    confirm.disabled = revealedFields < fields.length || !onConfirm || submitting;
  }

  function startPlanning() {
    const generation = planningGeneration;
    const interval = tokenNumber('component.drafting.processing-duration') / fields.length;
    planningStatus.textContent = 'Planning Draft';
    fields.forEach(([, label], index) => {
      const timer = view.setTimeout(() => {
        planningTimers.delete(timer);
        if (destroyed || !target || !dialog.open || generation !== planningGeneration) return;
        revealedFields = index + 1;
        revealFields();
        planningStatus.textContent = revealedFields === fields.length
          ? 'Plans ready to edit' : `${label} ready, ${revealedFields} of ${fields.length} fields`;
      }, interval * (index + 1));
      planningTimers.add(timer);
    });
  }

  const updateChipOverflow = chips => {
    const overflows = chips.scrollWidth > chips.clientWidth + 1;
    chips.setAttribute('data-fade-start', String(overflows && chips.scrollLeft > 1));
    chips.setAttribute('data-fade-end', String(overflows && chips.scrollLeft + chips.clientWidth < chips.scrollWidth - 1));
  };
  let resizeObserver = null;
  let overflowFrame = null;

  function updateOverflow() {
    const maximum = Math.max(0, tabs.scrollWidth - tabs.clientWidth);
    const offset = Math.max(0, Math.min(maximum, tabs.scrollLeft));
    // Ignore subpixel rounding and overscroll at the ends of the card row.
    strip.setAttribute('data-fade-start', String(offset > 1));
    strip.setAttribute('data-fade-end', String(maximum - offset > 1));
    chipRows.forEach(updateChipOverflow);
  }

  function scheduleOverflow() {
    if (!dialog.open || destroyed || overflowFrame !== null) return;
    if (typeof view.requestAnimationFrame !== 'function') {
      updateOverflow();
      return;
    }
    overflowFrame = view.requestAnimationFrame(() => {
      overflowFrame = null;
      if (dialog.open && !destroyed) updateOverflow();
    });
  }

  function stopObservingOverflow() {
    resizeObserver?.disconnect();
    resizeObserver = null;
    tabs.removeEventListener('scroll', scheduleOverflow);
    view.removeEventListener?.('resize', scheduleOverflow);
    if (overflowFrame !== null) view.cancelAnimationFrame?.(overflowFrame);
    overflowFrame = null;
    strip.setAttribute('data-fade-start', 'false');
    strip.setAttribute('data-fade-end', 'false');
  }

  function observeOverflow() {
    if (typeof view.ResizeObserver === 'function') {
      resizeObserver = new view.ResizeObserver(scheduleOverflow);
      resizeObserver.observe(tabs);
      for (const item of tabButtons) resizeObserver.observe(item);
      for (const chips of chipRows) {
        resizeObserver.observe(chips);
        for (const chip of chips.children) resizeObserver.observe(chip);
      }
    }
    tabs.addEventListener('scroll', scheduleOverflow, { passive: true });
    view.addEventListener?.('resize', scheduleOverflow);
    updateOverflow();
    scheduleOverflow();
  }

  function renderDetails() {
    if (!target) return;
    const plan = target.plans[active];
    destroyFieldAnimations();
    details.replaceChildren();
    details.setAttribute('aria-labelledby', `${id}-plan-${active}`);
    const formFields = node('div', 'editorial-plan-review-fields');
    const selectionKeys = ['format', 'audience', 'voice'].filter(key => text(plan[key]).trim() && !/^none selected$/i.test(text(plan[key]).trim()));
    fields.forEach(([key, label], index) => {
      const pending = index >= revealedFields;
      const field = node('div', 'editorial-plan-review-field');
      field.setAttribute('aria-busy', String(pending));
      const fieldLabel = node('label', '', label);
      const input = node('textarea');
      input.id = `${id}-${key}`;
      fieldLabel.htmlFor = input.id;
      input.rows = 3;
      input.name = key;
      input.value = pending ? '' : text(plan[key]);
      input.hidden = pending;
      input.disabled = pending;
      input.setAttribute('aria-label', `${label}, ${draftTitle(plan, active)}`);
      input.addEventListener('input', () => {
        if (input.disabled) return;
        plan[key] = input.value;
        input.removeAttribute('aria-invalid');
        error.hidden = true;
      });
      const loader = node('span', 'editorial-plan-review-field-loading');
      loader.hidden = !pending;
      loader.setAttribute('aria-hidden', 'true');
      const animation = pending ? createDraftingAnimation({ compact: true, label: 'Planning Draft', selectionKeys }) : null;
      if (animation) loader.append(animation.element);
      field.append(fieldLabel, input, loader);
      fieldViews.push({ element: field, input, loader, animation, plan, key, index });
      formFields.append(field);
    });
    details.setAttribute('aria-busy', String(revealedFields < fields.length));
    details.append(formFields);
    tabButtons.forEach((item, index) => {
      item.setAttribute('aria-selected', String(index === active));
      item.tabIndex = index === active ? 0 : -1;
    });
  }

  function select(index, focus = false) {
    if (!target || index < 0 || index >= target.plans.length) return;
    active = index;
    renderDetails();
    if (focus) tabButtons[index].focus({ preventScroll: true });
    tabButtons[index].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    scheduleOverflow();
  }

  function render() {
    stopObservingOverflow();
    chipRows = [];
    tabs.replaceChildren();
    tabButtons = target.plans.map((plan, index) => {
      const item = button('editorial-plan-review-tab');
      item.id = `${id}-plan-${index}`;
      item.setAttribute('role', 'tab');
      item.setAttribute('aria-controls', details.id);
      const cardChips = settingChips(plan, 'editorial-plan-review-card-chips', 'span');
      cardChips.id = `${item.id}-settings`;
      cardChips.addEventListener('scroll', () => updateChipOverflow(cardChips), { passive: true });
      chipRows.push(cardChips);
      if (cardChips.hidden) {
        cardChips.hidden = false;
        cardChips.append(node('span', 'editorial-plan-review-empty', 'None Selected'));
      }
      const cardTitle = node('strong', 'output-card-title editorial-plan-review-tab-title', draftTitle(plan, index));
      cardTitle.title = draftTitle(plan, index);
      item.append(cardChips, cardTitle);
      item.setAttribute('aria-label', draftTitle(plan, index));
      item.setAttribute('aria-describedby', cardChips.id);
      item.addEventListener('click', () => select(index));
      item.addEventListener('keydown', event => {
        const last = target.plans.length - 1;
        const next = event.key === 'ArrowRight' ? (index + 1) % (last + 1)
          : event.key === 'ArrowLeft' ? (index + last) % (last + 1)
            : event.key === 'Home' ? 0 : event.key === 'End' ? last : null;
        if (next === null) return;
        event.preventDefault();
        select(next, true);
      });
      tabs.append(item);
      return item;
    });
    confirm.textContent = 'Draft with These Plans';
    confirm.disabled = revealedFields < fields.length || !onConfirm;
    renderDetails();
  }

  function close() {
    stopPlanning();
    if (dialog.open) dialog.close();
  }
  dialog.addEventListener('cancel', stopPlanning);
  view.addEventListener?.('pagehide', close);
  dismiss.addEventListener('click', close);
  back.addEventListener('click', close);
  confirm.addEventListener('click', () => {
    if (!target || submitting || revealedFields < fields.length || !onConfirm) return;
    for (let index = 0; index < target.plans.length; index++) {
      const missing = fields.find(([key]) => !text(target.plans[index][key]).trim());
      if (!missing) continue;
      select(index);
      const input = details.querySelector(`textarea[name="${missing[0]}"]`);
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      const label = missing[1].toLowerCase();
      error.textContent = `Add ${/^[aeiou]/i.test(label) ? 'an' : 'a'} ${label} for “${draftTitle(target.plans[index], index)}”.`;
      error.hidden = false;
      return;
    }
    submitting = true;
    confirm.disabled = true;
    let saved = false;
    try { saved = onConfirm({ projectId: target.projectId, plans: clonePlans(target.plans) }) === true; }
    catch { /* Keep the editable review open if saving fails. */ }
    submitting = false;
    if (saved) {
      accepted = true;
      close();
    } else {
      confirm.disabled = false;
      error.textContent = 'Could not start drafting. Please try again.';
      error.hidden = false;
    }
  });
  dialog.addEventListener('close', () => {
    stopPlanning();
    const cancelled = target && !accepted ? { projectId: target.projectId, plans: clonePlans(target.plans) } : null;
    const trigger = opener;
    target = null;
    opener = null;
    accepted = false;
    submitting = false;
    tabs.replaceChildren();
    details.replaceChildren();
    tabButtons = [];
    stopObservingOverflow();
    chipRows = [];
    error.hidden = true;
    if (cancelled) onCancel(cancelled);
    if (trigger?.isConnected && !trigger.disabled && !trigger.closest('[hidden], [inert]')) trigger.focus({ preventScroll: true });
  });

  return {
    element: dialog,
    get isOpen() { return Boolean(dialog.open); },
    open({ projectId, plans, opener: trigger = doc.activeElement } = {}) {
      if (destroyed || dialog.open || !projectId || !Array.isArray(plans) || !plans.length) return false;
      if (plans.some(plan => !plan || typeof plan.outputId !== 'string' || !plan.outputId)) return false;
      if (new Set(plans.map(plan => plan.outputId)).size !== plans.length) return false;
      closePanels();
      target = { projectId, plans: clonePlans(plans) };
      opener = trigger;
      accepted = false;
      revealedFields = 0;
      active = 0;
      error.hidden = true;
      render();
      dialog.showModal();
      startPlanning();
      tabs.scrollLeft = 0;
      body.scrollTop = 0;
      observeOverflow();
      tabButtons[0].focus({ preventScroll: true });
      return true;
    },
    close,
    destroy() {
      if (destroyed) return;
      close();
      destroyed = true;
      view.removeEventListener?.('pagehide', close);
      stopObservingOverflow();
      dialog.remove();
    },
  };
}
