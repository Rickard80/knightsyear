import { describeEffect, totals, yearRecords } from '../domain/playbook.mjs';
import { NO_TRAINING_RESULT } from '../domain/tables.mjs';
import { ageInYear, agingChanges, extraAgingRolls, visibleAge } from '../domain/phase-changes.mjs';
import { householdSkills } from '../domain/household-skills.mjs';
import { experienceChecks, householdFields, isPhaseRollPending, isSpouseDeceased, phaseRollResults, rollFields, spouseGender, survivingHousehold } from '../domain/phase-rolls.mjs';
import { phaseTables } from '../domain/winter-phase.mjs';
import { addHouseholdButton, householdList, householdSkillEditor } from './household-markup.mjs';
import { checkbox, escape as h, numberField, option, tableMarkup } from './markup.mjs';

const scoreRange = 'min="0" max="9007199254740990" step="1"';

export function phaseActivity(recordObj, yearObj, stepStr) {
  switch (stepStr) {
    case 'experience': return experienceForm(recordObj, yearObj);
    case 'aging': return agingForm(recordObj, yearObj);
    case 'household': return householdActivity(recordObj, yearObj);
    case 'family': return familyActivity(recordObj, yearObj);
    case 'economy': return economyMarkup(recordObj, yearObj);
    default: return '';
  }
}

function experienceForm(recordObj, yearObj) {
  const notice = noMarksNotice(yearObj);
  const checks = experienceChecks(yearObj);
  if (!checks.length) return notice || '<p class="phase-activity">No experience checks have been recorded in Events for this year. Roll for your skills in Roll20 or in Discord.</p>';
  const fields = rollFields(recordObj, yearObj, 'experience');
  const rows = checks.map(({ id, name, kind, beneficiary, sources }) => {
    const label = beneficiary ? beneficiary + ' · ' + name : name;
    return '<label class="phase-score-row"><span><strong>' + h(label) + '</strong><small>' +
      h([kind, ...sources].join(' · ')) + '</small></span><input class="input" type="number" name="' + h(id) +
      '" aria-label="Current score for ' + h(label) + '" ' + scoreRange + ' value="' + h(fields[id]) + '"></label>';
  }).join('');
  return notice + rollForm({
    record:recordObj, year:yearObj, group:'experience', action:'Roll experience',
    fields:'<p>Enter current scores for the checks you want to roll. A roll over the score or a natural 20 raises it by 1.</p>' +
      accordion('Event checks · ' + checks.length, '<div class="phase-score-list">' + rows + '</div>', '',
        !phaseRollResults(recordObj, yearObj, 'experience').length)
  });
}

function noMarksNotice(yearObj) {
  for (const [groupIndex, group] of yearObj.groups.entries()) {
    const chapterIndex = group.chapters.findIndex((chapter) =>
      chapter.id === '39' && !chapter.context.beneficiary && chapter.resolved?.text === NO_TRAINING_RESULT);
    if (chapterIndex < 0) continue;
    return '<p class="notice phase-activity">The knight receives no marks this year. ' +
      '<button class="text-button" type="button" data-group="' + groupIndex + '" data-chapter="' + chapterIndex + '">' +
      'Bad Fortune · ' + h(NO_TRAINING_RESULT) + '</button></p>';
  }
  return '';
}

function agingForm(recordObj, yearObj) {
  const age = ageInYear(recordObj.knight?.birthYear, yearObj.year);
  if (age === undefined) {
    return '<form class="phase-activity" data-form="aging-birth-year">' +
      '<div class="phase-instructions"><p>' + h(knightAgeText(age)) + '</p></div>' +
      '<div class="aging-birth-row">' + numberField('Birth year', 'birth', '', birthRange(yearObj.year)) +
      '<button class="button" type="submit">Update</button></div></form>';
  }
  const hasResult = phaseRollResults(recordObj, yearObj, 'aging').length > 0;
  const extraRollCount = extraAgingRolls(yearObj).length;
  return rollForm({
    record:recordObj, year:yearObj, group:'aging', action:'Roll aging',
    hideButton:!isPhaseRollPending(recordObj, yearObj, 'aging'),
    fields:hasResult && !extraRollCount ? '' : '<div class="phase-instructions"><p>' + h(knightAgeText(age, extraRollCount)) + '</p></div>'
  }) + '<section class="phase-activity result-box" data-aging-scores>' + agingScoreFields(recordObj, yearObj) + '</section>';
}

