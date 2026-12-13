import { includeIf } from '../text.mjs';
import { MARRIAGE_STATUS } from '../domain/campaign-options.mjs';
import { abilityDisplayName, abilityKind, customAbilityKinds, knightAttributes } from '../domain/tables.mjs';
import { knightName, records, totals } from '../domain/playbook.mjs';
import { ageInYear, experienceCheckId, usedExperienceCheck, visibleAge } from '../domain/phase-changes.mjs';
import { experienceChecks } from '../domain/phase-rolls.mjs';
import { button, yearCoverMarkup, switchYearLink, escape as h, numberField, selectField, disabledAttribute, hiddenAttribute } from './markup.mjs';
import { addHouseholdButton, householdList } from './household-markup.mjs';
import { identityFields, statusFields } from './knight-fields.mjs';
import { historyMarkup } from './record-markup.mjs';

export function knightSheet(recordObj, openSectionStr = '') {
  const knight = recordObj.knight;
  const summary = totals(recordObj);
  const history = records(recordObj).reverse();
  const sections = [
    ['identity', 'Identity and standing', identityForm(knight, Number(recordObj.activeYear))],
    ['abilities', 'Recorded abilities', `<div data-sheet-abilities>${abilitySheet(recordObj, summary.abilities, history)}</div>`],
    ['household', 'Household', householdEditor(recordObj)],
    ['history', 'Campaign history', `<div data-sheet-history>${historyMarkup(history)}</div>`]
  ];
  return `${yearCoverMarkup({ page:'knight', year:recordObj.activeYear, title:knightName(knight) })}<p class="error center" data-knight-death role="status"${hiddenAttribute(!summary.death)}>${h(knightDeathText(summary.death))}</p><ul class="accordion-list sheet-accordion reading-width">${sections.map(([id, title, body]) => {
      const sectionId = 'knight-' + id;
      return `<li><details id="${sectionId}" name="knight-sheet-sections"${includeIf(sectionId === openSectionStr, ' open')}><summary><h2>${h(title)}</h2></summary><div class="accordion-body">${body}</div></details></li>`;
    }).join('')}</ul><div class="sheet-year-switch center">${switchYearLink(recordObj.activeYear, 'Switch year')}</div>${addAbilityDialog()}`;
}

export function knightDeathText(death) {
  if (!death) return '';
  return 'Deceased · ' + abilityDisplayName(death.attribute) + ' reached 0' + includeIf(death.year, ' in ' + death.year) + '.';
}

function householdEditor(recordObj) {
  const year = recordObj.years[recordObj.activeYear];
  return `
    <household-editor>
      <form class="stack" data-form="edit-household">
        <div data-household-list>${householdList(recordObj, year, true)}</div>
        <div class="actions">${addHouseholdButton}</div>
      </form>
    </household-editor>`;
}

export function knightSheetAgeText(knightObj, year) {
  const age = visibleAge(ageInYear(knightObj.birthYear, year));
  return includeIf(age !== undefined, `Age ${age} in ${year}`);
}

function identityForm(knightObj, year) {
  const roundTableButton = `<div class="tick"><input id="roundTable" type="checkbox" name="roundTable"${includeIf(knightObj.roundTable, ' checked')}><label for="roundTable">Round Table member</label></div>`

  const maritalStatus = selectField({
    label:'Marital status', name:'marriage', options:Object.values(MARRIAGE_STATUS).map((valueStr) => [valueStr]), selected:knightObj.marriage
  });
  const courtship = selectField({
    label:'Courtship', name:'courtship', options:[['Not courting'], ['Courting']], selected:knightObj.courtship
  });

  return `<form class="stack" data-form="edit-knight">${identityFields(knightObj, year || 9999)}<div class="tick space-between">${roundTableButton}<span class="bold hint" data-knight-age>${h(knightSheetAgeText(knightObj, year))}</span></div>${statusFields(knightObj.status)}<div class="form-pair">${maritalStatus}${courtship}</div><div class="actions space-between">${button('Import knight','import-knight','secondary')}${button('Delete knight','delete-knight','danger')}${button('Export knight','export-knight','secondary')}</div></form>`;
}

function treasuryForm({ glory, pounds, denarii }) {
  return `<div class="stat-grid center"><div><strong>${glory}</strong>Glory</div><div><strong>£${pounds}</strong>Pounds</div><div><strong>${denarii}d</strong>Denarii</div></div><form class="stack" data-form="edit-totals"><p class="hint">Set the current totals to include changes made outside these tables.</p>${numberField({ label:'Glory', name:'glory', value:glory, attributes:'required' })}${numberField({ label:'Pounds', name:'pounds', value:pounds, attributes:'required' })}${numberField({ label:'Denarii', name:'denarii', value:denarii, attributes:'required' })}<button class="button" type="submit">Save totals</button></form>`;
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
  const addButton = includeIf(customAbilityKinds.includes(kindStr),
    `<button type="button" class="button secondary" data-add-ability="${kindStr}" aria-haspopup="dialog">Add ${kindStr.toLowerCase()}</button>`);
  const heading = `<h3>${kindStr}s</h3>`;
  const table = includeIf(rowsArr.length, `<div class="table-wrap"><table><thead><tr><th scope="col">Ability</th><th scope="col">Score</th>${includeIf(kindStr !== 'Attribute', '<th scope="col" class="sheet-experience-check">Pending experience</th>')}</tr></thead><tbody>${rowsArr.join('')}</tbody></table></div>`);
  return `<section class="sheet-ability-group">${addButton ? `<div class="sheet-ability-heading">${heading}${addButton}</div>` : heading}${table}</section>`;
}

function abilityRow({ name, kind, score, check, result, hasYear }) {
  const label = abilityDisplayName(name);
  const checkbox = includeIf(kind !== 'Attribute', () => `<td class="sheet-experience-check">${experienceCheckbox({ name, label, check, result, hasYear })}</td>`);
  return `<tr><td>${h(label)}</td><td><input aria-label="Score for ${h(label)}" type="number" min="0" max="9007199254740991" data-sheet-score="${h(name)}" value="${h(score)}" placeholder="—"></td>${checkbox}</tr>`;
}

function experienceCheckbox({ name, label, check, result, hasYear }) {
  const isDisabled = !hasYear || Boolean(check?.hasEventAward || result);
  const checked = includeIf(check?.isMarked || check?.result, ' checked');
  let description = '';
  if (!hasYear) description = 'Open a campaign year to mark experience';
  else if (result) description = 'Already rolled this year';
  else if (check?.hasEventAward) description = check.isMarked ? [...new Set(check.sources)].join(', ') : 'Cleared at the table';
  return `<input type="checkbox" data-pending="${h(name)}" aria-label="Pending experience check for ${h(label)}"${includeIf(description, ` title="${h(description)}"`)}${checked}${disabledAttribute(isDisabled)}>`;
}

function addAbilityDialog() {
  return `
    <dialog aria-labelledby="add-ability-title" data-add-ability-dialog>
      <h2 id="add-ability-title"></h2>
      <form class="stack" data-form="add-ability">
        <div class="form-pair">
          <label class="field"><span>Name</span><input name="name" maxlength="80" pattern=".*\\S.*" required autofocus></label>
          ${numberField({ label:'Starting score', name:'score', attributes:'min="0" max="9007199254740991" required' })}
        </div>
        <div class="actions">
          ${button('Cancel', 'cancel-add-ability', 'secondary')}
          <button type="submit" class="button">Add</button>
        </div>
      </form>
    </dialog>`;
}
