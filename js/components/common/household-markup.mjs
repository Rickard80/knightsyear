import { includeMarkupIf } from '../../utils/text.mjs';
import { MAX_SCORE_BEFORE_INCREASE } from '../../domain/campaign-options.mjs';
import { householdSkills } from '../../domain/household-skills.mjs';
import { ageInYear, visibleAge } from '../../domain/phase-changes.mjs';
import { householdFields, householdGenders, householdPeople, spouseId } from '../../domain/phase-rolls.mjs';
import { birthYearAttributes, checkbox, escape as h, numberField, openAttribute, requiredAttribute, selectField } from './markup.mjs';

export const addHouseholdButton = `<button type="button" class="button secondary" data-household-add>Add household member</button>`;
export const emptyHousehold = `<p class="muted text-small" data-household-empty>No household members entered.</p>`;

export function householdList(recordObj, yearObj, isSheet = false) {
  const fields = householdFields(recordObj, yearObj);
  const people = householdPeople(fields);
  return people.map((person) => personMarkup({
    person, year:yearObj?.year, isSheet, skills:isSheet || person.id === spouseId ? householdSkills(fields, person.id) : []
  })).join('') || emptyHousehold;
}

export function personSummary({ id, name, birth, gender }, year) {
  const age = visibleAge(ageInYear(birth, year));
  const isSpouse = id === spouseId;
  const relationship = includeMarkupIf(isSpouse, 'Spouse');
  const fallbackName = includeMarkupIf(!isSpouse, 'New household member');
  const shownName = name === relationship ? fallbackName : name || fallbackName;
  const ageLabel = includeMarkupIf(age !== undefined, `age ${age}`);
  return [relationship, shownName, gender?.toLowerCase(), ageLabel].filter(Boolean).join(' · ');
}

export function personMarkup({ person:personObj, year, isOpen = false, isSheet = false, skills:skillsArr = [] }) {
  const { id, name, birth, gender, married, squire } = personObj;
  const isSpouse = id === spouseId;
  const survivalOptions = includeMarkupIf(!isSheet && !isSpouse, () => `
      ${checkbox('Married woman (employee)', `${id}:married`, married)}
      ${checkbox('Squire', `${id}:squire`, squire)}`);
  const memberActions = includeMarkupIf(!isSpouse, `
      <div class="household-options wrap align-center text-small">
        ${survivalOptions}
        <button type="button" class="text-button" data-household-remove="${h(id)}">Remove member</button>
      </div>`);
  const genderField = selectField({
    label:'Gender', name:`${id}:gender`, options:householdGenders.map((valueStr) => [valueStr]), selected:gender, isRequired:true
  });
  const skills = includeMarkupIf(isSheet || isSpouse, () => householdSkillEditor(skillsArr));
  const birthField = numberField({
    label:'Birth year', name:`${id}:birth`, value:birth, attributes:birthYearAttributes({ year, isRequired:!isSpouse })
  });

  return `
    <details class="phase-accordion" name="household-people" data-person="${h(id)}"${openAttribute(isOpen)}>
      <summary>${h(personSummary(personObj, year))}</summary>
      <disclosure-panel class="household-fields">
        <label class="field">
          <span>Name</span>
          <input name="${h(`${id}:name`)}" value="${h(name)}" maxlength="90" pattern=".*\\S.*"${requiredAttribute(!isSpouse)}>
        </label>
        ${birthField}
        ${genderField}
        ${skills}
        ${memberActions}
      </disclosure-panel>
    </details>`;
}

export function householdSkillEditor(skillsArr, { label = 'Key skills', isRequired = false } = {}) {
  const skillRows = skillsArr.map((skillObj) => householdSkillMarkup(skillObj, isRequired)).join('');
  return `
    <fieldset class="household-skills stack">
      <legend>${h(label)}</legend>
      <div class="stack" data-household-skill-list>${skillRows}</div>
      <button type="button" class="button secondary" data-household-skill-add>Add skill</button>
    </fieldset>`;
}

export function householdSkillMarkup({ fieldPrefix, name, value }, isRequired = false) {
  const required = requiredAttribute(isRequired);
  const maximum = isRequired ? MAX_SCORE_BEFORE_INCREASE : Number.MAX_SAFE_INTEGER;
  const scoreField = numberField({
    label:'Value', name:`${fieldPrefix}:value`, value,
    attributes:`min="0" max="${maximum}" step="1" aria-label="Skill value"${required}`
  });
  return `
    <div data-household-skill="${h(fieldPrefix)}">
      <label class="field">
        <span>Name</span>
        <input aria-label="Skill name" name="${h(`${fieldPrefix}:label`)}" value="${h(name)}" maxlength="90" pattern=".*\\S.*"${required}>
      </label>
      ${scoreField}
      <button type="button" class="text-button" aria-label="Remove skill" data-household-skill-remove>Remove</button>
    </div>`;
}
