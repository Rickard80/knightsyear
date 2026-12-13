import { savedRollFieldValue } from '../platform/form-controls.mjs';
import { PHASE_ROLL } from '../domain/campaign-options.mjs';
import { canRollExperience, householdFields, isPhaseRollPending, phaseRollResults, rollFields, rollPhase, saveHouseholdFields, saveRollFields, spouseId } from '../domain/phase-rolls.mjs';
import { agingChanges } from '../domain/phase-changes.mjs';
import { householdSkills } from '../domain/household-skills.mjs';
import { setScore, totals } from '../domain/playbook.mjs';
import { agingScoreFields, householdAdvancement, marriageFieldsetDisabled, marriageRollLabel, marriageVisibility,
  rollOutput, spouseBirthLabel } from '../components/play/phase-roll-views.mjs';
import { householdSkillEditor } from '../components/common/household-markup.mjs';
import { updateHouseholdField } from './household-actions.mjs';

export function submitPhaseRoll(recordObj, yearObj, form) {
  const group = form.dataset.roll;
  const controls = [...form.elements].filter((field) => group !== PHASE_ROLL.Household || !field.name.startsWith(spouseId + ':'));
  const invalid = controls.find((field) => field.willValidate && !field.validity.valid);
  if (invalid) {
    revealInAccordion(invalid, () => invalid.reportValidity());
    return false;
  }
  if (group !== PHASE_ROLL.Aging && group !== PHASE_ROLL.Affair) {
    const source = group === PHASE_ROLL.Advancement ? householdFields(recordObj, yearObj) : rollFields(recordObj, yearObj, group);
    const fields = { ...source };
    for (const field of controls) {
      if (field.name && field.willValidate) fields[field.name] = savedRollFieldValue(field);
    }
    if (group === PHASE_ROLL.Advancement || group === PHASE_ROLL.Household) saveHouseholdFields(recordObj, yearObj, fields);
    else saveRollFields(yearObj, group, fields);
  }
  rollPhase(recordObj, yearObj, group);
  if (group === PHASE_ROLL.Advancement) {
    refreshRosterSpouseSkills(recordObj, yearObj, form);
    const section = form.closest('[data-household-advancement]');
    section.innerHTML = householdAdvancement(recordObj, yearObj);
    const output = section.querySelector('[data-roll-output]');
    output.tabIndex = -1;
    output.focus();
    return true;
  }
  updateRollOutput(recordObj, yearObj, form);
  if (group === PHASE_ROLL.Experience || group === PHASE_ROLL.Aging || group === PHASE_ROLL.Marriage ||
      group === PHASE_ROLL.Household || group === PHASE_ROLL.Affair) {
    const output = form.querySelector('[data-roll-output]');
    if (group === PHASE_ROLL.Affair) {
      const [result] = phaseRollResults(recordObj, yearObj, group);
      if (result.ended) form.closest('li').replaceChildren(output);
      else form.querySelector('[data-roll-actions] button').disabled = true;
    }
    output.tabIndex = -1;
    revealInAccordion(output, () => output.focus());
  }
  const openInputs = form.querySelector('details[open]');
  const hasUnrolledExperience = group === PHASE_ROLL.Experience && form.querySelector('[data-experience-score]:enabled');
  if (openInputs && !hasUnrolledExperience) openInputs.open = false;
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
  if (field.disabled) return;
  const form = field.form;
  const group = form.dataset.roll;
  if (group === PHASE_ROLL.Household || group === PHASE_ROLL.Advancement) {
    updateHouseholdField(recordObj, yearObj, field);
    updateRollOutput(recordObj, yearObj, form);
    return;
  }
  const fields = { ...rollFields(recordObj, yearObj, group), [field.name]:savedRollFieldValue(field) };
  saveRollFields(yearObj, group, fields);
  if (group === PHASE_ROLL.Marriage && field.name === 'status') {
    for (const section of form.querySelectorAll('[data-marriage-fields]')) {
      const isAvailable = !section.hasAttribute('data-pregnancy-unavailable');
      section.disabled = marriageFieldsetDisabled({ status:field.value, forStatus:section.dataset.marriageFields, isAvailable });
    }
    form.elements.namedItem('roll-marriage').textContent = marriageRollLabel(field.value);
  }
  if (group === PHASE_ROLL.Marriage && field.name === 'spouseBirth') {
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
  if (group === PHASE_ROLL.Household) {
    const isPending = isPhaseRollPending(recordObj, yearObj, group);
    const roll = form.querySelector('[data-household-roll]');
    roll.disabled = !isPending;
    const advancement = form.closest('.household-workflow').querySelector('[data-household-advancement]');
    const content = householdAdvancement(recordObj, yearObj);
    if (content !== advancement.innerHTML) advancement.innerHTML = content;
  }
  const familyButton = form.elements.namedItem('roll-' + group);
  if (familyButton) {
    const isPending = isPhaseRollPending(recordObj, yearObj, group);
    familyButton.disabled = !isPending;
    const { hideControls, hideHelp, hideNotice } = marriageVisibility(form.elements.status.value, Boolean(markup));
    form.querySelector('[data-marriage-controls]').hidden = hideControls;
    form.querySelector('[data-marriage-help]').hidden = hideHelp;
    const notice = form.querySelector('[data-marriage-notice]');
    if (notice) notice.hidden = hideNotice;
  }
  if (group === PHASE_ROLL.Experience || group === PHASE_ROLL.Aging || group === PHASE_ROLL.Advancement) {
    const rollButton = form.querySelector('[data-roll-actions] button');
    const canRoll = group === PHASE_ROLL.Experience ? canRollExperience(recordObj, yearObj) : isPhaseRollPending(recordObj, yearObj, group);
    rollButton.disabled = !canRoll;
  }
  if (group === PHASE_ROLL.Experience) {
    const rolledIds = new Set(phaseRollResults(recordObj, yearObj, group).map(({ id }) => id));
    for (const field of form.querySelectorAll('[data-experience-score]')) field.disabled = rolledIds.has(field.name);
  }
  if (group === PHASE_ROLL.Advancement) refreshRosterSpouseSkills(recordObj, yearObj, form);
  if (group === PHASE_ROLL.Aging) {
    const scores = form.nextElementSibling;
    const scoreMarkup = agingScoreFields(recordObj, yearObj);
    if (scoreMarkup !== scores.innerHTML) scores.innerHTML = scoreMarkup;
  }
}

function refreshRosterSpouseSkills(recordObj, yearObj, form) {
  const editor = form.closest('.household-workflow').querySelector('[data-household-list] [data-person="spouse"] .household-skills');
  if (editor) editor.outerHTML = householdSkillEditor(householdSkills(householdFields(recordObj, yearObj), spouseId));
}
