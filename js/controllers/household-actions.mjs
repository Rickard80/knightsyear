import { savedRollFieldValue } from '../platform/form-controls.mjs';
import { PHASE_ROLL } from '../domain/campaign-options.mjs';
import { addHouseholdSkill, removeHouseholdSkill } from '../domain/household-skills.mjs';
import { householdFields, rollFields, saveHouseholdFields, saveRollFields, spouseId } from '../domain/phase-rolls.mjs';
import { emptyHousehold, householdSkillMarkup, personMarkup, personSummary } from '../components/common/household-markup.mjs';

export function editHousehold(recordObj, yearObj, button) {
  const form = button.form;
  const list = form.querySelector('[data-household-list]');
  const fields = { ...householdFields(recordObj, yearObj) };
  const id = button.dataset.householdRemove;
  if (id) {
    for (const key of Object.keys(fields)) if (key.startsWith(id + ':')) delete fields[key];
    button.closest('[data-person]').remove();
    if (!list.children.length) list.innerHTML = emptyHousehold;
    form.querySelector('[data-household-add]').focus();
  } else {
    const newId = crypto.randomUUID();
    const gender = 'Male';
    fields[newId + ':name'] = '';
    fields[newId + ':gender'] = gender;
    const openPerson = list.querySelector('details[open]');
    if (openPerson) openPerson.open = false;
    list.querySelector('[data-household-empty]')?.remove();
    list.insertAdjacentHTML('beforeend', personMarkup({
      person:{ id:newId, gender }, year:yearObj?.year, isOpen:true, isSheet:form.dataset.form === 'edit-household'
    }));
    list.lastElementChild.querySelector('input').focus();
  }
  saveHouseholdFields(recordObj, yearObj, fields);
}

export function updateHouseholdField(recordObj, yearObj, field) {
  const person = field.closest('[data-person]');
  const id = person.dataset.person;
  const isSkill = Boolean(field.closest('[data-household-skill]'));
  if ((isSkill || id === spouseId) && !field.validity.valid && !field.validity.valueMissing) return false;
  const value = savedRollFieldValue(field);
  const fields = { ...householdFields(recordObj, yearObj), [field.name]:value };
  saveHouseholdFields(recordObj, yearObj, fields);
  if (field.name === 'spouse:gender') recordObj.knight.spouseGender = value;
  if (field.name === 'spouse:birth') {
    if (yearObj) saveRollFields(yearObj, PHASE_ROLL.Marriage, { ...rollFields(recordObj, yearObj, PHASE_ROLL.Marriage), spouseBirth:value });
    else recordObj.knight.spouseBirth = value;
  }
  if (isSkill) return true;
  const summary = personSummary({
    id, name:fields[id + ':name'].trim(), birth:fields[id + ':birth'], gender:fields[id + ':gender']
  }, yearObj?.year);
  const heading = person.querySelector('summary');
  if (heading.textContent !== summary) heading.textContent = summary;
  return true;
}

export function editHouseholdSkills(recordObj, yearObj, button) {
  const editor = button.closest('fieldset');
  const personId = editor.closest('[data-person]').dataset.person;
  const fields = { ...householdFields(recordObj, yearObj) };
  const row = button.closest('[data-household-skill]');
  if (row) {
    removeHouseholdSkill(fields, row.dataset.householdSkill);
    row.remove();
    editor.querySelector('[data-household-skill-add]').focus();
  } else {
    const skill = addHouseholdSkill(fields, personId, { id:crypto.randomUUID() });
    const list = editor.querySelector('[data-household-skill-list]');
    list.insertAdjacentHTML('beforeend', householdSkillMarkup(skill, button.form.dataset.roll === PHASE_ROLL.Advancement));
    list.lastElementChild.querySelector('input').focus();
  }
  saveHouseholdFields(recordObj, yearObj, fields);
}
