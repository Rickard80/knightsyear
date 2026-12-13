import { includeMarkupIf } from '../../utils/text.mjs';
import { MARRIAGE_STATUS, MAX_SCORE_BEFORE_INCREASE, PHASE_ROLL, REGULAR_AGING_AGE, ROLL_FIELD_CHECKED } from '../../domain/campaign-options.mjs';
import { describeEffect, totals, yearRecords } from '../../domain/playbook.mjs';
import { NO_TRAINING_RESULT } from '../../domain/tables.mjs';
import { ageInYear, agingChanges, extraAgingRolls, visibleAge } from '../../domain/phase-changes.mjs';
import { householdSkills } from '../../domain/household-skills.mjs';
import { activeExperienceChecks, canRollExperience, householdFields, isPhaseRollPending, phaseRollResults,
  PREGNANCY_STATUS, rollFields, spousePregnancyStatus, survivingHousehold } from '../../domain/phase-rolls.mjs';
import { phaseTables } from '../../domain/winter-phase.mjs';
import { addHouseholdButton, householdList, householdSkillEditor } from '../common/household-markup.mjs';
import { birthYearAttributes, checkbox, disabledAttribute, escape as h, hiddenAttribute, numberField, openAttribute,
  selectField, tableMarkup } from '../common/markup.mjs';

const scoreRange = `min="0" max="${MAX_SCORE_BEFORE_INCREASE}" step="1"`;

export function phaseActivity(recordObj, yearObj, stepStr) {
  switch (stepStr) {
    case PHASE_ROLL.Experience: return experienceForm(recordObj, yearObj);
    case PHASE_ROLL.Aging: return agingForm(recordObj, yearObj);
    case PHASE_ROLL.Household: return householdActivity(recordObj, yearObj);
    case 'family': return familyActivity(recordObj, yearObj);
    case 'economy': return economyMarkup(recordObj, yearObj);
    default: return '';
  }
}

function experienceForm(recordObj, yearObj) {
  const notice = noMarksNotice(yearObj);
  const checks = activeExperienceChecks(recordObj, yearObj);
  if (!checks.length) {
    return notice || `
      <p class="prose-width text-start">
        No experience checks recorded for this year. Mark a check on the <a href="#knight">Knight Sheet</a> to add one.
      </p>`;
  }
  const fields = rollFields(recordObj, yearObj, PHASE_ROLL.Experience);
  const isPending = checks.some(({ result }) => !result);
  const rows = checks.map(({ id, name, kind, beneficiary, sources, result }) => {
    const label = beneficiary ? beneficiary + ' · ' + name : name;
    return `
      <label class="phase-score-row">
        <span><strong>${h(label)}</strong><small>${h([kind, ...new Set(sources)].join(' · '))}</small></span>
        <input type="number" name="${h(id)}" aria-label="Current score for ${h(label)}" ${scoreRange} value="${h(fields[id])}" data-experience-score${disabledAttribute(Boolean(result))}>
      </label>`;
  }).join('');
  const checksMarkup = accordion('Checks · ' + checks.length, `<div class="phase-score-list">${rows}</div>`, '', isPending);
  const fieldsMarkup = `<p>Enter current scores for the checks you want to roll. A roll over the score or a natural 20 raises it by 1.</p>${checksMarkup}`;
  return notice + rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Experience, action:'Roll experience', hideButton:!canRollExperience(recordObj, yearObj),
    fields:fieldsMarkup
  });
}

function noMarksNotice(yearObj) {
  for (const [groupIndex, group] of yearObj.groups.entries()) {
    const chapterIndex = group.chapters.findIndex((chapter) =>
      chapter.id === '39' && !chapter.context.beneficiary && chapter.resolved?.text === NO_TRAINING_RESULT);
    if (chapterIndex < 0) continue;
    return `
      <p class="notice stack prose-width text-start">
        The knight receives no marks this year.
        <button class="text-button" type="button" data-group="${groupIndex}" data-chapter="${chapterIndex}">Bad Fortune · ${h(NO_TRAINING_RESULT)}</button>
      </p>`;
  }
  return '';
}

