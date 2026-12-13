import { includeMarkupIf } from '../../utils/text.mjs';
import { escape as h, option, yearCoverMarkup, checkedAttribute } from './markup.mjs';
import { phaseProgress, phaseSteps } from '../../domain/winter-phase.mjs';
import { knightForm } from './knight-fields.mjs';

export function setupView(recordObj, pageStr = 'play') {
  const isKnightSheet = pageStr === 'knight';
  const title = isKnightSheet ? 'Knight Sheet' : recordObj.knight ? 'Open a Campaign Year' : 'Winter Phase';
  const coverMarkup = yearCoverMarkup({ title, page:pageStr });
  const formMarkup = recordObj.knight ? yearForm(recordObj) : knightForm();
  return `
    <campaign-setup>
      ${coverMarkup}
      <setup-panel>${formMarkup}</setup-panel>
    </campaign-setup>`;
}

function yearForm(recordObj) {
  const years = Object.values(recordObj.years).sort((first, second) => second.year - first.year);
  const suggestedYear = years.length && years[0].year < 9999 ? years[0].year + 1 : '';
  const previousYearsMarkup = includeMarkupIf(years.length, () => previousYearsField(years));
  const modes = [
    ['yearly','I attended','Yearly Event'],
    ['missed','I missed the year','Summer Solo, then Yearly Event']
  ];
  const attendanceOptions = modes.map(([idStr, labelStr, hintStr], index) => `
    <label class="option">
      <input type="radio" name="mode" value="${idStr}"${checkedAttribute(index === 0)}>
      <span class="option-text">${h(labelStr)}<small>${h(hintStr)}</small></span>
    </label>`).join('');

  return `
    <form data-form="begin-year" class="stack">
      ${previousYearsMarkup}
      <div>
        <label class="field">
          <span>Campaign year</span>
          <input id="campaign-year" type="text" name="year" inputmode="numeric" pattern="0*[1-9][0-9]*"
            maxlength="4" placeholder="485" value="${suggestedYear}" aria-describedby="campaign-year-warning" required>
        </label>
        <p class="error hint" id="campaign-year-warning" role="status"></p>
      </div>
      <fieldset>
        <legend>Were you part of the year’s adventures?</legend>
        <div class="radio-pair">${attendanceOptions}</div>
      </fieldset>
      <p class="error" data-form-error role="alert" hidden></p>
      <button class="button wide" type="submit">Open the year</button>
    </form>`;
}

function previousYearsField(yearsArr) {
  const optionsMarkup = yearsArr.map((year) => {
    const status = phaseProgress(year) === phaseSteps.length ? 'Complete' : 'In progress';
    return option(String(year.year), '', `${year.year} · ${status}`);
  }).join('');
  return `
    <label class="field">
      <span>Previous years</span>
      <select id="saved-years">
        ${option('', '', 'Choose a year')}
        ${optionsMarkup}
      </select>
    </label>`;
}
