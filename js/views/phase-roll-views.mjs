import { includeIf } from '../text.mjs';
import { MARRIAGE_STATUS, PHASE_ROLL } from '../domain/campaign-options.mjs';
import { describeEffect, totals, yearRecords } from '../domain/playbook.mjs';
import { NO_TRAINING_RESULT } from '../domain/tables.mjs';
import { ageInYear, agingChanges, extraAgingRolls, visibleAge } from '../domain/phase-changes.mjs';
import { householdSkills } from '../domain/household-skills.mjs';
import { activeExperienceChecks, canRollExperience, householdFields, isPhaseRollPending, isSpouseDeceased, phaseRollResults, rollFields, spouseGender, survivingHousehold } from '../domain/phase-rolls.mjs';
import { phaseTables } from '../domain/winter-phase.mjs';
import { addHouseholdButton, householdList, householdSkillEditor } from './household-markup.mjs';
import { checkbox, escape as h, numberField, selectField, tableMarkup, disabledAttribute, hiddenAttribute } from './markup.mjs';

const scoreRange = 'min="0" max="9007199254740990" step="1"';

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
  if (!checks.length) return notice || `<p class="prose-width text-start">No experience checks recorded for this year. Mark a check on the <a href="#knight">Knight Sheet</a> to add one.</p>`;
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
  return notice + rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Experience, action:'Roll experience', hideButton:!canRollExperience(recordObj, yearObj),
    fields:`<p>Enter current scores for the checks you want to roll. A roll over the score or a natural 20 raises it by 1.</p>${accordion('Checks · ' + checks.length, `<div class="phase-score-list">${rows}</div>`, '', isPending)}`
  });
}

function noMarksNotice(yearObj) {
  for (const [groupIndex, group] of yearObj.groups.entries()) {
    const chapterIndex = group.chapters.findIndex((chapter) =>
      chapter.id === '39' && !chapter.context.beneficiary && chapter.resolved?.text === NO_TRAINING_RESULT);
    if (chapterIndex < 0) continue;
    return `<p class="notice stack prose-width text-start">The knight receives no marks this year. <button class="text-button" type="button" data-group="${groupIndex}" data-chapter="${chapterIndex}">Bad Fortune · ${h(NO_TRAINING_RESULT)}</button></p>`;
  }
  return '';
}

function agingForm(recordObj, yearObj) {
  const age = ageInYear(recordObj.knight?.birthYear, yearObj.year);
  if (age === undefined) {
    return `<form class="stack prose-width text-start" data-form="aging-birth-year"><div class="prose-width phase-instructions"><p>${h(knightAgeText(age))}</p></div><div class="aging-birth-row">${numberField({ label:'Birth year', name:'birth', value:'', attributes:birthRange(yearObj.year) })}<button class="button" type="submit">Update</button></div></form>`;
  }
  const hasResult = phaseRollResults(recordObj, yearObj, PHASE_ROLL.Aging).length > 0;
  const extraRollCount = extraAgingRolls(yearObj).length;
  return `${rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Aging, action:'Roll aging',
    hideButton:!isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Aging),
    fields:includeIf(!hasResult || extraRollCount, `<div class="prose-width phase-instructions"><p>${h(knightAgeText(age, extraRollCount))}</p></div>`)
  })}<section class="result-box prose-width text-start" data-aging-scores>${agingScoreFields(recordObj, yearObj)}</section>`;
}

function knightAgeText(age, extraRollCount = 0) {
  if (age === undefined) return 'Enter your knight’s birth year.';
  const showAge = visibleAge(age) !== undefined;
  if (extraRollCount) return includeIf(showAge, 'The knight’s age is ' + age + '. ') +
    'Events added ' + extraRollCount + ' extra aging ' + (extraRollCount === 1 ? 'roll.' : 'rolls.');
  if (!showAge) return 'Roll for aging. Attributes might be reduced.';
  return `The knight’s age is ${age}${age < 35 ? ' · No aging roll is needed.' : ', and attributes might be reduced.'}`;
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
      return `<label class="phase-score-row"><strong>${h(label)} before aging</strong><input type="number" name="${h(label)}" ${scoreRange} form="phase-entry-aging" required></label>`;
    }
    return `<div class="phase-score-row"><strong>${h(label)}</strong><span>${h(after + loss)} → ${h(after)}</span></div>`;
  }).join('');
  return `<h3>Affected attributes</h3><div>${rows}</div>`;
}

