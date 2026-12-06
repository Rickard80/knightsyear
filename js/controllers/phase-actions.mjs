import { householdFields, isPhaseRollPending, phaseRollResults, rollFields, rollPhase, saveHouseholdFields, saveRollFields, spouseId } from '../domain/phase-rolls.mjs';
import { agingChanges } from '../domain/phase-changes.mjs';
import { householdSkills } from '../domain/household-skills.mjs';
import { setScore, totals } from '../domain/playbook.mjs';
import { agingScoreFields, householdAdvancement, marriageRollLabel, rollOutput, spouseBirthLabel } from '../views/phase-roll-views.mjs';
import { householdSkillEditor } from '../views/household-markup.mjs';
import { updateHouseholdField } from './household-actions.mjs';

export function submitPhaseRoll(recordObj, yearObj, form) {
  const group = form.dataset.roll;
  const controls = [...form.elements].filter((field) => group !== 'household' || !field.name.startsWith(spouseId + ':'));
  const invalid = controls.find((field) => field.willValidate && !field.validity.valid);
  if (invalid) {
    revealInAccordion(invalid, () => invalid.reportValidity());
    return false;
  }
  if (group !== 'aging' && group !== 'affair') {
    const source = group === 'advancement' ? householdFields(recordObj, yearObj) : rollFields(recordObj, yearObj, group);
    const fields = { ...source };
    for (const field of controls) {
      if (field.name && field.willValidate) fields[field.name] = fieldValue(field);
    }
    if (group === 'advancement' || group === 'household') saveHouseholdFields(recordObj, yearObj, fields);
    else saveRollFields(yearObj, group, fields);
  }
  rollPhase(recordObj, yearObj, group);
  if (group === 'advancement') {
    refreshRosterSpouseSkills(recordObj, yearObj, form);
    const section = form.closest('[data-household-advancement]');
    section.innerHTML = householdAdvancement(recordObj, yearObj);
    const output = section.querySelector('[data-roll-output]');
    output.tabIndex = -1;
    output.focus();
    return true;
  }
  updateRollOutput(recordObj, yearObj, form);
  if (group === 'aging' || group === 'marriage' || group === 'household' || group === 'affair') {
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
      section.hidden = section.disabled = section.dataset.marriageFields !== field.value || section.hasAttribute('data-pregnancy-unavailable');
    }
    const notice = form.querySelector('[data-marriage-notice]');
    if (notice) notice.hidden = field.value !== 'Married';
    form.elements.namedItem('roll-marriage').textContent = marriageRollLabel(field.value);
  }
  if (group === 'marriage' && field.name === 'spouseBirth') {
    const label = field.labels[0].querySelector('span');
    const text = spouseBirthLabel(field.value, yearObj.year);
    if (label.textContent !== text) label.textContent = text;
  }
  updateRollOutput(recordObj, yearObj, form);
}

export function saveAgingScores(recordObj, yearObj, valuesObj) {
  const scores = totals(recordObj).abilities;
  const missing = new Set(agingChanges(recordObj, yearObj).map(({ label }) => label)
    .filter((label) => scores[label] === undefined && valuesObj[label]));
  for (const label of missing) setScore(recordObj, label, Number(valuesObj[label]), 'aging:' + yearObj.year + ':');
}

export function updateRollOutput(recordObj, yearObj, form) {
  form.querySelector('[data-form-error]').hidden = true;
  const output = form.querySelector('[data-roll-output]');
  const group = form.dataset.roll;
  const markup = rollOutput(recordObj, yearObj, group);
  if (markup !== output.innerHTML) output.innerHTML = markup;
  if (group === 'household') {
    const isPending = isPhaseRollPending(recordObj, yearObj, group);
    const roll = form.querySelector('[data-household-roll]');
    roll.hidden = roll.disabled = !isPending;
    const advancement = form.closest('.household-workflow').querySelector('[data-household-advancement]');
    const content = householdAdvancement(recordObj, yearObj);
    if (content !== advancement.innerHTML) advancement.innerHTML = content;
  }
  const familyButton = form.elements.namedItem('roll-' + group);
  if (familyButton) {
    const isPending = isPhaseRollPending(recordObj, yearObj, group);
    familyButton.hidden = !isPending;
    familyButton.disabled = !isPending;
    const hasResult = Boolean(markup);
    form.querySelector('.family-marriage-fields').hidden = hasResult;
    form.querySelector('[data-marriage-help]').hidden = hasResult || form.elements.status.value === 'Married';
  }
  if (group === 'aging' || group === 'advancement') {
    const hideButton = !isPhaseRollPending(recordObj, yearObj, group);
    const actions = form.querySelector('[data-roll-actions]');
    actions.hidden = hideButton;
    actions.querySelector('button').disabled = hideButton;
  }
  if (group === 'advancement') refreshRosterSpouseSkills(recordObj, yearObj, form);
  if (group === 'aging') {
    const scores = form.nextElementSibling;
    const scoreMarkup = agingScoreFields(recordObj, yearObj);
    if (scoreMarkup !== scores.innerHTML) scores.innerHTML = scoreMarkup;
  }
}

function refreshRosterSpouseSkills(recordObj, yearObj, form) {
  const editor = form.closest('.household-workflow').querySelector('[data-household-list] [data-person="spouse"] .household-skills');
  if (editor) editor.outerHTML = householdSkillEditor(householdSkills(householdFields(recordObj, yearObj), spouseId));
}

function fieldValue(field) {
  return field.type === 'checkbox' ? (field.checked ? 'on' : '') : field.value;
}
