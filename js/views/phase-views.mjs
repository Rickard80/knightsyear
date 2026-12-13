import { includeMarkupIf } from '../text.mjs';
import { yearCoverMarkup, switchYearLink, escape as h, option, tableMarkup, hiddenAttribute } from './markup.mjs';
import { currentPhaseStep, followingPhaseStep, phaseEntry, phaseProgress, phaseSteps, phaseTables, playSteps, RECAP_STEP } from '../domain/winter-phase.mjs';
import { hasPendingPhaseRoll } from '../domain/phase-rolls.mjs';
import { phaseActivity } from './phase-roll-views.mjs';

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
  const contentsMarkup = phaseContents(yearObj);
  return `
    <div class="phase-layout">
      ${contentsMarkup}
      <div class="phase-focus reading-width">${bodyStr}</div>
    </div>`;
}

function phaseContents(yearObj) {
  const current = currentPhaseStep(yearObj).id;
  const progress = phaseProgress(yearObj);
  const steps = playSteps.map((step) => {
    const number = includeMarkupIf(step.number, `<span class="mono-label muted">${padded(step.number)}</span>`);
    const complete = includeMarkupIf(phaseEntry(yearObj, step.id).complete, `<span class="rail-check" role="img" aria-label="Complete">✓</span>`);
    return `
      <li>
        <button type="button" ${includeMarkupIf(step.id === RECAP_STEP, ' class="bold"')} data-phase-step="${step.id}"${includeMarkupIf(step.id === current, ' aria-current="step"')}>${number}<span>${h(step.short)}</span>${complete}</button>
      </li>`;
  }).join('');
  const jumpOptionsMarkup = playSteps.map(({ id, short }) => option(id, current, short)).join('');
  const jumpMarkup = `
    <label class="phase-jump field">
      <span>Winter Phase step</span>
      <select data-phase-jump>${jumpOptionsMarkup}</select>
    </label>`;
  return `
    <nav class="phase-rail" aria-label="Winter Phase progress">
      <div class="rail-heading">
        <p class="kicker">Progress</p>
        <p class="progress-count muted text-small">${progress} of ${phaseSteps.length} complete</p>
      </div>
      ${jumpMarkup}
      <ol class="phase-steps">${steps}</ol>
      <div class="center hint">${switchYearLink(yearObj.year, 'Switch year')}</div>
    </nav>`;
}

export function guideStepMarkup(yearObj, stepObj, recordObj = {}) {
  const activity = phaseActivity(recordObj, yearObj, stepObj.id);
  const showInstructions = !activity || stepObj.id === 'economy';
  const hideEntryActions = hasPendingPhaseRoll(recordObj, yearObj, stepObj.id);
  const coverMarkup = yearCoverMarkup({ title:stepObj.title, page:'events', motif:stepMotifs[stepObj.id], year:yearObj.year });
  const instructionsMarkup = includeMarkupIf(showInstructions, () => `<div class="prose-width phase-instructions">${sectionsMarkup(stepObj)}</div>`);
  const entryMarkup = phaseEntryForm(yearObj, stepObj, hideEntryActions);
  return `
    <section class="phase-play">
      ${coverMarkup}
      ${instructionsMarkup}
      ${activity}
      ${entryMarkup}
    </section>`;
}

function sectionsMarkup(stepObj) {
  return stepObj.sections.map((section) => {
    const headingMarkup = includeMarkupIf(section.title, `<h3>${h(section.title)}</h3>`);
    const textMarkup = includeMarkupIf(section.text, `<p>${h(section.text)}</p>`);
    const optionsMarkup = includeMarkupIf(section.list, () => {
      const itemsMarkup = section.list.map((item) => `<li>${h(item)}</li>`).join('');
      return `<ol class="training-options">${itemsMarkup}</ol>`;
    });
    const tablesMarkup = includeMarkupIf(section.tables, () => {
      const tableSectionsMarkup = section.tables.map((id) => tableMarkup(phaseTables[id])).join('');
      return `<div class="phase-tables">${tableSectionsMarkup}</div>`;
    });
    return headingMarkup + textMarkup + optionsMarkup + tablesMarkup;
  }).join('');
}

