import { abilityKind } from '../domain/tables.mjs';
import { knightName, records, totals } from '../domain/playbook.mjs';
import { button, yearCoverMarkup, switchYearLink, escape as h, numberField, option } from './markup.mjs';
import { identityFields, statusFields } from './knight-fields.mjs';
import { abilityDatalist, historyMarkup } from './record-markup.mjs';

function selectField(labelStr, nameStr, optionsArr, current) {
  return '<label class="field"><span>' + h(labelStr) + '</span><select name="' + h(nameStr) + '">' +
    optionsArr.map((value) => option(value, current)).join('') + '</select></label>';
}

export function knightSheet(recordObj, openSectionStr = '') {
  const knight = recordObj.knight;
  const summary = totals(recordObj);
  const history = records(recordObj).reverse();
  const checks = history.filter((entry) => entry.kind === 'Check' && !entry.beneficiary);
  const sections = [
    ['identity', 'Identity and standing', identityForm(knight)],
    ['treasury', 'Glory and treasury', treasuryForm(summary)],
    ['abilities', 'Abilities and experience', '<p>Each ability can have one pending check. Clear it after improvement. The history keeps every award.</p>' +
      abilitySheet(summary.abilities, checks, knight.cleared)],
    ['history', 'Campaign history', historyMarkup(history)]
  ];
  console.log(recordObj);
  return yearCoverMarkup({ page:'knight', year:recordObj.activeYear, title:knightName(knight) }) +
    '<ul class="accordion-list sheet-accordion">' + sections.map(([id, title, body]) => {
      const sectionId = 'knight-' + id;
      return '<li><details id="' + sectionId + '" name="knight-sheet-sections"' + (sectionId === openSectionStr ? ' open' : '') +
        '><summary><h2>' + h(title) + '</h2></summary><div class="sheet-section-body">' + body + '</div></details></li>';
    }).join('') + '</ul>' + abilityDatalist(summary.abilities) + '<div class="center" style="margin: var(--space-md);">' + switchYearLink(recordObj.activeYear, 'Switch year') + '</div>';
}

function identityForm(knightObj) {
  return '<form class="form-stack" data-form="edit-knight">' + identityFields(knightObj) + statusFields(knightObj.status) + '<div class="form-pair">' +
    selectField('Marital status','marriage',['Unwed','Married'],knightObj.marriage) + selectField('Courtship','courtship',['Not courting','Courting'],knightObj.courtship) +
    '</div><label class="tick"><input type="checkbox" name="roundTable"' + (knightObj.roundTable ? ' checked' : '') + '><span>Round Table member</span></label>' +
    '<label class="field"><span>Notes, gear, and relationships</span><textarea name="notes" maxlength="8000">' + h(knightObj.notes) + '</textarea></label>' +
    '<div class="actions compact"><button class="button" type="submit">Save identity</button>' + button('Delete knight','delete-knight','danger') + '</div></form>';
}

function treasuryForm({ glory, pounds, denarii }) {
  return '<div class="stat-grid"><div class="stat"><strong>' + glory + '</strong>Glory</div><div class="stat"><strong>£' +
    pounds + '</strong>Pounds</div><div class="stat"><strong>' + denarii + 'd</strong>Denarii</div></div>' +
    '<form class="form-stack" data-form="edit-totals"><p class="hint">Set the current totals to include changes made outside these tables.</p>' +
    numberField('Glory','glory',glory,'required') + numberField('Pounds','pounds',pounds,'required') +
    numberField('Denarii','denarii',denarii,'required') + '<button class="button" type="submit">Save totals</button></form>';
}

function abilitySheet(scoresObj, checksArr, clearedObj) {
  const labels = [...new Set([...Object.keys(scoresObj), ...checksArr.map(({ label }) => label)])].sort((first, second) => first.localeCompare(second));
  return (labels.length ? '<div class="table-wrap"><table><thead><tr><th scope="col">Ability</th><th scope="col">Score</th><th scope="col">Pending experience</th></tr></thead><tbody>' +
    labels.map((name) => {
      const sources = checksArr.filter(({ label }) => label === name);
      const pending = sources.some(({ id }) => !clearedObj[id]);
      return '<tr><td>' + h(name) + '<small class="hint">' + h(abilityKind(name)) + '</small></td><td>' +
        '<input class="input sheet-score" aria-label="Score for ' + h(name) + '" type="number" min="0" data-sheet-score="' + h(name) +
        '" value="' + h(scoresObj[name]) + '" placeholder="—"></td><td>' +
        (sources.length ? '<label class="inline-check"><input type="checkbox" data-pending="' + h(name) + '" aria-label="Pending experience check for ' +
          h(name) + '"' + (pending ? ' checked' : '') + '><span>' + sources.length + ' award' + (sources.length === 1 ? '' : 's') + '</span></label>' : '—') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<p class="caption">Ability scores and earned checks appear here as you play.</p>') +
    '<form class="form-stack" data-form="add-ability"><div class="form-pair"><label class="field"><span>Ability name</span><input class="input" name="abilityName" list="known-abilities" required maxlength="90"></label>' +
    numberField('Score','abilityValue','','min="0" required') + '</div><div class="actions compact"><button class="button secondary" type="submit">Save ability</button></div></form>';
}
