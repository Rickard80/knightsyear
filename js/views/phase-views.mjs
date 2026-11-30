import { yearCoverMarkup, switchYearLink, escape as h, option } from './markup.mjs';
import { currentPhaseStep, followingPhaseStep, phaseEntry, phaseProgress, phaseSteps, phaseTables, playSteps, RECAP_STEP } from '../domain/winter-phase.mjs';
import { hasPendingPhaseRoll } from '../domain/phase-rolls.mjs';
import { isHouseholdEditing, phaseActivity } from './phase-roll-views.mjs';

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
  const jump = '<label class="phase-jump field"><span>Winter Phase step</span><select data-phase-jump>' +
    playSteps.map(({ id, short }) => option(id, current, short)).join('') + '</select></label>';
  return '<nav class="phase-rail" aria-label="Winter Phase progress"><div class="rail-heading">' +
    '<p class="kicker">Progress</p><p class="caption">' + progress + ' of ' + phaseSteps.length + ' complete</p></div>' +
    jump + '<ol class="phase-steps">' + steps + '</ol>' +
    '<div class="center hint">' + switchYearLink(yearObj.year, 'Switch year') + '</div>'
    +'</nav>';
}

export function guideStepMarkup(yearObj, stepObj, recordObj = {}) {
  const activity = phaseActivity(recordObj, yearObj, stepObj.id);
  const showInstructions = !activity || stepObj.id === 'economy';
  const hideEntryActions = stepObj.id === 'household' ? isHouseholdEditing(recordObj, yearObj)
    : hasPendingPhaseRoll(recordObj, yearObj, stepObj.id);
  return '<section class="phase-view phase-play">' +
    yearCoverMarkup({ title:stepObj.title, page:'events', motif:stepMotifs[stepObj.id], year:yearObj.year }) +
    (showInstructions ? '<div class="phase-instructions">' + sectionsMarkup(stepObj) + '</div>' : '') +
    activity +
    phaseEntryForm(yearObj, stepObj, hideEntryActions) + '</section>';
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

export function phaseEntryForm(yearObj, stepObj, hideActions = false) {
  const { note, complete } = phaseEntry(yearObj, stepObj.id);
  const isLast = followingPhaseStep(stepObj.id) === RECAP_STEP;
  return '<div class="phase-entry" data-phase-entry="' + stepObj.id + '">' +
    '<section class="phase-notes" data-phase-notes' + (note ? '' : ' hidden') + '><h2>Notes</h2>' +
    '<p contenteditable="plaintext-only" role="textbox" aria-label="Notes" aria-multiline="true" data-phase-note>' + h(note) + '</p></section>' +
    '<form class="actions compact"' + (stepObj.id === 'household' ? ' id="phase-entry-household"' : '') +
    ' data-form="phase-entry" data-step="' + stepObj.id + '"' + (hideActions ? ' hidden' : '') + '>' +
    '<button class="button secondary" type="button" data-action="add-phase-note" aria-haspopup="dialog">Add note</button>' +
    (complete ? '<button class="text-button" name="operation" value="reopen" type="submit">Mark incomplete</button>' : '') +
    '<button class="button" name="operation" value="complete" type="submit">' +
    (complete ? (isLast ? 'View recap' : 'Continue') : 'Complete &amp; Continue') + '</button></form>' +
    '<dialog class="phase-note-dialog" aria-labelledby="phase-note-title"><h2 id="phase-note-title">Add note</h2>' +
    '<form class="form-stack" data-form="phase-note" data-step="' + stepObj.id + '">' +
    '<small>Write notes to give extra details to game master.</small>' +
    '<textarea aria-label="Note" name="note" rows="5" maxlength="3000" autofocus></textarea>' +
    '<div class="actions compact"><button class="text-button" type="button" data-action="cancel-phase-note">Cancel</button>' +
    '<button class="button secondary" name="operation" value="save" type="submit">Save</button>' +
    '<button class="button" name="operation" value="complete" type="submit">Complete &amp; Continue</button></div>' +
    '</form></dialog></div>';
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