function agingForm(recordObj, yearObj) {
  const age = ageInYear(recordObj.knight?.birthYear, yearObj.year);
  if (age === undefined) {
    const birthFieldMarkup = numberField({
      label:'Birth year', name:'birth', attributes:birthYearAttributes({ year:yearObj.year, isRequired:true })
    });
    return `
      <form class="stack prose-width text-start" data-form="aging-birth-year">
        <phase-instructions class="prose-width">
          <p>${h(knightAgeText(age))}</p>
        </phase-instructions>
        <div class="aging-birth-row">
          ${birthFieldMarkup}
          <button class="button" type="submit">Update</button>
        </div>
      </form>`;
  }
  const hasResult = phaseRollResults(recordObj, yearObj, PHASE_ROLL.Aging).length > 0;
  const extraRollCount = extraAgingRolls(yearObj).length;
  const instructionsMarkup = includeMarkupIf(!hasResult || extraRollCount > 0, () => `
      <phase-instructions class="prose-width">
        <p>${h(knightAgeText(age, extraRollCount))}</p>
      </phase-instructions>`);
  const rollMarkup = rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Aging, action:'Roll aging',
    hideButton:!isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Aging),
    fields:instructionsMarkup
  });
  const scoresMarkup = agingScoreFields(recordObj, yearObj);
  return `${rollMarkup}<roll-result class="prose-width text-start" data-aging-scores>${scoresMarkup}</roll-result>`;
}

function knightAgeText(age, extraRollCount = 0) {
  if (age === undefined) return 'Enter your knight’s birth year.';
  const showAge = visibleAge(age) !== undefined;
  if (extraRollCount) return includeMarkupIf(showAge, `The knight’s age is ${age}. `) +
    'Events added ' + extraRollCount + ' extra aging ' + (extraRollCount === 1 ? 'roll.' : 'rolls.');
  if (!showAge) return 'Roll for aging. Attributes might be reduced.';
  return `The knight’s age is ${age}${age < REGULAR_AGING_AGE ? ' · No aging roll is needed.' : ', and attributes might be reduced.'}`;
}

export function agingScoreFields(recordObj, yearObj) {
  const changes = agingChanges(recordObj, yearObj);
  if (!changes.length || !recordObj.knight) return '';
  const scores = totals(recordObj).abilities;
  const losses = new Map();
  for (const { label, amount } of changes) losses.set(label, (losses.get(label) || 0) - amount);
  const rows = [...losses].map(([label, loss]) => {
    const after = scores[label];
    if (after === undefined) {
      return `
        <label class="phase-score-row">
          <strong>${h(label)} before aging</strong>
          <input type="number" name="${h(label)}" ${scoreRange} form="phase-entry-aging" required>
        </label>`;
    }
    return `
      <div class="phase-score-row">
        <strong>${h(label)}</strong>
        <span>${h(after + loss)} → ${h(after)}</span>
      </div>`;
  }).join('');
  return `<h3>Affected attributes</h3><div>${rows}</div>`;
}

function householdActivity(recordObj, yearObj) {
  const membersMarkup = householdList(recordObj, yearObj);
  const fieldsMarkup = `
    <p>Add your household members and employees, then roll for their survival. Enter spouse details here when married.</p>
    <div class="stack" data-household-list>${membersMarkup}</div>`;
  const roster = rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Household, action:'Roll survival',
    hideButton:!isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Household),
    secondaryAction:addHouseholdButton,
    fields:fieldsMarkup
  });
  const advancement = `<div class="stack prose-width text-start" data-household-advancement>${householdAdvancement(recordObj, yearObj)}</div>`;
  const rosterMarkup = phaseAccordionSection('Roster', roster, true);
  const advancementMarkup = phaseAccordionSection('Advancement', advancement);
  return `
    <household-editor>
      <ul class="accordion-list household-workflow prose-width text-start">
        ${rosterMarkup}
        ${advancementMarkup}
      </ul>
    </household-editor>`;
}

