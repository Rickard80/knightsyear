import { includeMarkupIf } from '../../utils/text.mjs';
import { currentPhaseStep, phaseEntry, phaseProgress, phaseSteps, playSteps, RECAP_STEP } from '../../domain/winter-phase.mjs';
import { escape as h, option, switchYearLink } from '../common/markup.mjs';

const padded = (number) => String(number).padStart(2, '0');

export function phaseRail(yearObj) {
  const current = currentPhaseStep(yearObj).id;
  const progress = phaseProgress(yearObj);
  const steps = playSteps.map((step) => {
    const number = includeMarkupIf(step.number, `<span class="mono-label muted">${padded(step.number)}</span>`);
    const complete = includeMarkupIf(phaseEntry(yearObj, step.id).complete, `<span class="rail-check" role="img" aria-label="Complete">✓</span>`);
    return `
      <li>
        <button type="button"${includeMarkupIf(step.id === RECAP_STEP, ' class="bold"')} data-phase-step="${step.id}"${includeMarkupIf(step.id === current, ' aria-current="step"')}>${number}<span>${h(step.short)}</span>${complete}</button>
      </li>`;
  }).join('');
  const jumpOptionsMarkup = playSteps.map(({ id, short }) => option(id, current, short)).join('');
  const jumpMarkup = `
    <label class="phase-jump field">
      <span>Winter Phase step</span>
      <select data-phase-jump>${jumpOptionsMarkup}</select>
    </label>`;
  return `
    <phase-rail role="navigation" aria-label="Winter Phase progress">
      <div class="rail-heading">
        <p class="kicker">Progress</p>
        <p class="progress-count muted text-small">${progress} of ${phaseSteps.length} complete</p>
      </div>
      ${jumpMarkup}
      <ol class="phase-steps">${steps}</ol>
      <div class="center hint">${switchYearLink(yearObj.year, 'Switch year')}</div>
    </phase-rail>`;
}
