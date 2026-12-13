import { includeMarkupIf } from '../../utils/text.mjs';
import { yearCoverMarkup, escape as h, hiddenAttribute } from '../common/markup.mjs';
import { followingPhaseStep, phaseEntry, RECAP_STEP } from '../../domain/winter-phase.mjs';
import { hasPendingPhaseRoll } from '../../domain/phase-rolls.mjs';
import { phaseInstructions } from '../common/phase-instructions.mjs';
import { setupView } from '../common/setup-view.mjs';
import { phasePlay } from './phase-play.mjs';
import { phaseRail } from './phase-rail.mjs';
import { phaseActivity } from './phase-roll-views.mjs';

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

export function playSetup(recordObj) {
  return `<play-view>${setupView(recordObj)}</play-view>`;
}

export function phaseLayout(yearObj, bodyStr) {
  const railMarkup = phaseRail(yearObj);
  return `
    <play-view data-phase-layout>
      ${railMarkup}
      <phase-content class="reading-width">${bodyStr}</phase-content>
    </play-view>`;
}

export function guideStepMarkup(yearObj, stepObj, recordObj = {}) {
  const activity = phaseActivity(recordObj, yearObj, stepObj.id);
  const showInstructions = !activity || stepObj.id === 'economy';
  const hideEntryActions = hasPendingPhaseRoll(recordObj, yearObj, stepObj.id);
  const coverMarkup = yearCoverMarkup({ title:stepObj.title, page:'events', motif:stepMotifs[stepObj.id], year:yearObj.year });
  const instructionsMarkup = includeMarkupIf(showInstructions, () => phaseInstructions(stepObj));
  const entryMarkup = phaseEntryForm(yearObj, stepObj, hideEntryActions);
  return phasePlay(coverMarkup, instructionsMarkup + activity + entryMarkup);
}

export function phaseEntryForm(yearObj, stepObj, hideActions = false) {
  const { note, complete } = phaseEntry(yearObj, stepObj.id);
  const isLast = followingPhaseStep(stepObj.id) === RECAP_STEP;
  const isAgingStep = stepObj.id === 'aging';
  const completeLabel = complete ? (isLast ? 'View recap' : 'Continue') : 'Complete &amp; Continue';
  const reopenButtonMarkup = includeMarkupIf(complete,
    `<button class="text-button" name="operation" value="reopen" type="submit" formnovalidate>Mark incomplete</button>`);
  const notesMarkup = `
    <phase-notes class="prose-width" data-phase-notes${hiddenAttribute(!note)}>
      <h3>Notes</h3>
      <p contenteditable="plaintext-only" role="textbox" aria-label="Notes" aria-multiline="true" data-phase-note>${h(note)}</p>
    </phase-notes>`;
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
    <phase-entry data-phase-entry="${stepObj.id}">
      ${notesMarkup}
      ${actionsMarkup}
      ${noteDialogMarkup}
    </phase-entry>`;
}
