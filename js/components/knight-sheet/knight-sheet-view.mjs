import { includeMarkupIf } from '../../utils/text.mjs';
import { MARRIAGE_STATUS } from '../../domain/campaign-options.mjs';
import { abilityDisplayName, abilityKind, customAbilityKinds, knightAttributes } from '../../domain/tables.mjs';
import { knightName, records, totals } from '../../domain/playbook.mjs';
import { ageInYear, experienceCheckId, usedExperienceCheck, visibleAge } from '../../domain/phase-changes.mjs';
import { experienceChecks } from '../../domain/phase-rolls.mjs';
import { button, checkedAttribute, disabledAttribute, escape as h, hiddenAttribute, numberField, openAttribute,
  selectField, switchYearLink, yearCoverMarkup } from '../common/markup.mjs';
import { addHouseholdButton, householdList } from '../common/household-markup.mjs';
import { identityFields, statusFields } from '../common/knight-fields.mjs';
import { historyMarkup } from '../common/record-markup.mjs';
import { setupView } from '../common/setup-view.mjs';

export function knightSheet(recordObj, openSectionStr = '') {
  const knight = recordObj.knight;
  if (!knight) return `<knight-sheet>${setupView(recordObj, 'knight')}</knight-sheet>`;
  const summary = totals(recordObj);
  const history = records(recordObj).reverse();
  const sections = [
    ['identity', 'Identity and standing', identityForm(knight, Number(recordObj.activeYear))],
    ['abilities', 'Recorded abilities', `<knight-abilities data-sheet-abilities>${abilitySheet(recordObj, summary.abilities, history)}</knight-abilities>`],
    ['household', 'Household', householdEditor(recordObj)],
    ['history', 'Campaign history', `<campaign-history data-sheet-history>${historyMarkup(history)}</campaign-history>`]
  ];
  const coverMarkup = yearCoverMarkup({ page:'knight', year:recordObj.activeYear, title:knightName(knight) });
  const deathNoticeMarkup = `<p class="error center" data-knight-death role="status"${hiddenAttribute(!summary.death)}>${h(knightDeathText(summary.death))}</p>`;
  const sectionsMarkup = sections.map(([id, title, body]) => {
    const sectionId = 'knight-' + id;
    return `
      <li>
        <details id="${sectionId}" name="knight-sheet-sections"${openAttribute(sectionId === openSectionStr)}>
          <summary><h2>${h(title)}</h2></summary>
          <accordion-panel>${body}</accordion-panel>
        </details>
      </li>`;
  }).join('');
  const addAbilityMarkup = addAbilityDialog();
  return `
    <knight-sheet>
      ${coverMarkup}
      ${deathNoticeMarkup}
      <ul class="accordion-list sheet-accordion reading-width">${sectionsMarkup}</ul>
      <div class="sheet-year-switch center">${switchYearLink(recordObj.activeYear, 'Switch year')}</div>
      ${addAbilityMarkup}
    </knight-sheet>`;
}

export function knightDeathText(death) {
  if (!death) return '';
  return `Deceased · ${abilityDisplayName(death.attribute)} reached 0${includeMarkupIf(death.year, ` in ${death.year}`)}.`;
}

function householdEditor(recordObj) {
  const year = recordObj.years[recordObj.activeYear];
  const householdMarkup = householdList(recordObj, year, true);
  return `
    <household-editor>
      <form class="stack" data-form="edit-household">
        <div data-household-list>${householdMarkup}</div>
        <div class="actions">${addHouseholdButton}</div>
      </form>
    </household-editor>`;
}

export function knightSheetAgeText(knightObj, year) {
  const age = visibleAge(ageInYear(knightObj.birthYear, year));
  return includeMarkupIf(age !== undefined, `Age ${age} in ${year}`);
}

function identityForm(knightObj, year) {
  const identityMarkup = identityFields(knightObj, year || 9999);
  const roundTableMarkup = `
    <div class="tick">
      <input id="roundTable" type="checkbox" name="roundTable"${checkedAttribute(knightObj.roundTable)}>
      <label for="roundTable">Round Table member</label>
    </div>`;
  const ageMarkup = `<span class="bold hint" data-knight-age>${h(knightSheetAgeText(knightObj, year))}</span>`;
  const statusMarkup = statusFields(knightObj.status);
  const maritalStatusMarkup = selectField({
    label:'Marital status', name:'marriage', options:Object.values(MARRIAGE_STATUS).map((valueStr) => [valueStr]), selected:knightObj.marriage
  });
  const courtshipMarkup = selectField({
    label:'Courtship', name:'courtship', options:[['Not courting'], ['Courting']], selected:knightObj.courtship
  });
  const actionsMarkup = `<div class="actions space-between">${button('Import knight','import-knight','secondary')}${button('Delete knight','delete-knight','danger')}${button('Export knight','export-knight','secondary')}</div>`;
  return `
    <form class="stack" data-form="edit-knight">
      ${identityMarkup}
      <div class="tick space-between">
        ${roundTableMarkup}
        ${ageMarkup}
      </div>
      ${statusMarkup}
      <div class="form-pair">
        ${maritalStatusMarkup}
        ${courtshipMarkup}
      </div>
      ${actionsMarkup}
    </form>`;
}