function householdActivity(recordObj, yearObj) {
  const roster = rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Household, action:'Roll survival',
    hideButton:!isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Household),
    secondaryAction:addHouseholdButton,
    fields:`<p>Add your household members and employees, then roll for their survival. Enter spouse details here when married.</p><div class="stack" data-household-list>${householdList(recordObj, yearObj)}</div>`
  });
  const advancement = `<div class="stack prose-width text-start" data-household-advancement>${householdAdvancement(recordObj, yearObj)}</div>`;
  return `<household-editor>
    <ul class="accordion-list household-workflow prose-width text-start">${phaseAccordionSection('Roster', roster, true)}${phaseAccordionSection('Advancement', advancement)}</ul>
  </household-editor>`;
}

function familyActivity(recordObj, yearObj) {
  const marriage = rollFields(recordObj, yearObj, PHASE_ROLL.Marriage);
  const affair = affairSection(recordObj, yearObj);
  const affairSectionMarkup = includeIf(affair, `<ul class="accordion-list family-sections">${affair}</ul>`);
  const rollLabelStr = marriageRollLabel(marriage.status);

  return `
    <family-rolls>
      <p>Ask the GM about this year’s family event.</p>
      ${marriageForm(recordObj, yearObj, marriage)}
      <div class="actions align-stretch">
        ${marriageRollButton(recordObj, yearObj, rollLabelStr)}
      </div>
      ${affairSectionMarkup}
    </family-rolls>`;
}

function phaseAccordionSection(titleStr, bodyStr, isOpen = false) {
  return `<li><details${includeIf(isOpen, ' open')}><summary><h2>${h(titleStr)}</h2></summary><div class="accordion-body">${bodyStr}</div></details></li>`;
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

function marriageRollButton(recordObj, yearObj, labelStr) {
  const pending = isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Marriage);
  return `<button class="button" type="submit" id="roll-marriage" form="family-marriage"${disabledAttribute(!pending)}>${h(labelStr)}</button>`;
}