function knightAgeText(age, extraRollCount = 0) {
  if (age === undefined) return 'Enter your knight’s birth year.';
  const showAge = visibleAge(age) !== undefined;
  if (extraRollCount) return (showAge ? 'The knight’s age is ' + age + '. ' : '') +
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
      return '<label class="phase-score-row"><strong>' + h(label) + ' before aging</strong>' +
        '<input class="input" type="number" name="' + h(label) + '" ' + scoreRange +
        ' form="phase-entry-aging" required></label>';
    }
    return '<div class="phase-score-row"><strong>' + h(label) + '</strong><span>' +
      h(after + loss) + ' → ' + h(after) + '</span></div>';
  }).join('');
  return '<h3>Affected attributes</h3><div>' + rows + '</div>';
}

function householdActivity(recordObj, yearObj) {
  const roster = rollForm({
    record:recordObj, year:yearObj, group:'household', action:'Roll survival',
    hideButton:!isPhaseRollPending(recordObj, yearObj, 'household'),
    secondaryAction:addHouseholdButton,
    fields:'<p>Add your household members and employees, then roll for their survival. Enter spouse details here when married.</p>' +
      '<div class="phase-person-list" data-household-list>' + householdList(recordObj, yearObj) + '</div>'
  });
  const advancement = '<div class="phase-activity" data-household-advancement>' + householdAdvancement(recordObj, yearObj) + '</div>';
  return '<ul class="accordion-list phase-activities household-workflow">' +
    phaseAccordionSection('Roster', roster, true) + phaseAccordionSection('Advancement', advancement) + '</ul>';
}

function familyActivity(recordObj, yearObj) {
  const marriage = rollFields(recordObj, yearObj, 'marriage');
  const affair = affairSection(recordObj, yearObj);
  return '<div class="phase-activities">' +
    '<p>Ask the GM about this year’s family event.</p>' +
    marriageForm(recordObj, yearObj, marriage) +
    '<div class="phase-roll-actions family-roll-actions">' +
    familyRollButton(recordObj, yearObj, 'marriage', marriageRollLabel(marriage.status)) +
    '</div>' + (affair ? '<ul class="accordion-list family-sections">' + affair + '</ul>' : '') + '</div>';
}

function phaseAccordionSection(titleStr, bodyStr, isOpen = false) {
  return '<li><details' + (isOpen ? ' open' : '') + '><summary><h2>' + h(titleStr) + '</h2></summary>' +
    '<div class="sheet-section-body">' + bodyStr + '</div></details></li>';
}

function affairSection(recordObj, yearObj) {
  const [result] = phaseRollResults(recordObj, yearObj, 'affair');
  if (result?.ended) return '<li><div class="phase-roll-output">' + rollOutput(recordObj, yearObj, 'affair') + '</div></li>';
  if (!result && !isPhaseRollPending(recordObj, yearObj, 'affair')) return '';
  return phaseAccordionSection('Affair', rollForm({
    record:recordObj, year:yearObj, group:'affair', action:'Roll Affair', disableButton:!!result,
    fields:tableMarkup(phaseTables.affair)
  }));
}

export function marriageRollLabel(statusStr) {
  return statusStr === 'Married' ? 'Roll pregnancy' : 'Roll Courtesy';
}

function familyRollButton(recordObj, yearObj, groupStr, labelStr) {
  const pending = isPhaseRollPending(recordObj, yearObj, groupStr);
  return '<button class="button" type="submit" id="roll-' + groupStr + '" form="family-' + groupStr + '"' +
    (pending ? '' : ' hidden disabled') + '>' + h(labelStr) + '</button>';
}

