import { describeEffect, totals, yearRecords } from '../domain/playbook.mjs';
import { ageInYear, agingChanges } from '../domain/phase-changes.mjs';
import { experienceChecks, phaseRollResults, rollFields, survivingHousehold } from '../domain/phase-rolls.mjs';
import { addHouseholdButton, householdList } from './household-markup.mjs';
import { checkbox, escape as h, numberField, option } from './markup.mjs';

const scoreRange = 'min="0" max="9007199254740990" step="1"';

export function phaseActivity(recordObj, yearObj, stepStr) {
  switch (stepStr) {
    case 'experience': return experienceForm(recordObj, yearObj);
    case 'aging': return agingForm(recordObj, yearObj);
    case 'household': return householdForm(recordObj, yearObj);
    case 'family':
      return '<div class="phase-activities">' +
        accordion('Marriage and children', marriageForm(recordObj, yearObj), 'family-rolls', true) +
        accordion('Household advancement', advancementForm(recordObj, yearObj), 'family-rolls') +
        '<p class="caption">Ask the GM about this year’s family event.</p></div>';
    case 'economy': return economyMarkup(recordObj, yearObj);
    default: return '';
  }
}

function experienceForm(recordObj, yearObj) {
  const checks = experienceChecks(yearObj);
  if (!checks.length) return '<p class="phase-activity">No experience checks have been recorded in Events for this year.</p>';
  const fields = rollFields(recordObj, yearObj, 'experience');
  const rows = checks.map(({ id, name, kind, beneficiary, sources }) => {
    const label = beneficiary ? beneficiary + ' · ' + name : name;
    return '<label class="phase-score-row"><span><strong>' + h(label) + '</strong><small>' +
      h([kind, ...sources].join(' · ')) + '</small></span><input class="input" type="number" name="' + h(id) +
      '" aria-label="Current score for ' + h(label) + '" ' + scoreRange + ' value="' + h(fields[id]) + '"></label>';
  }).join('');
  return rollForm({
    record:recordObj, year:yearObj, group:'experience', action:'Roll experience',
    fields:'<p>Enter current scores for the checks you want to roll. A roll over the score or a natural 20 raises it by 1.</p>' +
      accordion('Event checks · ' + checks.length, '<div class="phase-score-list">' + rows + '</div>', '',
        !phaseRollResults(recordObj, yearObj, 'experience').length)
  });
}

function agingForm(recordObj, yearObj) {
  const birth = recordObj.knight?.birthYear;
  const age = ageInYear(birth, yearObj.year);
  return rollForm({
    record:recordObj, year:yearObj, group:'aging', action:'Roll aging', hideButton:age < 35,
    fields:'<div class="phase-field-row">' + numberField('Birth year','birth',birth,birthRange(yearObj.year)) +
      '<p data-knight-age role="status">' + h(knightAgeText(age)) + '</p></div>'
  }) + '<div class="phase-activity" data-aging-scores>' + agingScoreForm(recordObj, yearObj) + '</div>';
}

export function knightAgeText(age) {
  if (age === undefined) return 'Enter your knight’s birth year to calculate their age.';
  return 'Age ' + age + (age < 35 ? ' · No aging roll is needed.' : '');
}

export function agingScoreForm(recordObj, yearObj) {
  const changes = agingChanges(recordObj, yearObj);
  if (!changes.length || !recordObj.knight) return '';
  const scores = totals(recordObj).abilities;
  const missing = changes.filter(({ label }) => scores[label] === undefined);
  if (!missing.length) return '';
  const fields = missing.map(({ label }) => numberField(label + ' before aging', label, '', scoreRange)).join('');
  return accordion('Record affected attributes', '<form class="phase-activity aging-score-form" data-form="aging-scores">' +
    '<p>Enter any missing scores so the aging losses can be applied to your knight.</p><div class="phase-score-list">' + fields +
    '</div><div><button type="submit" class="button secondary">Save attribute scores</button></div></form>', '', true);
}

function householdForm(recordObj, yearObj) {
  return rollForm({
    record:recordObj, year:yearObj, group:'household', action:'Roll survival',
    secondaryAction:addHouseholdButton,
    fields:'<p>Enter each household member’s birth year and gender. Include employees outside the knight’s family.</p>' +
      accordion('Household members', '<div class="phase-person-list" data-household-list>' + householdList(recordObj, yearObj) + '</div>',
        '', !phaseRollResults(recordObj, yearObj, 'household').length)
  });
}

