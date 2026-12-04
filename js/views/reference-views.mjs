import { tables } from '../domain/tables.mjs';
import { escape as h, folioOrnament, coverMarkup, tableLink } from './markup.mjs';
import { outcomeMarkup, variantSteps } from './outcome-markup.mjs';

const tableNumber = (idStr) => /^\d+$/.test(idStr) ? Number(idStr) : undefined;
const DEFAULT_TABLE_LABEL = 'Reference';
const tableLabel = (idStr) => tableNumber(idStr) === undefined ? DEFAULT_TABLE_LABEL : 'Table ' + idStr;

const references = Object.values(tables).filter((table) => !table.helper).sort((first, second) => {
  const firstNumber = tableNumber(first.id) ?? Infinity;
  const secondNumber = tableNumber(second.id) ?? Infinity;
  if (firstNumber === secondNumber) return first.title.localeCompare(second.title);
  return firstNumber - secondNumber;
});

export function referenceView(idStr = '', { showPaging = false } = {}) {
  if (Object.hasOwn(tables, idStr)) return referenceDetails(tables[idStr], showPaging);
  return coverMarkup({ page:'tables', title:'Table Index' }) +
    '<div class="reference-grid" id="reference-grid">' + references.map(referenceButton).join('') + '</div>';
}

export function branchOverview() {
  return coverMarkup({ page:'branches', title:'Branch Overview', lead:'Open an event and explore its possible results, follow-up tables, and endings.' }) +
    '<branch-tree class="overview-list"></branch-tree>';
}

function referenceButton(tableObj) {
  const label = tableLabel(tableObj.id);
  return '<button type="button" class="reference-button" id="reference-button-' + h(tableObj.id) +
    '" data-reference="' + h(tableObj.id) + '">' + folioOrnament(tableObj.id, 'mini') +
    '<span class="reference-label"><span>' + h(tableObj.title) + '</span>' +
    '<span class="reference-number">' + label + '</span></span></button>';
}

const navigationIcon = (pathStr) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + pathStr + '"/></svg>';

function referencePaging(indexIdStr, labelStr) {
  const index = references.findIndex((table) => table.id === indexIdStr);
  if (index < 0) return undefined;
  const count = references.length;
  const link = (labelStr, tableObj, pathStr) => {
    const label = h(labelStr + ' table, ' + tableObj.title);
    return '<a class="reference-control" data-reference-page href="#tables/' + encodeURIComponent(tableObj.id) +
      '" aria-label="' + label + '" title="' + label + '">' + navigationIcon(pathStr) + '</a>';
  };
  return '<nav class="reference-paging" aria-label="Table paging">' +
    link('Previous', references[(index + count - 1) % count], 'm15 6-6 6 6 6') +
    '<p class="kicker">' + h(labelStr) + '</p>' +
    link('Next', references[(index + 1) % count], 'm9 6 6 6-6 6') + '</nav>';
}

function tableSteps(tableObj) {
  return [...variantSteps(tableObj, ''), ...Object.entries(tableObj.steps).flatMap(([name, step]) =>
    variantSteps(step, name.replaceAll('-', ' ').replace(/^./, (letter) => letter.toUpperCase()))
  )];
}

function referenceDetails(tableObj, showPaging) {
  const source = tables[tableObj.sourceId] || tableObj;
  const label = tableLabel(source.id);
  const kickerMarkup = showPaging ? referencePaging(source.id, label) : undefined;
  const back = '<button type="button" class="reference-control reference-back" data-action="back-from-reference" aria-label="Back" title="Back">' +
    navigationIcon('M19 12H5m7-7-7 7 7 7') + '</button>';
  return '<section class="reference-detail" id="reference-detail" data-reference="' + h(tableObj.id) +
    '" data-index-reference="' + h(source.id) + '" aria-labelledby="reference-title"><header class="reference-header">' +
    coverMarkup({ title:tableObj.title, table:tableObj.id, label, kickerMarkup, headingId:'reference-title', variant:'reference-heading' }) +
    back + '</header>' + (tableObj.note ? '<p class="notice">' + h(tableObj.note) + '</p>' : '') +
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
