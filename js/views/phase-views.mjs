import { yearCoverMarkup, switchYearLink, escape as h } from './markup.mjs';
import { currentPhaseStep, followingPhaseStep, phaseEntry, phaseProgress, phaseSteps, phaseTables, playSteps, RECAP_STEP } from '../domain/winter-phase.mjs';

const padded = (number) => String(number).padStart(2,'0');
const stepMotifs = Object.freeze({
  experience: 'lances',
  aging: 'broken',
  household: 'hounds',
  economy: 'coins',
  family: 'rings',
  training: 'spurs',
  glory: 'rosette',
  bonuses: 'comet'
});

export function phaseLayout(yearObj, bodyStr) {
  return '<div class="phase-layout">' + phaseContents(yearObj) + '<div class="phase-focus">' + bodyStr + '</div></div>';
}

function phaseContents(yearObj) {
  const current = currentPhaseStep(yearObj).id;
  const progress = phaseProgress(yearObj);
  const steps = playSteps.map((step) => {
    const number = step.number ? '<span class="rail-number">' + padded(step.number) + '</span>' : '';
    const complete = phaseEntry(yearObj, step.id).complete ? '<span class="rail-check" role="img" aria-label="Complete">✓</span>' : '';
    return '<li><button type="button" '+ (step.id === RECAP_STEP ? ' class="bold"' : '') +' data-phase-step="' + step.id + '"' + (step.id === current ? ' aria-current="step"' : '') + '>' +
      number + '<span>' + h(step.short) + '</span>' + complete + '</button></li>';
  }).join('');
  return '<nav class="phase-rail" aria-label="Winter Phase progress"><div class="rail-heading">' +
    '<p class="kicker">Progress</p><p class="caption">' + progress + ' of ' + phaseSteps.length + ' complete</p></div>' +
    '<ol class="phase-steps">' + steps +
    '<small class="center">' + switchYearLink(yearObj.year, 'Switch year') + '</small>'
    +'</nav>';
}

export function guideStepMarkup(yearObj, stepObj, utilityStr = '') {
  return '<section class="phase-view">' +
    yearCoverMarkup({ title:stepObj.title, page:'events', motif:stepMotifs[stepObj.id], year:yearObj.year }) +
    '<div class="phase-instructions">' + sectionsMarkup(stepObj) + utilityStr + '</div>' +
    phaseEntryForm(yearObj, stepObj) + '</section>';
}

function sectionsMarkup(stepObj) {
  return stepObj.sections.map((section) =>
    (section.title ? '<h3>' + h(section.title) + '</h3>' : '') +
    (section.text ? '<p>' + h(section.text) + '</p>' : '') +
    (section.list ? '<ol class="training-options">' + section.list.map((item) => '<li>' + h(item) + '</li>').join('') + '</ol>' : '') +
    (section.tables ? '<div class="phase-tables">' + section.tables.map((id) => tableMarkup(phaseTables[id])).join('') + '</div>' : '')
  ).join('');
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
  const isLast = next === RECAP_STEP;
  const doneLabel = isLast ?
    (phaseProgress(yearObj) === phaseSteps.length - 1 ? 'Complete Winter Phase' : 'Complete & view recap') : 'Complete & continue';
  return '<form class="form-stack phase-entry" data-form="phase-entry" data-step="' + stepObj.id + '">' +
    '<label class="field"><span>Step notes <small>Optional</small></span>' +
    '<textarea name="note" rows="3" maxlength="3000">' + h(note) + '</textarea></label>' +
    '<div class="actions compact"><button class="button secondary" name="operation" value="save" type="submit">Save note</button>' +
    '<button class="button" name="operation" value="' + (complete ? 'continue' : 'complete') + '" type="submit">' +
    (complete ? (isLast ? 'View recap' : 'Continue') : doneLabel) + '</button>' +
    (complete ? '<button class="text-button" name="operation" value="reopen" type="submit">Mark incomplete</button>' : '') +
    '</div></form>';
}

export function phaseReference(yearObj, openStepStr = '') {
  return '<div class="phase-focus">' + yearCoverMarkup({ title:'Reference', page:'reference', year:yearObj?.year }) +
    '<ol class="accordion-list phase-summary">' + phaseSteps.map((step) => referenceStep(yearObj, step, step.id === openStepStr)).join('') + '</ol></div>';
}

function referenceStep(yearObj, stepObj, isOpen) {
  const { complete } = phaseEntry(yearObj, stepObj.id);
  return '<li id="phase-' + stepObj.id + '"><details name="winter-phase-steps"' + (isOpen ? ' open' : '') +
    '><summary><h2><span class="summary-number">' + padded(stepObj.number) + '</span><span>' + h(stepObj.title) + '</span>' +
    (yearObj ? '<span class="summary-status">' + (complete ? 'Complete' : 'Open') + '</span>' : '') + '</h2></summary>' +
    '<div class="summary-step-body">' +
    '<div class="phase-instructions">' + sectionsMarkup(stepObj) + '</div>' +
    (yearObj ? '<button type="button" class="text-button" data-phase-step="' + stepObj.id + '">Open step</button>' : '') +
    '</div></details></li>';
}
