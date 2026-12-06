import { householdSkills } from '../domain/household-skills.mjs';
import { ageInYear } from '../domain/phase-changes.mjs';
import { householdFields, householdGenders, householdPeople, isSpouseDeceased } from '../domain/phase-rolls.mjs';
import { checkbox, escape as h, numberField, option } from './markup.mjs';

export const addHouseholdButton = '<button type="button" class="button secondary" data-household-add>Add household member</button>';
export const emptyHousehold = '<p class="caption">No household members entered.</p>';

export function householdList(recordObj, yearObj, isSheet = false) {
  const fields = householdFields(recordObj, yearObj);
  const people = householdPeople(fields);
  return people.map((person) => personMarkup({
    person, year:yearObj?.year, isSheet, skills:isSheet ? householdSkills(fields, person.id) : [],
    isDeceased:person.id === 'spouse' && yearObj && isSpouseDeceased(recordObj, yearObj)
  })).join('') || emptyHousehold;
}

export function personSummary({ name, birth, gender }, year) {
  const age = ageInYear(birth, year);
  return [name || 'New household member', gender?.toLowerCase(), age !== undefined && 'age ' + age].filter(Boolean).join(' · ');
}

export function personMarkup({ person:personObj, year, isOpen = false, isSheet = false, skills:skillsArr = [], isDeceased = false }) {
  const { id, name, birth, gender, married, squire } = personObj;
  const birthAttributes = 'min="1" step="1" required' + (year ? ' max="' + year + '"' : '');
  if (id === 'spouse') {
    return '<details class="phase-accordion" name="household-people" data-person="spouse">' +
      '<summary>' + h(personSummary(personObj, year) + (isDeceased ? ' · Deceased' : '')) + '</summary>' +
      '<div class="phase-accordion-body household-fields">' +
      numberField('Spouse’s birth year', 'spouse:birth', birth, birthAttributes + (isDeceased ? ' disabled' : '')) +
      (isSheet && !isDeceased ? householdSkillEditor(skillsArr) : '') + '</div></details>';
  }
  const survivalOptions = checkbox('Married woman (employee)', id + ':married', married) + checkbox('Squire', id + ':squire', squire);
  return '<details class="phase-accordion" name="household-people" data-person="' + h(id) + '"' + (isOpen ? ' open' : '') +
    '><summary>' + h(personSummary(personObj, year)) + '</summary><div class="phase-accordion-body household-fields">' +
    '<label class="field"><span>Name</span><input class="input" name="' + h(id + ':name') +
    '" value="' + h(name) + '" maxlength="90" pattern=".*\\S.*" required></label>' +
    numberField('Birth year', id + ':birth', birth, birthAttributes) +
    '<label class="field"><span>Gender</span><select name="' + h(id + ':gender') + '" required>'  +
    householdGenders.map((value) => option(value, gender)).join('') + '</select></label>' + (isSheet ? householdSkillEditor(skillsArr) : '') +
    '<div class="household-options">' + (isSheet ? '' : survivalOptions) +
    '<button type="button" class="text-button" data-household-remove="' + h(id) + '">Remove member</button></div></div></details>';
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
