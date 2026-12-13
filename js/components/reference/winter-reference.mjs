import { includeMarkupIf } from '../../utils/text.mjs';
import { phaseEntry, phaseSteps } from '../../domain/winter-phase.mjs';
import { escape as h, openAttribute, yearCoverMarkup } from '../common/markup.mjs';
import { phaseInstructions } from '../common/phase-instructions.mjs';

export function phaseReference(yearObj, openStepStr = '') {
  const coverMarkup = yearCoverMarkup({ title:'Reference', page:'reference', year:yearObj?.year });
  const stepsMarkup = phaseSteps.map((step) => referenceStep(yearObj, step, step.id === openStepStr)).join('');
  return `
    <winter-reference class="reading-width">
      ${coverMarkup}
      <ol class="accordion-list phase-summary">${stepsMarkup}</ol>
    </winter-reference>`;
}

function referenceStep(yearObj, stepObj, isOpen) {
  const { complete } = phaseEntry(yearObj, stepObj.id);
  const statusMarkup = includeMarkupIf(yearObj, `<span class="summary-status">${complete ? 'Complete' : 'Open'}</span>`);
  const summaryMarkup = `
    <summary>
      <h2>
        <span class="summary-number">${String(stepObj.number).padStart(2, '0')}</span>
        <span>${h(stepObj.title)}</span>
        ${statusMarkup}
      </h2>
    </summary>`;
  const instructionsMarkup = phaseInstructions(stepObj);
  const openButtonMarkup = includeMarkupIf(yearObj, `<button type="button" class="text-button" data-phase-step="${stepObj.id}">Open step</button>`);
  return `
    <li id="phase-${stepObj.id}">
      <details name="winter-phase-steps"${openAttribute(isOpen)}>
        ${summaryMarkup}
        <reference-step-panel>
          ${instructionsMarkup}
          ${openButtonMarkup}
        </reference-step-panel>
      </details>
    </li>`;
}