export function phaseEntryForm(yearObj, stepObj, hideActions = false) {
  const { note, complete } = phaseEntry(yearObj, stepObj.id);
  const isLast = followingPhaseStep(stepObj.id) === RECAP_STEP;
  const isAgingStep = stepObj.id === 'aging';
  const completeLabel = complete ? (isLast ? 'View recap' : 'Continue') : 'Complete &amp; Continue';
  const reopenButtonMarkup = includeMarkupIf(complete, `<button class="text-button" name="operation" value="reopen" type="submit" formnovalidate>Mark incomplete</button>`);
  const notesMarkup = `
    <section class="prose-width phase-instructions phase-notes" data-phase-notes${hiddenAttribute(!note)}>
      <h3>Notes</h3>
      <p contenteditable="plaintext-only" role="textbox" aria-label="Notes" aria-multiline="true" data-phase-note>${h(note)}</p>
    </section>`;
  const actionsMarkup = `
    <form class="actions"${includeMarkupIf(isAgingStep, ' id="phase-entry-aging"')} data-form="phase-entry" data-step="${stepObj.id}"${hiddenAttribute(hideActions)}>
      <button class="button secondary" type="button" data-action="add-phase-note" aria-haspopup="dialog">Add note</button>
      ${reopenButtonMarkup}
      <button class="button" name="operation" value="complete" type="submit">${completeLabel}</button>
    </form>`;
  const noteDialogMarkup = `
    <dialog class="text-start" aria-labelledby="phase-note-title">
      <h2 id="phase-note-title">Add note</h2>
      <form class="stack" data-form="phase-note" data-step="${stepObj.id}">
        <small>Write notes to give extra details to game master.</small>
        <textarea aria-label="Note" name="note" rows="5" maxlength="3000" autofocus></textarea>
        <div class="actions">
          <button class="text-button" type="button" data-action="cancel-phase-note">Cancel</button>
          <button class="button secondary" name="operation" value="save" type="submit">Save</button>
          <button class="button" name="operation" value="complete" type="submit">Complete &amp; Continue</button>
        </div>
      </form>
    </dialog>`;
  return `
    <div data-phase-entry="${stepObj.id}">
      ${notesMarkup}
      ${actionsMarkup}
      ${noteDialogMarkup}
    </div>`;
}

export function phaseReference(yearObj, openStepStr = '') {
  const coverMarkup = yearCoverMarkup({ title:'Reference', page:'reference', year:yearObj?.year });
  const stepsMarkup = phaseSteps.map((step) => referenceStep(yearObj, step, step.id === openStepStr)).join('');
  return `
    <div class="phase-focus reading-width">
      ${coverMarkup}
      <ol class="accordion-list phase-summary">${stepsMarkup}</ol>
    </div>`;
}

function referenceStep(yearObj, stepObj, isOpen) {
  const { complete } = phaseEntry(yearObj, stepObj.id);
  const statusMarkup = includeMarkupIf(yearObj, `<span class="summary-status">${complete ? 'Complete' : 'Open'}</span>`);
  const summaryMarkup = `
    <summary>
      <h2>
        <span class="summary-number">${padded(stepObj.number)}</span>
        <span>${h(stepObj.title)}</span>
        ${statusMarkup}
      </h2>
    </summary>`;
  const instructionsMarkup = sectionsMarkup(stepObj);
  const openButtonMarkup = includeMarkupIf(yearObj, `<button type="button" class="text-button" data-phase-step="${stepObj.id}">Open step</button>`);
  return `
    <li id="phase-${stepObj.id}">
      <details name="winter-phase-steps"${includeMarkupIf(isOpen, ' open')}>
        ${summaryMarkup}
        <div class="summary-step-body">
          <div class="prose-width phase-instructions">${instructionsMarkup}</div>
          ${openButtonMarkup}
        </div>
      </details>
    </li>`;
}
