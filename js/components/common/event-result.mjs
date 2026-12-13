import { includeMarkupIf } from '../../utils/text.mjs';
import { MARRIAGE_STATUS } from '../../domain/campaign-options.mjs';
import { adjustedRollText, describeEffect, recordedEventEffects, recordedOutcomeRolls } from '../../domain/playbook.mjs';
import { abilityKind, tables } from '../../domain/tables.mjs';
import { escape as h } from './markup.mjs';

export function eventTitle(chapterObj, submissionObj = chapterObj.resolved?.submission) {
  if (chapterObj.id === '39' && chapterObj.step === 'marriage' && submissionObj?.variant === MARRIAGE_STATUS.Married) return 'Lover';
  return tables[chapterObj.id].title;
}

export function eventRollText(resultObj, submissionObj = resultObj.submission) {
  if (resultObj.rolls?.length) return resultObj.rolls.map(abilityRollText).join('\n');
  if (submissionObj?.key && !['Won', 'Lost', 'Other'].includes(submissionObj.key)) return '';
  return (resultObj.rollDescription || '').replace(/(^|, )d(\d+) (\d+)(?: ([+−-]\d+) = (-?\d+))?(?=, |$)/g,
    (_, prefix, die, face, modifier, total) =>
      prefix + '1d' + die + (modifier?.replace('-', '−') || '') + ' = ' + (total ?? face));
}

function abilityRollText(rollObj) {
  const { name, value, modifier, target, die, outcome } = rollObj;
  const score = modifier
    ? value + (modifier > 0 ? ' + ' : ' − ') + Math.abs(modifier) + ' (target ' + target + ')'
    : value;
  return `${name} ${score}, 1d20 = ${die}${adjustedRollText(rollObj)} · ${outcome}`;
}

export function outcomeRollText(rollsArr) {
  return rollsArr.map(({ die, count, multiplier, add, faces, total }) => {
    const formula = `${count}d${die}${includeMarkupIf(multiplier !== 1, ` × ${multiplier}`)}${includeMarkupIf(add, ` + ${add}`)}`;
    const sum = faces.join(' + ');
    const product = multiplier === 1 ? sum : `${count > 1 ? `(${sum})` : sum} × ${multiplier}`;
    const calculation = add ? `${product} + ${add}` : product;
    const result = count > 1 || multiplier !== 1 || add ? `${calculation} = ${total}` : total;
    return `Consequence roll · ${formula} = ${result}`;
  }).join('\n');
}

export function eventResult(chapterObj) {
  const { resolved:resolvedObj } = chapterObj;
  const effects = recordedEventEffects(chapterObj).map(describeEffect);
  const checks = resolvedObj.checks.filter(({ name }) => abilityKind(name) !== 'Attribute')
    .map(({ name, beneficiary }) => 'Experience check: ' + [beneficiary, name].filter(Boolean).join(' · '));
  const hasRuling = resolvedObj.resolution?.note && resolvedObj.text === 'Gamemaster ruling recorded.';
  return {
    roll: [eventRollText(resolvedObj), outcomeRollText(recordedOutcomeRolls(chapterObj))].filter(Boolean).join('\n'),
    text: includeMarkupIf(!effects.includes(resolvedObj.text) && !hasRuling, resolvedObj.text),
    entries: [...effects, ...checks]
  };
}

export function eventResultMarkup(chapterObj) {
  const { roll, text, entries } = eventResult(chapterObj);
  const rollMarkup = rollNotice(roll);
  const outcomeMarkup = includeMarkupIf(text, `<p class="event-outcome">${h(text)}</p>`);
  return rollMarkup + outcomeMarkup + resultListMarkup(entries);
}

export function resultListMarkup(entriesArr) {
  return includeMarkupIf(entriesArr.length, () => {
    const itemsMarkup = entriesArr.map((entryStr) => `<li>${h(entryStr)}</li>`).join('');
    return `<ul class="result-list">${itemsMarkup}</ul>`;
  });
}

export function rollNotice(rollStr) {
  return includeMarkupIf(rollStr, `<p class="notice roll-notice">${h(rollStr)}</p>`);
}
