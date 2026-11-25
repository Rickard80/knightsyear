import { tables } from '../domain/tables.mjs';
import { escape as h, folioOrnament, folioSource, coverMarkup, tableLink } from './markup.mjs';
import { outcomeMarkup, variantSteps } from './outcome-markup.mjs';

const tableNumber = (idStr) => /^\d+$/.test(idStr) ? Number(idStr) : undefined;

const references = Object.values(tables).filter((table) => !table.helper).sort((first, second) => {
  const firstNumber = tableNumber(first.id) ?? Infinity;
  const secondNumber = tableNumber(second.id) ?? Infinity;
  if (firstNumber === secondNumber) return first.title.localeCompare(second.title);
  return firstNumber - secondNumber;
});

export function referenceView(idStr = '') {
  if (Object.hasOwn(tables, idStr)) return referenceDetails(tables[idStr]);
  return coverMarkup({ page:'tables', title:'Table Index' }) +
    '<div class="reference-grid" id="reference-grid">' + references.map(referenceButton).join('') + '</div>';
}

export function branchOverview() {
  return coverMarkup({ page:'branches', title:'Branch Overview', lead:'Open an event and explore its possible results, follow-up tables, and endings.' }) +
    '<branch-tree class="overview-list"></branch-tree>';
}

function referenceButton(tableObj) {
  const number = tableNumber(tableObj.id);
  return '<button type="button" class="reference-button" id="reference-button-' + h(tableObj.id) +
    '" data-reference="' + h(tableObj.id) + '">' + folioOrnament(tableObj.id, 'mini') +
    '<span class="reference-label"><span>' + h(tableObj.title) + '</span>' +
    (number === undefined ? '' : '<span class="reference-number">Table ' + number + '</span>') +
    '</span></button>';
}

function referenceNavigation(indexIdStr) {
  const index = references.findIndex((table) => table.id === indexIdStr);
  function link(labelStr, tableObj) {
    return tableObj ?
      '<a class="button secondary" href="#tables/' + encodeURIComponent(tableObj.id) +
        '" aria-label="' + h(labelStr + ' table, ' + tableObj.title) + '">' + labelStr + '</a>' :
      '<button type="button" class="button secondary" disabled>' + labelStr + '</button>';
  }
  return '<nav class="reference-navigation" aria-label="Reference navigation">' +
    link('Previous', references[index - 1]) + '<a class="text-button" href="#tables">Close</a>' +
    link('Next', references[index + 1]) + '</nav>';
}

function tableSteps(tableObj) {
  return [...variantSteps(tableObj, ''), ...Object.entries(tableObj.steps).flatMap(([name, step]) =>
    variantSteps(step, name.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase()))
  )];
}

function referenceDetails(tableObj) {
  const source = tables[tableObj.sourceId] || tableObj;
  return '<section class="reference-detail" id="reference-detail" data-reference="' + h(tableObj.id) +
    '" data-index-reference="' + h(source.id) + '" aria-labelledby="reference-title">' +
    coverMarkup({ title:tableObj.title, table:tableObj.id, label:folioSource(source), headingId:'reference-title', variant:'reference-heading' }) +
    referenceNavigation(source.id) + (tableObj.note ? '<p class="notice">' + h(tableObj.note) + '</p>' : '') +
    '<div class="index-steps">' + tableSteps(tableObj).map(([name, step]) =>
      referenceStep({ name, step, tableId:tableObj.id })).join('') + '</div></section>';
}

const modifierText = {
  knightStatus: '+2 Knight, +4 Landed', fortune: '+5 Knight, +10 Landed', questing: '+2 Knight, +4 Round Table',
  bliss: '+2 Love, +4 mutual Love', plunder: '+1 per selected plunder Trait', carry: 'Carry the plunder bonus'
};

function referenceStep({ name:nameStr, step:stepObj, tableId:tableIdStr }) {
  const rows = [...(stepObj.rows || []), ...(stepObj.special || [])];
  return '<div>' + (nameStr ? '<h3>' + h(nameStr) + '</h3>' : '') + rollNotes(stepObj) +
    (stepObj.instruction ? '<p>' + h(stepObj.instruction) + '</p>' : '') + stepFollowups(stepObj) +
    (rows.length ? referenceRows(rows, tableIdStr) : '') + '</div>';
}

function rollNotes(stepObj) {
  const notes = [stepObj.die && 'Roll ' + (stepObj.count || 1) + 'd' + stepObj.die, modifierText[stepObj.modifier],
    stepObj.abilities?.join(' · '), stepObj.critical && '+' + stepObj.critical + ' Glory per critical'].filter(Boolean);
  return notes.length ? '<p class="caption">' + notes.map(h).join(' · ') + '</p>' : '';
}

function stepFollowups(stepObj) {
  const notes = [
    stepObj.fumble && 'On a fumble, open ' + tableLink(stepObj.fumble) + '.',
    stepObj.criticalNext && 'On a critical, open ' + tableLink(stepObj.criticalNext) + '.',
    stepObj.target && 'Draw possible results from ' + tableLink(stepObj.target) + '.',
    stepObj.alternative && 'GM choice uses the choice rows below.'
  ].filter(Boolean);
  return notes.length ? '<p class="caption">' + notes.join(' ') + '</p>' : '';
}

function referenceRows(rowsArr, tableIdStr) {
  const follow = (idStr, spec) => spec.step && idStr === tableIdStr ? h(spec.step.replaceAll('-', ' ')) : tableLink(idStr);
  return '<div class="table-wrap"><table><thead><tr><th scope="col">Roll or choice</th><th scope="col">Result</th></tr></thead><tbody>' +
    rowsArr.map(([label, entry]) => '<tr><td>' + h(label) + '</td><td>' + outcomeMarkup(entry, follow) +
      '</td></tr>').join('') + '</tbody></table></div>';
}