function marriageForm(recordObj, yearObj, fields) {
  const isMarried = fields.status === 'Married';
  const hasResult = phaseRollResults(recordObj, yearObj, 'marriage').length > 0;
  const spouseDeceased = isSpouseDeceased(recordObj, yearObj);
  const canGiveBirth = spouseGender(recordObj) === 'Female' && !spouseDeceased;
  const notice = spouseDeceased ? 'Your spouse is deceased.' : 'There is no pregnancy roll for your spouse.';
  const controls = '<div class="family-marriage-fields"' + (hasResult ? ' hidden' : '') + '>' +
    '<div class="family-marriage-row">' +
    selectField('Marital status', 'status', [['Unwed', 'Unwed'], ['Married', 'Married']], fields.status) +
    '<fieldset data-marriage-fields="Unwed"' + (isMarried ? ' hidden disabled' : '') + '>' +
    numberField('Courtesy score', 'courtesy', fields.courtesy, scoreRange + ' required') + '</fieldset>' +
    '<fieldset data-marriage-fields="Married"' + (isMarried ? '' : ' hidden disabled') + '>' +
    numberField(spouseBirthLabel(fields.spouseBirth, yearObj.year), 'spouseBirth', fields.spouseBirth, birthRange(yearObj.year) +
      (spouseDeceased ? ' disabled' : '')) + '</fieldset></div>' +
    '<fieldset class="family-marriage-checks" data-marriage-fields="Married"' + (canGiveBirth ? '' : ' data-pregnancy-unavailable') +
    (isMarried && canGiveBirth ? '' : ' hidden disabled') + '>' +
    checkbox('Gave birth last year', 'birthLastYear', fields.birthLastYear === 'on') +
    checkbox('Would be the first child', 'firstChild', fields.firstChild === 'on') + '</fieldset></div>' +
    '<div class="family-marriage-help" data-marriage-help' + (isMarried || hasResult ? ' hidden' : '') + '>' +
    '<p>On success, tell the GM.</p><p>On failure, may marry a commoner for 10 Glory and a £1d6 dowry.</p></div>';
  return rollForm({
    record:recordObj, year:yearObj, group:'marriage', formId:'family-marriage',
    fields:(!canGiveBirth ? '<p data-marriage-notice' + (isMarried ? '' : ' hidden') + '>' + h(notice) + '</p>' : '') + controls
  });
}

export function spouseBirthLabel(birthYear, year) {
  return birthYearLabel('Spouse’s birth year', visibleAge(ageInYear(birthYear, year)));
}

export function agingBirthLabel(birthYear, year) {
  const age = ageInYear(birthYear, year);
  return birthYearLabel('Birth year', age < 200 ? age : undefined);
}

function birthYearLabel(label, age) {
  if (age === undefined) return label;
  return label + ' (' + age + (age === 1 ? ' year old)' : ' years old)');
}

export function householdAdvancement(recordObj, yearObj) {
  const awaitingSurvival = isPhaseRollPending(recordObj, yearObj, 'household');
  const people = survivingHousehold(recordObj, yearObj);
  if (awaitingSurvival || !people.length) {
    return (awaitingSurvival ? '<p class="caption">Roll survival to advance the survivors’ skills.</p>'
      : '<p class="caption">No household members are eligible for advancement.</p>') + rollOutput(recordObj, yearObj, 'advancement');
  }
  const fields = householdFields(recordObj, yearObj);
  const rolled = new Set(phaseRollResults(recordObj, yearObj, 'advancement').map(({ id }) => id));
  const rows = people.map(({ id, name }) =>
    '<div data-person="' + h(id) + '">' +
    householdSkillEditor(householdSkills(fields, id).filter(({ fieldPrefix }) => !rolled.has(fieldPrefix)),
      { label:name || 'Spouse', isRequired:true }) + '</div>'
  ).join('');
  return rollForm({
    record:recordObj, year:yearObj, group:'advancement', action:'Roll advancement',
    hideButton:!isPhaseRollPending(recordObj, yearObj, 'advancement'),
    fields:'<p>Add key skills or Passions for the surviving members. Scores below 15 improve automatically. ' +
      'Scores of 15–19 improve on a 6 on 1d6. Scores of 20 or more improve on a 20 on 1d20.</p>' +
      '<div class="phase-person-list">' + rows + '</div>'
  });
}