function marriageForm(recordObj, yearObj, fieldsObj) {
  const isMarried = fieldsObj.status === MARRIAGE_STATUS.Married;
  const hasResult = phaseRollResults(recordObj, yearObj, PHASE_ROLL.Marriage).length > 0;
  const spouseDeceased = isSpouseDeceased(recordObj, yearObj);
  const canGiveBirth = spouseGender(recordObj) === 'Female' && !spouseDeceased;
  const notice = spouseDeceased ? 'Your spouse is deceased.' : 'There is no pregnancy roll for your spouse.';
  const statusField = selectField({
    label:'Marital status', name:'status', options:Object.values(MARRIAGE_STATUS).map((statusStr) => [statusStr]),
    selected:fieldsObj.status, isRequired:true
  });
  const courtesyField = numberField({
    label:'Courtesy score', name:'courtesy', value:fieldsObj.courtesy, attributes:`${scoreRange} required`
  });
  const birthField = numberField({
    label:spouseBirthLabel(fieldsObj.spouseBirth, yearObj.year), name:'spouseBirth', value:fieldsObj.spouseBirth,
    attributes:`${birthRange(yearObj.year)}${disabledAttribute(spouseDeceased)}`
  });
  const showPregnancyOptions = isMarried && canGiveBirth;
  const pregnancyNotice = includeIf(!canGiveBirth, `<p data-marriage-notice${hiddenAttribute(!isMarried)}>${h(notice)}</p>`);
  const controls = `
    ${pregnancyNotice}
    <div class="stack" data-marriage-controls${hiddenAttribute(hasResult)}>
      <div class="family-marriage-row">
        ${statusField}
        <fieldset data-marriage-fields="${MARRIAGE_STATUS.Unwed}"${disabledAttribute(isMarried)}>
          ${courtesyField}
        </fieldset>
        <fieldset data-marriage-fields="${MARRIAGE_STATUS.Married}"${disabledAttribute(!isMarried)}>
          ${birthField}
        </fieldset>
      </div>
      <fieldset class="family-marriage-checks wrap" data-marriage-fields="${MARRIAGE_STATUS.Married}"${includeIf(!canGiveBirth, ' data-pregnancy-unavailable')}${disabledAttribute(!showPregnancyOptions)}>
        ${checkbox('Gave birth last year', 'birthLastYear', fieldsObj.birthLastYear === 'on')}
        ${checkbox('Would be the first child', 'firstChild', fieldsObj.firstChild === 'on')}
      </fieldset>
    </div>
    <div data-marriage-help${hiddenAttribute(isMarried || hasResult)}>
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
    return (awaitingSurvival ? `<p class="muted text-small">Roll survival to advance the survivors’ skills.</p>`
      : `<p class="muted text-small">No household members are eligible for advancement.</p>`) + rollOutput(recordObj, yearObj, PHASE_ROLL.Advancement);
  }
  const fields = householdFields(recordObj, yearObj);
  const rolled = new Set(phaseRollResults(recordObj, yearObj, PHASE_ROLL.Advancement).map(({ id }) => id));
  const rows = people.map(({ id, name }) =>
    `<div data-person="${h(id)}">${householdSkillEditor(householdSkills(fields, id).filter(({ fieldPrefix }) => !rolled.has(fieldPrefix)),
      { label:name || 'Spouse', isRequired:true })}</div>`
  ).join('');
  return rollForm({
    record:recordObj, year:yearObj, group:PHASE_ROLL.Advancement, action:'Roll advancement',
    hideButton:!isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Advancement),
    fields:`<p>Add key skills or Passions for the surviving members. Scores below 15 improve automatically. Scores of 15–19 improve on a 6 on 1d6. Scores of 20 or more improve on a 20 on 1d20.</p><div class="stack">${rows}</div>`
  });
}

export function rollOutput(recordObj, yearObj, groupStr) {
  const results = phaseRollResults(recordObj, yearObj, groupStr);
  if (!results.length) return '';
  return `<ul class="phase-results">${results.map(({ name, title, detail, tone }) =>
    `<li data-tone="${h(tone)}"><strong>${h(name ? name + ' · ' + title : title)}</strong><small>${h(detail)}</small></li>`
  ).join('')}</ul>`;
}

function economyMarkup(recordObj, yearObj) {
  const current = economicChanges(recordObj, yearObj);
  const cash = new Map();
  for (const { kind, amount, unit } of current) {
    if (kind === 'Money' && Number.isFinite(amount)) cash.set(unit, (cash.get(unit) || 0) + amount);
  }
  const net = [...cash].map(([unit, amount]) => {
    const value = unit === 'd' ? Math.abs(amount) + 'd' : '£' + Math.abs(amount);
    return (amount < 0 ? '−' : includeIf(amount > 0, '+')) + value;
  });
  return `<div class="phase-economy stack prose-width text-start">${current.length ? accordion('This year’s equipment and money',
      includeIf(net.length, `<p class="muted text-small">Net cash change ${h(net.join(' · '))}</p>`) + changeList(current), '', true) :
      `<p>No equipment or money changes recorded this year.</p>`}</div>`;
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
  return `<ul class="phase-changes">${changesArr.map((change) =>
    `<li><strong>${h(describeEffect(change))}</strong><small>${h(change.table)}</small></li>`).join('')}</ul>`;
}

function rollForm({ record:recordObj, year:yearObj, group:groupStr, action:actionStr, fields:fieldsStr, formId = '',
  hideButton = false, disableButton = false, secondaryAction = '' }) {
  const householdRollAttribute = includeIf(groupStr === PHASE_ROLL.Household, ' data-household-roll');
  const isRollDisabled = hideButton || disableButton;
  const rollButton = `<button class="button" type="submit"${householdRollAttribute}${disabledAttribute(isRollDisabled)}>${h(actionStr)}</button>`;
  const actions = includeIf(!formId, `
    <div class="actions align-stretch" data-roll-actions>
      ${secondaryAction}
      ${rollButton}
    </div>`);
  const formIdAttribute = includeIf(formId, ` id="${h(formId)}"`);
  return `
    <form class="stack prose-width text-start" data-form="phase-roll" data-roll="${groupStr}"${formIdAttribute} novalidate>
      ${fieldsStr}
      ${actions}
      <p class="error" data-form-error role="alert" hidden></p>
      <div data-roll-output aria-live="polite">${rollOutput(recordObj, yearObj, groupStr)}</div>
    </form>`;
}

function accordion(titleStr, bodyStr, nameStr = '', isOpen = false) {
  return `<details class="phase-accordion"${includeIf(nameStr, ' name="' + h(nameStr) + '"')}${includeIf(isOpen, ' open')}><summary>${h(titleStr)}</summary><div class="details-body">${bodyStr}</div></details>`;
}

function birthRange(year) {
  return 'min="1" max="' + year + '" step="1" required';
}