function marriageForm(recordObj, yearObj) {
  const fields = rollFields(recordObj, yearObj, 'marriage');
  const isMarried = fields.status === 'Married';
  const controls = '<div class="phase-field-row">' + selectField('Marital status', 'status', [['Unwed', 'Unwed'], ['Married', 'Married']], fields.status) + '</div>' +
    '<fieldset data-marriage-fields="Unwed"' + (isMarried ? ' hidden disabled' : '') + '><div class="phase-field-row">' +
    numberField('Courtesy score', 'courtesy', fields.courtesy, scoreRange + ' required') +
    '<p>On success, tell the GM. On failure, marry a commoner for 10 Glory and a £1d6 dowry.</p></div></fieldset>' +
    '<fieldset data-marriage-fields="Married"' + (isMarried ? '' : ' hidden disabled') + '><div class="phase-field-row">' +
    numberField('Spouse’s birth year', 'spouseBirth', fields.spouseBirth, birthRange(yearObj.year)) + '<div class="phase-checks">' +
    checkbox('Gave birth last year', 'birthLastYear', fields.birthLastYear === 'on') +
    checkbox('Would be the first child', 'firstChild', fields.firstChild === 'on') + '</div></div></fieldset>';
  return rollForm({
    record:recordObj, year:yearObj, group:'marriage', action:isMarried ? 'Roll pregnancy' : 'Roll Courtesy',
    fields:accordion('Marriage details', controls, '', !phaseRollResults(recordObj, yearObj, 'marriage').length)
  });
}

function advancementForm(recordObj, yearObj) {
  const people = survivingHousehold(recordObj, yearObj);
  if (!people.length) return '<p>Add household members in Household survival to roll for their skills.</p>';
  const fields = rollFields(recordObj, yearObj, 'advancement');
  const rows = people.map(({ id, name }) =>
    '<div class="phase-advancement-row"><strong>' + h(name) + '</strong>' +
    '<label class="field"><span>Skill</span><input class="input" name="' + h(id + ':skill') + '" aria-label="Skill for ' + h(name) +
    '" value="' + h(fields[id + ':skill']) + '" maxlength="90" pattern=".*\\S.*" required></label>' +
    numberField('Score', id + ':score', fields[id + ':score'], scoreRange + ' required aria-label="Current skill score for ' + h(name) + '"') + '</div>'
  ).join('');
  return rollForm({
    record:recordObj, year:yearObj, group:'advancement', action:'Roll household advancement',
    fields:'<p>Scores below 15 improve automatically. Roll a 6 for scores 15–19 or a 20 for scores of 20 and above.</p>' +
      accordion('Household skills · ' + people.length, '<div class="phase-score-list">' + rows + '</div>', '',
        !phaseRollResults(recordObj, yearObj, 'advancement').length)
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
  const years = Object.values(recordObj.years || {}).filter((year) => year.year < yearObj.year)
    .sort((first, second) => second.year - first.year);
  const current = economicChanges(recordObj, yearObj);
  const cash = new Map();
  for (const { kind, amount, unit } of current) {
    if (kind === 'Money' && Number.isFinite(amount)) cash.set(unit, (cash.get(unit) || 0) + amount);
  }
  const net = [...cash].map(([unit, amount]) => {
    const value = unit === 'd' ? Math.abs(amount) + 'd' : '£' + Math.abs(amount);
    return (amount < 0 ? '−' : amount > 0 ? '+' : '') + value;
  });
  const previous = years.map((year) => [year.year, economicChanges(recordObj, year)]).filter(([, changes]) => changes.length);
  return '<div class="phase-activity phase-economy">' +
    (current.length ? accordion('This year’s equipment and money',
      (net.length ? '<p class="caption">Net cash change ' + h(net.join(' · ')) + '</p>' : '') + changeList(current), '', true) :
      '<p>No equipment or money changes recorded this year.</p>') +
    (previous.length ? accordion('Earlier equipment and money', previous.map(([year, changes]) =>
      '<h3>' + year + '</h3>' + changeList(changes)).join('')) : '') + '</div>';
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

function rollForm({ record:recordObj, year:yearObj, group:groupStr, action:actionStr, fields:fieldsStr, hideButton = false, secondaryAction = '' }) {
  return '<form class="phase-activity phase-roll" data-form="phase-roll" data-roll="' + groupStr + '" novalidate>' + fieldsStr +
    '<div class="phase-roll-actions" data-roll-actions' + (hideButton ? ' hidden' : '') + '><button class="button" type="submit"' +
    (hideButton ? ' disabled' : '') + '>' + h(actionStr) +
    '</button>' + secondaryAction + '</div><p class="error" data-form-error role="alert" hidden></p>' +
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
