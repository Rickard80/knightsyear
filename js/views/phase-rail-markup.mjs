import { escape as h } from './markup.mjs';
import { activePhaseSteps, phaseEntry, phaseProgress } from '../domain/winter-phase.mjs';

const padded = (number) => String(number).padStart(2, '0');

export function phaseRail(yearObj, currentStr, isSummary) {
  const links = activePhaseSteps.map((step) => {
    const complete = phaseEntry(yearObj, step.id).complete;
    const inner = '<span class="rail-number">' + padded(step.number) + '</span><span>' +
      h(step.short) + '</span>' + (complete ? '<span class="rail-check" aria-label="Complete">✓</span>' : '');
    return '<li>' + (yearObj ?
      '<button type="button" data-phase-step="' + step.id + '"' + (step.id === currentStr ? ' aria-current="step"' : '') + '>' + inner + '</button>' :
      '<a href="#summary/' + step.id + '">' + inner + '</a>') + '</li>';
  }).join('');
  return '<phase-rail class="phase-rail"><aside><nav aria-label="Winter Phase steps"><div class="rail-heading">' +
    '<p class="kicker">Winter Phase</p>' +
    (yearObj ? '<p class="rail-progress">' + phaseProgress(yearObj) + ' of ' + activePhaseSteps.length + ' complete</p>' : '') +
    '</div><ol class="phase-steps">' + links + '</ol>' +
    '<div class="rail-actions">' + (isSummary ? '' : '<a href="#summary">Full summary</a>') +
    (yearObj ? '<a href="#play/new">Switch year</a>' : '') + '</div></nav></aside></phase-rail>';
}
