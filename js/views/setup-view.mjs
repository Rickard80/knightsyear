import { coverMarkup, escape as h, numberField, option } from './markup.mjs';
import { activePhaseSteps, phaseProgress } from '../domain/winter-phase.mjs';
import { knightForm } from './knight-fields.mjs';

export function setupView(recordObj, pageStr = 'play') {
  const isKnightSheet = pageStr === 'knight';
  const title = isKnightSheet ? 'Knight Sheet' : recordObj.knight ? 'Open a campaign year' : 'Winter Phase';
  return '<div class="home-spread">' + coverMarkup({ title, page:pageStr, variant:'setup-cover' }) +
    '<section class="setup">' + (recordObj.knight ? yearForm(recordObj) : knightForm()) + '</section></div>';
}

function yearForm(recordObj) {
  const years = Object.values(recordObj.years).sort((first, second) => second.year - first.year);
  const modes = [
    ['yearly','I attended','Yearly Event'],
    ['missed','I missed the year','Summer Solo, then Yearly Event']
  ];
  return '<form data-form="begin-year" class="form-stack">' +
    numberField('Campaign year', 'year', '', 'min="1" max="9999" placeholder="485" required') +
    '<fieldset><legend>Were you part of the year’s adventures?</legend><div class="radio-pair attendance-options">' +
    modes.map(([id, label, hint], index) => '<label class="option"><input type="radio" name="mode" value="' + id + '"' + (index === 0 ? ' checked' : '') +
      '><span class="option-text">' + h(label) + '<small>' + h(hint) + '</small></span></label>').join('') +
    '</div></fieldset><p class="error" data-form-error role="alert" hidden></p><button class="button wide" type="submit">Open the year</button></form>' +
    (years.length ? '<div class="actions"><label class="field"><span>Saved years</span><select id="saved-years">' + option('', '', 'Choose a year') +
      years.map((year) => option(String(year.year), '', year.year + (phaseProgress(year) === activePhaseSteps.length ? ' · Complete' : ' · In progress'))).join('') + '</select></label></div>' : '');
}
