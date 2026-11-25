import { coverMarkup, escape as h } from './markup.mjs';
import { activePhaseSteps, currentPhaseStep, followingPhaseStep, phaseEntry, phaseProgress, phaseSteps, phaseTables } from '../domain/winter-phase.mjs';
import { phaseRail } from './phase-rail-markup.mjs';

const padded = (number) => String(number).padStart(2,'0');
const stepMotifs = Object.freeze({
  experience: 'lances',
  aging: 'broken',
  economy: 'coins',
  family: 'rings',
  training: 'spurs',
  glory: 'rosette',
  bonuses: 'comet'
});

export function phaseLayout(yearObj, bodyStr, isSummary = false) {
  const current = yearObj && !isSummary ? currentPhaseStep(yearObj).id : '';
  return '<div class="phase-layout">' + phaseRail(yearObj, current, isSummary) +
    '<div class="phase-focus">' + bodyStr + '</div></div>';
}

export function guideStepMarkup(yearObj, stepObj, utilityStr = '') {
  return '<section class="phase-view">' +
    coverMarkup({ title:stepObj.title, page:'events', motif:stepMotifs[stepObj.id], label:'Winter Phase / ' + padded(stepObj.number) }) +
    '<div class="phase-instructions">' + sectionsMarkup(stepObj) + utilityStr + '</div>' +
    phaseEntryForm(yearObj, stepObj) + '</section>';
}

function sectionsMarkup(stepObj) {
  return stepObj.sections.map((section) =>
    (section.title ? '<h3>' + h(section.title) + '</h3>' : '') +
    (section.text ? '<p>' + h(section.text) + '</p>' : '') +
    (section.list ? '<ol class="training-options">' + section.list.map((item) => '<li>' + h(item) + '</li>').join('') + '</ol>' : '') +
    (section.tables ? '<div class="phase-tables">' + section.tables.map((id) => tableMarkup(phaseTables[id])).join('') + '</div>' : '')
  ).join('') + '<p class="phase-source">Player Winter Phase · p. ' + h(stepObj.pages) + '</p>';
}

function tableMarkup(tableObj) {
  return '<div class="table-wrap"><table><caption>' + h(tableObj.title) + '</caption><thead><tr>' +
    tableObj.headings.map((heading) => '<th scope="col">' + h(heading) + '</th>').join('') +
    '</tr></thead><tbody>' + tableObj.rows.map(([first, ...cells]) => '<tr><th scope="row">' + h(first) + '</th>' +
      cells.map((cell) => '<td>' + h(cell) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}

export function phaseEntryForm(yearObj, stepObj) {
  const { note, complete } = phaseEntry(yearObj, stepObj.id);
  const next = followingPhaseStep(stepObj.id);
  const doneLabel = next ? 'Complete & continue' :
    phaseProgress(yearObj) === activePhaseSteps.length - 1 ? 'Complete Winter Phase' : 'Complete & view summary';
  return '<form class="form-stack phase-entry" data-form="phase-entry" data-step="' + stepObj.id + '">' +
    '<label class="field"><span>Step notes <small>Optional</small></span>' +
    '<textarea name="note" rows="3" maxlength="3000">' + h(note) + '</textarea></label>' +
    '<div class="actions compact"><button class="button secondary" name="operation" value="save" type="submit">Save note</button>' +
    '<button class="button" name="operation" value="' + (complete ? 'continue' : 'complete') + '" type="submit">' +
    (complete ? (next ? 'Continue' : 'View summary') : doneLabel) + '</button>' +
    (complete ? '<button class="text-button" name="operation" value="reopen" type="submit">Mark incomplete</button>' : '') +
    '</div></form>';
}

export function phaseSummary(yearObj, eventMarkupStr = '') {
  return coverMarkup({ title:'Winter Phase summary', page:'summary', label:yearObj ? 'Campaign year ' + yearObj.year : '' }) +
    (eventMarkupStr ? '<div class="phase-summary-tools">' + eventMarkupStr + '</div>' : '') +
    '<ol class="phase-summary">' + phaseSteps.map((stepObj) => summaryStepMarkup(yearObj, stepObj)).join('') + '</ol>';
}

function summaryStepMarkup(yearObj, stepObj) {
  const { note, complete } = phaseEntry(yearObj, stepObj.id);
  const canOpen = yearObj && stepObj.id;
  return '<li id="phase-' + (stepObj.id || stepObj.number) + '"><div class="summary-number">' + padded(stepObj.number) +
    '</div><section><div class="summary-step-heading"><h2>' + h(stepObj.title) + '</h2>' +
    (canOpen ? '<span class="caption">' + (complete ? 'Complete' : 'Open') + '</span>' : '') + '</div>' +
    '<div class="phase-instructions">' + sectionsMarkup(stepObj) + '</div>' +
    (note ? '<div class="summary-note"><h3>Your notes</h3><p>' + h(note) + '</p></div>' : '') +
    (canOpen ? '<button type="button" class="text-button" data-phase-step="' + stepObj.id + '">Open step</button>' : '') +
    '</section></li>';
}
