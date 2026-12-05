import { householdFields, isPhaseRollPending, phaseRollResults, rollFields, rollPhase, saveHouseholdFields, saveRollFields } from '../domain/phase-rolls.mjs';
import { agingChanges } from '../domain/phase-changes.mjs';
import { setScore, totals } from '../domain/playbook.mjs';
import { agingScoreForm, isHouseholdEditing, marriageRollLabel, phaseActivity, rollOutput, spouseBirthLabel } from '../views/phase-roll-views.mjs';
import { updateHouseholdField } from './household-actions.mjs';

export function submitPhaseRoll(recordObj, yearObj, form) {
  const invalid = [...form.elements].find((field) => field.willValidate && !field.validity.valid);
  if (invalid) {
    revealInAccordion(invalid, () => invalid.reportValidity());
    return false;
  }
  const group = form.dataset.roll;
  if (group !== 'aging' && group !== 'affair') {
    const source = group === 'advancement' ? householdFields(recordObj, yearObj) : rollFields(recordObj, yearObj, group);
    const fields = { ...source };
    for (const field of form.elements) {
      if (field.name && field.willValidate) fields[field.name] = fieldValue(field);
    }
    if (group === 'advancement') saveHouseholdFields(recordObj, yearObj, fields);
    else saveRollFields(yearObj, group, fields);
  }
  rollPhase(recordObj, yearObj, group);
  if (group === 'advancement') {
    const fields = householdFields(recordObj, yearObj);
    for (const field of form.querySelectorAll('[data-household-skill] input[type="number"]')) {
      field.value = fields[field.name];
    }
  }
  if (group === 'household') {
    form.insertAdjacentHTML('afterend', phaseActivity(recordObj, yearObj, group));
    const results = form.nextElementSibling;
    form.remove();
    results.focus();
    return true;
  }
  updateRollOutput(recordObj, yearObj, form);
  if (group === 'aging' || group === 'marriage' || group === 'advancement' || group === 'affair') {
    const output = form.querySelector('[data-roll-output]');
    if (group === 'affair') {
      const [result] = phaseRollResults(recordObj, yearObj, group);
      if (result.ended) form.closest('li').replaceChildren(output);
      else form.querySelector('[data-roll-actions] button').disabled = true;
    }
    output.tabIndex = -1;
    revealInAccordion(output, () => output.focus());
  }
  const openInputs = form.querySelector('details[open]');
  if (openInputs) openInputs.open = false;
  return true;
}

function revealInAccordion(element, onReveal) {
  const transitions = [];
  for (let section = element.closest('details'); section; section = section.parentElement.closest('details')) {
    if (!section.open) {
      section.open = true;
      transitions.push(...section.getAnimations({ subtree:true }));
    }
  }
  if (!transitions.length) {
    onReveal();
    return;
  }
  Promise.allSettled(transitions.map((animation) => animation.finished)).then(() => {
    if (element.isConnected) onReveal();
  });
}

export function updatePhaseRollField(recordObj, yearObj, field) {
  const form = field.form;
  const group = form.dataset.roll;
  if (group === 'household' || group === 'advancement') {
    updateHouseholdField(recordObj, yearObj, field);
    updateRollOutput(recordObj, yearObj, form);
    return;
  }
  const fields = { ...rollFields(recordObj, yearObj, group), [field.name]:fieldValue(field) };
  saveRollFields(yearObj, group, fields);
  if (group === 'marriage' && field.name === 'status') {
    for (const section of form.querySelectorAll('[data-marriage-fields]')) {
      section.hidden = section.disabled = section.dataset.marriageFields !== field.value;
    }
    form.elements.namedItem('roll-marriage').textContent = marriageRollLabel(field.value);
  }
  if (group === 'marriage' && field.name === 'spouseBirth') {
    const label = field.labels[0].querySelector('span');
    const text = spouseBirthLabel(field.value, yearObj.year);
    if (label.textContent !== text) label.textContent = text;
  }
  updateRollOutput(recordObj, yearObj, form);
}

export function saveAgingScores(recordObj, yearObj, form, valuesObj) {
  const scores = totals(recordObj).abilities;
  const missing = new Set(agingChanges(recordObj, yearObj).map(({ label }) => label)
    .filter((label) => scores[label] === undefined && valuesObj[label]));
  if (!missing.size) throw new Error('Enter at least one attribute score.');
  for (const label of missing) setScore(recordObj, label, Number(valuesObj[label]), 'aging:' + yearObj.year + ':');
  const target = form.closest('[data-aging-scores]');
  updateRollOutput(recordObj, yearObj, target.previousElementSibling);
  target.querySelector('input')?.focus();
  if (!target.innerHTML) {
    target.innerHTML = '<p class="status" role="status">Attribute scores saved.</p>';
    target.firstChild.tabIndex = -1;
    target.firstChild.focus();
  }
}

export function updateRollOutput(recordObj, yearObj, form) {
  form.querySelector('[data-form-error]').hidden = true;
  const output = form.querySelector('[data-roll-output]');
  const group = form.dataset.roll;
  const markup = rollOutput(recordObj, yearObj, group);
  if (markup !== output.innerHTML) output.innerHTML = markup;
  if (group === 'household') {
    const isEditing = isHouseholdEditing(recordObj, yearObj);
    const isPending = isPhaseRollPending(recordObj, yearObj, group);
    const actions = form.querySelector('[data-roll-actions]');
    const roll = actions.querySelector('[data-household-roll]');
    const moveFocus = !isEditing && form.contains(form.ownerDocument.activeElement);
    actions.hidden = !isEditing;
    form.querySelector('[data-household-fields]').hidden = !isEditing;
    roll.hidden = roll.disabled = !isPending;
    actions.querySelector('[data-household-continue]').hidden = isPending;
    if (moveFocus) {
      output.tabIndex = -1;
      output.focus();
    }
  }
  const familyButton = form.elements.namedItem('roll-' + group);
  if (familyButton) {
    const isPending = isPhaseRollPending(recordObj, yearObj, group);
    familyButton.hidden = !isPending;
    familyButton.disabled = !isPending;
    if (group === 'advancement') {
      form.querySelector('.phase-person-list').hidden = !isPending && Boolean(markup);
    } else if (group === 'marriage') {
      const hasResult = Boolean(markup);
      form.querySelector('.family-marriage-fields').hidden = hasResult;
      form.querySelector('[data-marriage-help]').hidden = hasResult || form.elements.status.value === 'Married';
    }
  }
  if (group === 'aging') {
    const hideButton = !isPhaseRollPending(recordObj, yearObj, group);
    const actions = form.querySelector('[data-roll-actions]');
    actions.hidden = hideButton;
    actions.querySelector('button').disabled = hideButton;
    const scores = form.nextElementSibling;
    const scoreMarkup = agingScoreForm(recordObj, yearObj);
    if (scoreMarkup !== scores.innerHTML) scores.innerHTML = scoreMarkup;
  }
}

function fieldValue(field) {
  return field.type === 'checkbox' ? (field.checked ? 'on' : '') : field.value;
}