function treasuryForm({ glory, pounds, denarii }) {
  const totalsMarkup = `
    <div class="stat-grid center">
      <div><strong>${glory}</strong>Glory</div>
      <div><strong>£${pounds}</strong>Pounds</div>
      <div><strong>${denarii}d</strong>Denarii</div>
    </div>`;
  const fieldsMarkup = numberField({ label:'Glory', name:'glory', value:glory, attributes:'required' }) +
    numberField({ label:'Pounds', name:'pounds', value:pounds, attributes:'required' }) +
    numberField({ label:'Denarii', name:'denarii', value:denarii, attributes:'required' });
  return `
    ${totalsMarkup}
    <form class="stack" data-form="edit-totals">
      <p class="hint">Set the current totals to include changes made outside these tables.</p>
      ${fieldsMarkup}
      <button class="button" type="submit">Save totals</button>
    </form>`;
}

export function abilitySheet(recordObj, scoresObj = totals(recordObj).abilities, historyArr = records(recordObj).reverse()) {
  const checksArr = historyArr.filter((entry) => entry.kind === 'Check' && !entry.beneficiary);
  const year = recordObj.years[recordObj.activeYear];
  const currentChecks = new Map(year ? experienceChecks(year, recordObj.knight).map((check) => [check.id, check]) : []);
  const customKinds = recordObj.knight.customAbilities || {};
  const labels = [...new Set([...Object.keys(scoresObj), ...checksArr.map(({ label }) => label)])].sort((first, second) => first.localeCompare(second));
  const byKind = { Attribute:[], Passion:[], Trait:[], Skill:[] };
  for (const name of labels) {
    const check = currentChecks.get(experienceCheckId({ label:name }));
    const lastCheck = checksArr.find(({ label }) => label === name);
    const kind = Object.hasOwn(customKinds, name) ? customKinds[name] : lastCheck?.abilityKind || abilityKind(name);
    const score = scoresObj[name];
    const result = check?.result || usedExperienceCheck(year, { label:name });
    byKind[kind].push(abilityRow({ name, kind, score:score < 0 && knightAttributes.includes(name) ? 0 : score, check, result, hasYear:Boolean(year) }));
  }
  return Object.entries(byKind).filter(([kind, rows]) => rows.length || customAbilityKinds.includes(kind))
    .map(([kind, rows]) => abilityGroup(kind, rows)).join('');
}

function abilityGroup(kindStr, rowsArr) {
  const addButton = includeMarkupIf(customAbilityKinds.includes(kindStr),
    `<button type="button" class="button secondary" data-add-ability="${kindStr}" aria-haspopup="dialog">Add ${kindStr.toLowerCase()}</button>`);
  const heading = `<h3>${kindStr}s</h3>`;
  const headingMarkup = addButton ? `<div class="sheet-ability-heading">${heading}${addButton}</div>` : heading;
  const tableMarkup = includeMarkupIf(rowsArr.length, () => abilityTable(kindStr, rowsArr));
  return `<sheet-ability-group>${headingMarkup}${tableMarkup}</sheet-ability-group>`;
}

function abilityTable(kindStr, rowsArr) {
  const experienceHeading = includeMarkupIf(kindStr !== 'Attribute', '<th scope="col" class="sheet-experience-check">Pending experience</th>');
  return `
    <scroll-table>
      <table>
        <thead>
          <tr>
            <th scope="col">Ability</th>
            <th scope="col">Score</th>
            ${experienceHeading}
          </tr>
        </thead>
        <tbody>${rowsArr.join('')}</tbody>
      </table>
    </scroll-table>`;
}

function abilityRow({ name, kind, score, check, result, hasYear }) {
  const label = abilityDisplayName(name);
  const checkbox = includeMarkupIf(kind !== 'Attribute',
    () => `<td class="sheet-experience-check">${experienceCheckbox({ name, label, check, result, hasYear })}</td>`);
  return `
    <tr>
      <td>${h(label)}</td>
      <td>
        <input aria-label="Score for ${h(label)}" type="number" min="0" max="9007199254740991" data-sheet-score="${h(name)}" value="${h(score)}" placeholder="—">
      </td>
      ${checkbox}
    </tr>`;
}

function experienceCheckbox({ name, label, check, result, hasYear }) {
  const isDisabled = !hasYear || Boolean(check?.hasEventAward || result);
  const checked = checkedAttribute(check?.isMarked || check?.result);
  let description = '';
  if (!hasYear) description = 'Open a campaign year to mark experience';
  else if (result) description = 'Already rolled this year';
  else if (check?.hasEventAward) description = check.isMarked ? [...new Set(check.sources)].join(', ') : 'Cleared at the table';
  const titleAttribute = includeMarkupIf(description, ` title="${h(description)}"`);
  return `<input type="checkbox" data-pending="${h(name)}" aria-label="Pending experience check for ${h(label)}"${titleAttribute}${checked}${disabledAttribute(isDisabled)}>`;
}

function addAbilityDialog() {
  return `
    <dialog aria-labelledby="add-ability-title" data-add-ability-dialog>
      <h2 id="add-ability-title"></h2>
      <form class="stack" data-form="add-ability">
        <div class="form-pair">
          <label class="field">
            <span>Name</span>
            <input name="name" maxlength="80" pattern=".*\\S.*" required autofocus>
          </label>
          ${numberField({ label:'Starting score', name:'score', attributes:'min="0" max="9007199254740991" required' })}
        </div>
        <div class="actions">
          ${button('Cancel', 'cancel-add-ability', 'secondary')}
          <button type="submit" class="button">Add</button>
        </div>
      </form>
    </dialog>`;
}