export function rollOutput(recordObj, yearObj, groupStr) {
  const results = phaseRollResults(recordObj, yearObj, groupStr);
  if (!results.length) return '';
  return '<ul class="phase-results">' + results.map(({ name, title, detail, tone }) =>
    '<li data-tone="' + h(tone) + '"><strong>' + h(name ? name + ' · ' + title : title) + '</strong><small>' +
    h(detail) + '</small></li>'
  ).join('') + '</ul>';
}

function economyMarkup(recordObj, yearObj) {
  const current = economicChanges(recordObj, yearObj);
  const cash = new Map();
  for (const { kind, amount, unit } of current) {
    if (kind === 'Money' && Number.isFinite(amount)) cash.set(unit, (cash.get(unit) || 0) + amount);
  }
  const net = [...cash].map(([unit, amount]) => {
    const value = unit === 'd' ? Math.abs(amount) + 'd' : '£' + Math.abs(amount);
    return (amount < 0 ? '−' : amount > 0 ? '+' : '') + value;
  });
  return '<div class="phase-activity phase-economy">' +
    (current.length ? accordion('This year’s equipment and money',
      (net.length ? '<p class="caption">Net cash change ' + h(net.join(' · ')) + '</p>' : '') + changeList(current), '', true) :
      '<p>No equipment or money changes recorded this year.</p>') + '</div>';
}

function economicChanges(recordObj, yearObj) {
  const changes = yearRecords(yearObj).filter(({ kind, label, amount }) => kind === 'Item' || kind === 'Money' ||
    (kind === 'Event' && amount !== undefined && label.endsWith('(£)')));
  for (const { dowry } of phaseRollResults(recordObj, yearObj, 'marriage')) {
    if (dowry) changes.push({ kind:'Money', amount:dowry, unit:'£', label:'Dowry', table:'Family' });
  }
  return changes;
}

function changeList(changesArr) {
  return '<ul class="phase-changes">' + changesArr.map((change) =>
    '<li><strong>' + h(describeEffect(change)) + '</strong><small>' + h(change.table) + '</small></li>').join('') + '</ul>';
}

function rollForm({ record:recordObj, year:yearObj, group:groupStr, action:actionStr, fields:fieldsStr, formId = '',
  hideButton = false, disableButton = false, secondaryAction = '' }) {
  const isHousehold = groupStr === 'household';
  const actions = formId ? '' :
    '<div class="phase-roll-actions" data-roll-actions' + (hideButton && !isHousehold ? ' hidden' : '') + '>' + secondaryAction +
    '<button class="button" type="submit"' + (isHousehold ? ' data-household-roll' : '') +
    (hideButton || disableButton ? (isHousehold ? ' hidden disabled' : ' disabled') : '') + '>' + h(actionStr) +
    '</button></div>';
  return '<form class="phase-activity phase-roll" data-form="phase-roll" data-roll="' + groupStr + '"' +
    (formId ? ' id="' + h(formId) + '"' : '') + ' novalidate>' + fieldsStr + actions +
    '<p class="error" data-form-error role="alert" hidden></p>' +
    '<div class="phase-roll-output" data-roll-output aria-live="polite">' + rollOutput(recordObj, yearObj, groupStr) + '</div></form>';
}

function accordion(titleStr, bodyStr, nameStr = '', isOpen = false) {
  return '<details class="phase-accordion"' + (nameStr ? ' name="' + h(nameStr) + '"' : '') + (isOpen ? ' open' : '') +
    '><summary>' + h(titleStr) + '</summary><div class="phase-accordion-body">' + bodyStr + '</div></details>';
}

function selectField(labelStr, nameStr, optionsArr, currentStr) {
  return '<label class="field"><span>' + h(labelStr) + '</span><select name="' + h(nameStr) + '" required>' +
    optionsArr.map(([value, label]) => option(value, currentStr, label)).join('') + '</select></label>';
}

function birthRange(year) {
  return 'min="1" max="' + year + '" step="1" required';
}
