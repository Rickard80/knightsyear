import { SANDBOX_BIRTH_YEAR, SANDBOX_YEAR } from '../domain/playbook.mjs';
import { tables } from '../domain/tables.mjs';
import { statusFields } from './knight-fields.mjs';
import { escape as h, folioOrnament, coverMarkup, tableLabel, tableLink, tableRoute } from './markup.mjs';
import { outcomeMarkup, variantSteps } from './outcome-markup.mjs';

const tableNumber = (idStr) => /^\d+$/.test(idStr) ? Number(idStr) : undefined;
const indexLabels = { summer:'Solo', yearly:'Events' };

const visibleTables = Object.values(tables).filter((table) => !table.helper)
  .sort((first, second) => (tableNumber(first.id) ?? 0) - (tableNumber(second.id) ?? 0));
const tableGroups = [visibleTables.filter((table) => !isSoloTable(table)), visibleTables.filter(isSoloTable)];
const references = tableGroups.flat();

function isSoloTable(tableObj) {
  const number = tableNumber(tableObj.id);
  return tableObj.id === 'summer' || (number >= 1 && number <= 32);
}

export function referenceView(idStr = '', { showPaging = false } = {}) {
  if (Object.hasOwn(tables, idStr) && !tables[idStr].retired) return referenceDetails(tables[idStr], showPaging);
  return tableIndexView();
}

export function sandboxIndexView(statusStr) {
  return tableIndexView({ page:'sandbox', title:'Sandbox', description:
    'Play in ' + SANDBOX_YEAR + ' as a knight born in ' + SANDBOX_BIRTH_YEAR + '. Skills, Traits, and Passions start at 10. Sandbox progress resets when you reload.',
    controls:'<div class="sandbox-status">' + statusFields(statusStr) + '</div>' });
}

export function tableIndexView({ title = 'Table Index', description = '', page = 'tables', controls = '' } = {}) {
  const grids = tableGroups.map((group) => '<div class="reference-grid">' + group.map(referenceButton).join('') + '</div>');
  return coverMarkup({ page:'tables', title }) +
    (description ? '<p class="center caption">' + h(description) + '</p>' : '') +
    controls + '<div class="reference-groups" id="reference-grid" data-index-page="' + h(page) + '">' + grids.join('') + '</div>';
}

export function sandboxTable(tableIdStr, isOpen = false) {
  return '<details class="sandbox-table" data-table="' + h(tableIdStr) + '"' + (isOpen ? ' open' : '') +
    '><summary>Table</summary>' + referenceSteps(tables[tableIdStr]) + '</details>';
}

function referenceButton(tableObj) {
  const label = indexLabels[tableObj.id] ?? tableLabel(tableObj.id);
  return '<button type="button" class="reference-button' + (isSoloTable(tableObj) ? ' reference-button-blue' : '') +
    '" id="reference-button-' + h(tableObj.id) +
    '" data-reference="' + h(tableObj.id) + '">' + folioOrnament(tableObj.id, 'mini') +
    '<span class="reference-label"><span>' + h(tableObj.title) + '</span>' +
    '<span class="reference-number">' + h(label) + '</span></span></button>';
}

const navigationIcon = (pathStr) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + pathStr + '"/></svg>';

function referencePaging(indexIdStr, labelStr, pageStr) {
  const index = references.findIndex((table) => table.id === indexIdStr);
  if (index < 0) return undefined;
  const count = references.length;
  const link = (labelStr, tableObj, pathStr) => {
    const label = h(labelStr + ' table, ' + tableObj.title);
    return '<a class="reference-control" data-reference-page href="#' + pageStr + '/' + encodeURIComponent(tableObj.id) +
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
      .map(([title, variant], index) => [title, variant, index === 0 ? tableRoute(tableObj.id, name) : undefined])
  )];
}

function referenceDetails(tableObj, showPaging) {
  const source = tables[tableObj.sourceId] || tableObj;
  return '<section class="reference-detail" id="reference-detail" data-reference="' + h(tableObj.id) +
    '" data-index-reference="' + h(source.id) + '" aria-labelledby="reference-title">' +
    referenceHeader({ title:tableObj.title, tableId:tableObj.id, showPaging }) +
    (tableObj.note ? '<p class="notice">' + h(tableObj.note) + '</p>' : '') + referenceSteps(tableObj) + '</section>';
}

function referenceSteps(tableObj) {
  return '<div class="index-steps">' + tableSteps(tableObj).map(([name, step, anchor]) =>
    referenceStep({ name, step, anchor })).join('') + '</div>';
}

export function referenceHeader({ title, tableId, showPaging = false, sandboxYear }) {
  const indexId = tables[tableId].sourceId || tableId;
  const label = tableLabel(indexId) + (sandboxYear ? ' · Year ' + sandboxYear : '');
  const kickerMarkup = showPaging ? referencePaging(indexId, label, sandboxYear ? 'sandbox' : 'tables') : undefined;
  const back = '<button type="button" class="reference-control reference-back" data-action="back-from-reference" aria-label="Back" title="Back">' +
    navigationIcon('M19 12H5m7-7-7 7 7 7') + '</button>';
  return '<header class="reference-header">' +
    coverMarkup({ title, table:tableId, label, kickerMarkup, headingId:'reference-title', variant:'reference-heading' }) + back + '</header>';
}

const modifierText = {
  knightStatus: '+2 Knight, +4 Landed', fortune: '+5 Knight, +10 Landed', questing: '+2 Knight, +4 Round Table',
  bliss: '+2 Love, +4 mutual Love', plunder: '+1 per selected plunder Trait', carry: 'Carry the plunder bonus'
};

function referenceStep({ name:nameStr, step:stepObj, anchor:anchorStr }) {
  const rows = [...(stepObj.rows || []), ...(stepObj.special || [])];
  const headingAttributes = anchorStr ? ' id="' + h(anchorStr) + '" tabindex="-1"' : '';
  return '<div>' + (nameStr ? '<h3' + headingAttributes + '>' + h(nameStr) + '</h3>' : '') + rollNotes(stepObj) +
    (stepObj.instruction ? '<p>' + h(stepObj.instruction) + '</p>' : '') + stepFollowups(stepObj) +
    (rows.length ? referenceRows(rows) : '') + '</div>';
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

function referenceRows(rowsArr) {
  return '<div class="table-wrap"><table><thead><tr><th scope="col">Roll or choice</th><th scope="col">Result</th></tr></thead><tbody>' +
    rowsArr.map(([label, entry]) => '<tr><td>' + h(label) + '</td><td>' + outcomeMarkup(entry) +
      '</td></tr>').join('') + '</tbody></table></div>';
}