function familyActivity(recordObj, yearObj) {
  const marriage = rollFields(recordObj, yearObj, PHASE_ROLL.Marriage);
  const affair = affairSection(recordObj, yearObj);
  const affairSectionMarkup = includeMarkupIf(affair, `<ul class="accordion-list family-sections">${affair}</ul>`);
  const rollLabelStr = marriageRollLabel(marriage.status);
  const marriageMarkup = marriageForm(recordObj, yearObj, marriage);
  const rollButtonMarkup = marriageRollButton(recordObj, yearObj, rollLabelStr);

  return `
    <family-rolls>
      <p>Ask the GM about this year’s family event.</p>
      ${marriageMarkup}
      <div class="actions align-stretch">
        ${rollButtonMarkup}
      </div>
      ${affairSectionMarkup}
    </family-rolls>`;
}

function phaseAccordionSection(titleStr, bodyStr, isOpen = false) {
  return `
    <li>
      <details${openAttribute(isOpen)}>
        <summary><h2>${h(titleStr)}</h2></summary>
        <accordion-panel>${bodyStr}</accordion-panel>
      </details>
    </li>`;
}

function affairSection(recordObj, yearObj) {
  const [result] = phaseRollResults(recordObj, yearObj, PHASE_ROLL.Affair);
  if (result?.ended) return `<li><div data-roll-output>${rollOutput(recordObj, yearObj, PHASE_ROLL.Affair)}</div></li>`;
  if (!result && !isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Affair)) return '';
  return phaseAccordionSection('Affair', rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Affair, action:'Roll Affair', disableButton:!!result,
    fields:tableMarkup(phaseTables.affair)
  }));
}

export function marriageRollLabel(statusStr) {
  return statusStr === MARRIAGE_STATUS.Married ? 'Roll pregnancy' : 'Roll Courtesy';
}

export function marriageFieldsetDisabled({ status:statusStr, forStatus:fieldsetStatusStr, isAvailable = true }) {
  return statusStr !== fieldsetStatusStr || !isAvailable;
}

export function marriageVisibility(statusStr, hasResult) {
  const isMarried = statusStr === MARRIAGE_STATUS.Married;
  return { hideNotice:!isMarried, hideControls:hasResult, hideHelp:isMarried || hasResult };
}

function marriageRollButton(recordObj, yearObj, labelStr) {
  const pending = isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Marriage);
  return `<button class="button" type="submit" id="roll-marriage" form="family-marriage"${disabledAttribute(!pending)}>${h(labelStr)}</button>`;
}

