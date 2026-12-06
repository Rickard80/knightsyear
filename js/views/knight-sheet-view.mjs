import { abilityDisplayName, abilityKind, knightAttributes } from '../domain/tables.mjs';
import { knightName, records, totals } from '../domain/playbook.mjs';
import { ageInYear, usedExperienceCheck, visibleAge } from '../domain/phase-changes.mjs';
import { householdGenders, spouseGender } from '../domain/phase-rolls.mjs';
import { button, yearCoverMarkup, switchYearLink, escape as h, numberField, option } from './markup.mjs';
import { addHouseholdButton, householdList } from './household-markup.mjs';
import { identityFields, statusFields } from './knight-fields.mjs';
import { historyMarkup } from './record-markup.mjs';

function selectField(labelStr, nameStr, optionsArr, current) {
  return '<label class="field"><span>' + h(labelStr) + '</span><select name="' + h(nameStr) + '">' +
    optionsArr.map((value) => option(value, current)).join('') + '</select></label>';
}

export function knightSheet(recordObj, openSectionStr = '') {
  const knight = recordObj.knight;
  const summary = totals(recordObj);
  const history = records(recordObj).reverse();
  const sections = [
    ['identity', 'Identity and standing', identityForm(knight, Number(recordObj.activeYear), spouseGender(recordObj))],
    ['abilities', 'Recorded abilities', abilitySheet(recordObj, summary.abilities, history)],
    ['household', 'Household', householdEditor(recordObj)],
    ['history', 'Campaign history', historyMarkup(history)]
  ];
  return yearCoverMarkup({ page:'knight', year:recordObj.activeYear, title:knightName(knight) }) +
    '<p class="error center" data-knight-death role="status"' + (summary.death ? '' : ' hidden') + '>' +
    h(knightDeathText(summary.death)) + '</p>' +
    '<ul class="accordion-list sheet-accordion">' + sections.map(([id, title, body]) => {
      const sectionId = 'knight-' + id;
      return '<li><details id="' + sectionId + '" name="knight-sheet-sections"' + (sectionId === openSectionStr ? ' open' : '') +
        '><summary><h2>' + h(title) + '</h2></summary><div class="sheet-section-body">' + body + '</div></details></li>';
    }).join('') + '</ul><div class="center" style="margin: var(--space-md);">' + switchYearLink(recordObj.activeYear, 'Switch year') + '</div>';
}

export function knightDeathText(death) {
  if (!death) return '';
  return 'Deceased · ' + abilityDisplayName(death.attribute) + ' reached 0' + (death.year ? ' in ' + death.year : '') + '.';
}

function householdEditor(recordObj) {
  const year = recordObj.years[recordObj.activeYear];
  return '<form class="form-stack" data-form="edit-household"><div class="household-list" data-household-list>' +
    householdList(recordObj, year, true) + '</div><div class="actions">' + addHouseholdButton + '</div></form>';
}

function identityForm(knightObj, year, spouseGenderStr) {
  const age = visibleAge(ageInYear(knightObj.birthYear, year));
  const birth = age === undefined ? '' : '<span>Age ' + age + ' in ' + year + '</span>';
  const roundTableButton = '<div class="tick"><input id="roundTable" type="checkbox" name="roundTable"' + (knightObj.roundTable ? ' checked' : '') + '><label for="roundTable">Round Table member</label></div>'

  return '<form class="form-stack" data-form="edit-knight">' + identityFields(knightObj) + '<div class="tick space-between">' + roundTableButton + birth + '</div>' + statusFields(knightObj.status) + '<div class="form-pair">' +
    selectField('Marital status','marriage',['Unwed','Married'],knightObj.marriage) + selectField('Courtship','courtship',['Not courting','Courting'],knightObj.courtship) +
    '</div>' +
    '<div class="actions knight-file-actions">' +
    button('Import knight','import-knight','secondary') + button('Delete knight','delete-knight','danger') +
    button('Export knight','export-knight','secondary') + '</div></form>';
}

function treasuryForm({ glory, pounds, denarii }) {
  return '<div class="stat-grid"><div class="stat"><strong>' + glory + '</strong>Glory</div><div class="stat"><strong>£' +
    pounds + '</strong>Pounds</div><div class="stat"><strong>' + denarii + 'd</strong>Denarii</div></div>' +
    '<form class="form-stack" data-form="edit-totals"><p class="hint">Set the current totals to include changes made outside these tables.</p>' +
    numberField('Glory','glory',glory,'required') + numberField('Pounds','pounds',pounds,'required') +
    numberField('Denarii','denarii',denarii,'required') + '<button class="button" type="submit">Save totals</button></form>';
}

function abilitySheet(recordObj, scoresObj, historyArr) {
  const checksArr = historyArr.filter((entry) => entry.kind === 'Check' && !entry.beneficiary);
  const cleared = recordObj.knight.cleared;
  const labels = [...new Set([...Object.keys(scoresObj), ...checksArr.map(({ label }) => label)])].sort((first, second) => first.localeCompare(second));
  const byKind = { Attribute:[], Passion:[], Trait:[], Skill:[] };
  for (const name of labels) {
    const sources = checksArr.filter(({ label }) => label === name);
    const unrolled = sources.filter((entry) => !usedExperienceCheck(recordObj.years[entry.year], entry));
    const kind = sources[0]?.abilityKind || abilityKind(name);
    const score = scoresObj[name];
    byKind[kind].push(abilityRow({ name, kind, score:score < 0 && knightAttributes.includes(name) ? 0 : score, unrolled, sources, cleared }));
  }
  if (!labels.length) return '<p class="caption">Ability scores and earned checks appear here as you play.</p>';
  return Object.entries(byKind).filter(([, rows]) => rows.length).map(([kind, rows]) =>
    '<h3>' + kind + 's</h3><div class="table-wrap"><table><thead><tr><th scope="col">Ability</th><th scope="col">Score</th>' +
    (kind === 'Attribute' ? '' : '<th scope="col">Pending experience</th>') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>').join('');
}

function abilityRow({ name, kind, score, unrolled, sources, cleared }) {
  const label = abilityDisplayName(name);
  const pending = unrolled.some(({ id }) => !cleared[id]);
  const checks = unrolled.length ? '<label class="inline-check"><input type="checkbox" data-pending="' + h(name) +
    '" aria-label="Pending experience check for ' + h(name) + '"' + (pending ? ' checked' : '') + '><span>' +
    unrolled.length + ' award' + (unrolled.length === 1 ? '' : 's') + '</span></label>' : sources.length ? 'Rolled' : '—';
  return '<tr><td>' + h(label) + '</td><td><input class="input sheet-score" aria-label="Score for ' + h(label) +
    '" type="number" min="0" max="9007199254740991" data-sheet-score="' + h(name) + '" value="' + h(score) +
    '" placeholder="—"></td>' + (kind === 'Attribute' ? '' : '<td>' + checks + '</td>') + '</tr>';
}
