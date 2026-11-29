import { rollFields, rollPhase, saveRollFields } from '../domain/phase-rolls.mjs';
import { ageInYear, agingChanges } from '../domain/phase-changes.mjs';
import { setScore, totals } from '../domain/playbook.mjs';
import { agingScoreForm, knightAgeText, phaseActivity, rollOutput } from '../views/phase-roll-views.mjs';
import { updateHouseholdField } from './household-actions.mjs';

export function submitPhaseRoll(recordObj, yearObj, form) {
  const invalid = [...form.elements].find((field) => field.willValidate && !field.validity.valid);
  if (invalid) {
    for (let section = invalid.closest('details'); section; section = section.parentElement.closest('details')) section.open = true;
    invalid.reportValidity();
    return false;
  }
  const group = form.dataset.roll;
  if (group === 'aging') recordObj.knight.birthYear = form.elements.birth.valueAsNumber;
  else {
    const fields = { ...rollFields(recordObj, yearObj, group) };
    for (const field of form.elements) {
      if (field.name && field.willValidate) fields[field.name] = fieldValue(field);
    }
    saveRollFields(yearObj, group, fields);
  }
  rollPhase(recordObj, yearObj, group);
  if (group === 'household') {
    form.insertAdjacentHTML('afterend', phaseActivity(recordObj, yearObj, group));
    const results = form.nextElementSibling;
    form.remove();
    results.focus();
    return true;
  }
  updateRollOutput(recordObj, yearObj, form);
  if (group === 'aging') {
    const output = form.querySelector('[data-roll-output]');
    output.tabIndex = -1;
    output.focus();
  }
  const openInputs = form.querySelector('details[open]');
  if (openInputs) openInputs.open = false;
  return true;
}

export function updatePhaseRollField(recordObj, yearObj, field) {
  const form = field.form;
  const group = form.dataset.roll;
  if (group === 'aging') {
    const age = field.validity.valid ? ageInYear(field.valueAsNumber, yearObj.year) : undefined;
    if (age !== undefined) recordObj.knight.birthYear = field.valueAsNumber;
    else if (!field.value && !field.validity.badInput) delete recordObj.knight.birthYear;
    form.querySelector('[data-knight-age]').textContent = knightAgeText(age);
    updateRollOutput(recordObj, yearObj, form);
    return;
  }
  if (group === 'household') {
    updateHouseholdField(recordObj, yearObj, field);
    updateRollOutput(recordObj, yearObj, form);
    return;
  }
  const fields = { ...rollFields(recordObj, yearObj, group), [field.name]:fieldValue(field) };
  saveRollFields(yearObj, group, fields);
  if (field.name === 'status') {
    for (const section of form.querySelectorAll('[data-marriage-fields]')) {
      section.hidden = section.disabled = section.dataset.marriageFields !== field.value;
    }
    form.querySelector('[data-roll-actions] button').textContent = field.value === 'Married' ? 'Roll pregnancy' : 'Roll Courtesy';
  }
  updateRollOutput(recordObj, yearObj, form);
}

export function saveAgingScores(recordObj, yearObj, form, valuesObj) {
  const scores = totals(recordObj).abilities;
  const changes = agingChanges(recordObj, yearObj).filter(({ label }) => scores[label] === undefined && valuesObj[label]);
  if (!changes.length) throw new Error('Enter at least one attribute score.');
  for (const { id, label } of changes) setScore(recordObj, label, Number(valuesObj[label]), id);
  const target = form.closest('[data-aging-scores]');
  target.innerHTML = agingScoreForm(recordObj, yearObj);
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
  const isAging = form.dataset.roll === 'aging';
  const canShow = !isAging || form.elements.birth.validity.valid;
  const markup = canShow ? rollOutput(recordObj, yearObj, form.dataset.roll) : '';
  if (markup !== output.innerHTML) output.innerHTML = markup;
  if (isAging) {
    const age = ageInYear(form.elements.birth.valueAsNumber, yearObj.year);
    const hideButton = !canShow || age < 35 || Boolean(markup);
    const actions = form.querySelector('[data-roll-actions]');
    actions.hidden = hideButton;
    actions.querySelector('button').disabled = hideButton;
    const scores = form.nextElementSibling;
    const scoreMarkup = canShow ? agingScoreForm(recordObj, yearObj) : '';
    if (scoreMarkup !== scores.innerHTML) scores.innerHTML = scoreMarkup;
  }
}

function fieldValue(field) {
  return field.type === 'checkbox' ? (field.checked ? 'on' : '') : field.value;
}