function marriageForm(recordObj, yearObj, fieldsObj) {
  const status = fieldsObj.status === MARRIAGE_STATUS.Married ? MARRIAGE_STATUS.Married : MARRIAGE_STATUS.Unwed;
  const hasResult = phaseRollResults(recordObj, yearObj, PHASE_ROLL.Marriage).length > 0;
  const { hideNotice, hideControls, hideHelp } = marriageVisibility(status, hasResult);
  const pregnancyStatus = spousePregnancyStatus(recordObj, yearObj);
  const spouseDeceased = pregnancyStatus === PREGNANCY_STATUS.Deceased;
  const canGiveBirth = pregnancyStatus === PREGNANCY_STATUS.Available;
  const notice = spouseDeceased ? 'Your spouse is deceased.' : 'There is no pregnancy roll for your spouse.';
  const statusField = selectField({
    label:'Marital status', name:'status', options:Object.values(MARRIAGE_STATUS).map((statusStr) => [statusStr]),
    selected:status, isRequired:true
  });
  const courtesyField = numberField({
    label:'Courtesy score', name:'courtesy', value:fieldsObj.courtesy, attributes:`${scoreRange} required`
  });
  const birthField = numberField({
    label:spouseBirthLabel(fieldsObj.spouseBirth, yearObj.year), name:'spouseBirth', value:fieldsObj.spouseBirth,
    attributes:`${birthYearAttributes({ year:yearObj.year, isRequired:true })}${disabledAttribute(spouseDeceased)}`
  });
  const courtesyDisabled = marriageFieldsetDisabled({ status, forStatus:MARRIAGE_STATUS.Unwed });
  const spouseBirthDisabled = marriageFieldsetDisabled({ status, forStatus:MARRIAGE_STATUS.Married });
  const pregnancyOptionsDisabled = marriageFieldsetDisabled({ status, forStatus:MARRIAGE_STATUS.Married, isAvailable:canGiveBirth });
  const pregnancyNotice = includeMarkupIf(!canGiveBirth, `<p data-marriage-notice${hiddenAttribute(hideNotice)}>${h(notice)}</p>`);
  const controls = `
    ${pregnancyNotice}
    <marriage-controls class="stack" data-marriage-controls${hiddenAttribute(hideControls)}>
      <div class="family-marriage-row">
        ${statusField}
        <fieldset data-marriage-fields="${MARRIAGE_STATUS.Unwed}"${disabledAttribute(courtesyDisabled)}>
          ${courtesyField}
        </fieldset>
        <fieldset data-marriage-fields="${MARRIAGE_STATUS.Married}"${disabledAttribute(spouseBirthDisabled)}>
          ${birthField}
        </fieldset>
      </div>
      <fieldset class="family-marriage-checks wrap" data-marriage-fields="${MARRIAGE_STATUS.Married}"${includeMarkupIf(!canGiveBirth, ' data-pregnancy-unavailable')}${disabledAttribute(pregnancyOptionsDisabled)}>
        ${checkbox('Gave birth last year', 'birthLastYear', fieldsObj.birthLastYear === ROLL_FIELD_CHECKED)}
        ${checkbox('Would be the first child', 'firstChild', fieldsObj.firstChild === ROLL_FIELD_CHECKED)}
      </fieldset>
    </marriage-controls>
    <div data-marriage-help${hiddenAttribute(hideHelp)}>
      <p>On success, tell the GM.</p>
      <p>On failure, may marry a commoner for 10 Glory and a £1d6 dowry.</p>
    </div>`;
  return rollForm({ record:recordObj, year:yearObj, group:PHASE_ROLL.Marriage, formId:'family-marriage', fields:controls });
}

export function spouseBirthLabel(birthYear, year) {
  return birthYearLabel('Spouse’s birth year', visibleAge(ageInYear(birthYear, year)));
}

export function agingBirthLabel(birthYear, year) {
  const age = ageInYear(birthYear, year);
  return birthYearLabel('Birth year', age < 200 ? age : undefined);
}

function birthYearLabel(labelStr, age) {
  if (age === undefined) return labelStr;
  return `${labelStr} (${age} ${age === 1 ? 'year' : 'years'} old)`;
}

export function householdAdvancement(recordObj, yearObj) {
  const awaitingSurvival = isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Household);
  const people = survivingHousehold(recordObj, yearObj);
  if (awaitingSurvival || !people.length) {
    const noticeMarkup = awaitingSurvival ? `<p class="muted text-small">Roll survival to advance the survivors’ skills.</p>`
      : `<p class="muted text-small">No household members are eligible for advancement.</p>`;
    return noticeMarkup + rollOutput(recordObj, yearObj, PHASE_ROLL.Advancement);
  }
  const fields = householdFields(recordObj, yearObj);
  const rolled = new Set(phaseRollResults(recordObj, yearObj, PHASE_ROLL.Advancement).map(({ id }) => id));
  const rowsMarkup = people.map(({ id, name }) => {
    const skills = householdSkills(fields, id).filter(({ fieldPrefix }) => !rolled.has(fieldPrefix));
    const editorMarkup = householdSkillEditor(skills, { label:name || 'Spouse', isRequired:true });
    return `<div data-person="${h(id)}">${editorMarkup}</div>`;
  }).join('');
  const fieldsMarkup = `
    <p>Add key skills or Passions for the surviving members. Scores below 15 improve automatically. Scores of 15–19 improve on a 6 on 1d6. Scores of 20 or more improve on a 20 on 1d20.</p>
    <div class="stack">${rowsMarkup}</div>`;
  return rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Advancement, action:'Roll advancement',
    hideButton:!isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Advancement),
    fields:fieldsMarkup
  });
}

