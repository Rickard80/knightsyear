import { householdSkills } from '../domain/household-skills.mjs';
import { ageInYear, visibleAge } from '../domain/phase-changes.mjs';
import { householdFields, householdGenders, householdPeople, spouseId } from '../domain/phase-rolls.mjs';
import { checkbox, escape as h, numberField, option } from './markup.mjs';

export const addHouseholdButton = '<button type="button" class="button secondary" data-household-add>Add household member</button>';
export const emptyHousehold = '<p class="caption">No household members entered.</p>';

export function householdList(recordObj, yearObj, isSheet = false) {
  const fields = householdFields(recordObj, yearObj);
  const people = householdPeople(fields);
  return people.map((person) => personMarkup({
    person, year:yearObj?.year, isSheet, skills:isSheet || person.id === spouseId ? householdSkills(fields, person.id) : []
  })).join('') || emptyHousehold;
}

export function personSummary({ id, name, birth, gender }, year) {
  const age = visibleAge(ageInYear(birth, year));
  if (id === spouseId) {
    return ['Spouse', name && name !== 'Spouse' && name, gender?.toLowerCase(), age !== undefined && 'age ' + age].filter(Boolean).join(' · ');
  }
  return [name || 'New household member', gender?.toLowerCase(), age !== undefined && 'age ' + age].filter(Boolean).join(' · ');
}

export function personMarkup({ person:personObj, year, isOpen = false, isSheet = false, skills:skillsArr = [] }) {
  const { id, name, birth, gender, married, squire } = personObj;
  const isSpouse = id === spouseId;
  const required = isSpouse ? '' : ' required';
  const birthAttributes = 'min="1" step="1"' + required + (year ? ' max="' + year + '"' : '');
  const survivalOptions = checkbox('Married woman (employee)', id + ':married', married) + checkbox('Squire', id + ':squire', squire);
  return '<details class="phase-accordion" name="household-people" data-person="' + h(id) + '"' + (isOpen ? ' open' : '') +
    '><summary>' + h(personSummary(personObj, year)) + '</summary><div class="phase-accordion-body household-fields">' +
    '<label class="field"><span>Name</span><input class="input" name="' + h(id + ':name') +
    '" value="' + h(name) + '" maxlength="90" pattern=".*\\S.*"' + required + '></label>' +
    numberField('Birth year', id + ':birth', birth, birthAttributes) +
    '<label class="field"><span>Gender</span><select name="' + h(id + ':gender') + '" required>'  +
    householdGenders.map((value) => option(value, gender)).join('') + '</select></label>' +
    (isSheet || isSpouse ? householdSkillEditor(skillsArr) : '') +
    (isSpouse ? '' : '<div class="household-options">' + (isSheet ? '' : survivalOptions) +
      '<button type="button" class="text-button" data-household-remove="' + h(id) + '">Remove member</button></div>') + '</div></details>';
}

export function householdSkillEditor(skillsArr, { label = 'Key skills', isRequired = false } = {}) {
  return '<fieldset class="household-skills"><legend>' + h(label) + '</legend><div class="household-skill-list" data-household-skill-list>' +
    skillsArr.map((skill) => householdSkillMarkup(skill, isRequired)).join('') + '</div>' +
    '<button type="button" class="button secondary" data-household-skill-add>Add skill</button></fieldset>';
}

export function householdSkillMarkup({ fieldPrefix, name, value }, isRequired = false) {
  const required = isRequired ? ' required' : '';
  return '<div class="household-skill-row" data-household-skill="' + h(fieldPrefix) + '">' +
    '<label class="field"><span>Name</span><input class="input" aria-label="Skill name" name="' + h(fieldPrefix + ':label') +
    '" value="' + h(name) + '" maxlength="90" pattern=".*\\S.*"' + required + '></label>' +
    numberField('Value', fieldPrefix + ':value', value,
      'min="0" max="' + (Number.MAX_SAFE_INTEGER - Number(isRequired)) + '" step="1" aria-label="Skill value"' + required) +
    '<button type="button" class="text-button" aria-label="Remove skill" data-household-skill-remove>Remove</button></div>';
}