export function rollOutput(recordObj, yearObj, groupStr) {
  const results = phaseRollResults(recordObj, yearObj, groupStr);
  if (!results.length) return '';
  const resultsMarkup = results.map(({ name, title, detail, tone }) =>
    `
      <li data-tone="${h(tone)}">
        <strong>${h(name ? name + ' · ' + title : title)}</strong>
        <small>${h(detail)}</small>
      </li>`
  ).join('');
  return `<ul class="phase-results">${resultsMarkup}</ul>`;
}

function economyMarkup(recordObj, yearObj) {
  const current = economicChanges(recordObj, yearObj);
  const cash = new Map();
  for (const { kind, amount, unit } of current) {
    if (kind === 'Money' && Number.isFinite(amount)) cash.set(unit, (cash.get(unit) || 0) + amount);
  }
  const net = [...cash].map(([unit, amount]) => {
    const value = unit === 'd' ? Math.abs(amount) + 'd' : '£' + Math.abs(amount);
    const sign = amount < 0 ? '−' : includeMarkupIf(amount > 0, '+');
    return sign + value;
  });
  const netCashMarkup = includeMarkupIf(net.length, `<p class="muted text-small">Net cash change ${h(net.join(' · '))}</p>`);
  const activityMarkup = current.length ? accordion('This year’s equipment and money', netCashMarkup + changeList(current), '', true)
    : `<p>No equipment or money changes recorded this year.</p>`;
  return `<phase-economy class="stack prose-width text-start">${activityMarkup}</phase-economy>`;
}

function economicChanges(recordObj, yearObj) {
  const changes = yearRecords(yearObj).filter(({ kind, label, amount }) => kind === 'Item' || kind === 'Money' ||
    (kind === 'Event' && amount !== undefined && label.endsWith('(£)')));
  for (const { dowry } of phaseRollResults(recordObj, yearObj, PHASE_ROLL.Marriage)) {
    if (dowry) changes.push({ kind:'Money', amount:dowry, unit:'£', label:'Dowry', table:'Family' });
  }
  return changes;
}

function changeList(changesArr) {
  const changesMarkup = changesArr.map((change) =>
    `<li><strong>${h(describeEffect(change))}</strong><small>${h(change.table)}</small></li>`
  ).join('');
  return `<ul class="phase-changes">${changesMarkup}</ul>`;
}

function rollForm({ record:recordObj, year:yearObj, group:groupStr, action:actionStr, fields:fieldsStr, formId = '',
  hideButton = false, disableButton = false, secondaryAction = '' }) {
  const householdRollAttribute = includeMarkupIf(groupStr === PHASE_ROLL.Household, ' data-household-roll');
  const isRollDisabled = hideButton || disableButton;
  const rollButton = `<button class="button" type="submit"${householdRollAttribute}${disabledAttribute(isRollDisabled)}>${h(actionStr)}</button>`;
  const actions = includeMarkupIf(!formId, `
      <div class="actions align-stretch" data-roll-actions>
        ${secondaryAction}
        ${rollButton}
      </div>`);
  const formIdAttribute = includeMarkupIf(formId, ` id="${h(formId)}"`);
  const resultsMarkup = rollOutput(recordObj, yearObj, groupStr);
  return `
    <form class="stack prose-width text-start" data-form="phase-roll" data-roll="${groupStr}"${formIdAttribute} novalidate>
      ${fieldsStr}
      ${actions}
      <p class="error" data-form-error role="alert" hidden></p>
      <div data-roll-output aria-live="polite">${resultsMarkup}</div>
    </form>`;
}

function accordion(titleStr, bodyStr, nameStr = '', isOpen = false) {
  return `
    <details class="phase-accordion"${includeMarkupIf(nameStr, ` name="${h(nameStr)}"`)}${openAttribute(isOpen)}>
      <summary>${h(titleStr)}</summary>
      <disclosure-panel>${bodyStr}</disclosure-panel>
    </details>`;
}
