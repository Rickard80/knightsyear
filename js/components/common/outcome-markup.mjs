import { includeMarkupIf } from '../../utils/text.mjs';
import { tables } from '../../domain/tables.mjs';
import { describeEffect, outcomeText } from '../../domain/playbook.mjs';
import { escape as h, tableLink, targetId } from './markup.mjs';

export function variantSteps(stepObj, prefixStr) {
  if (stepObj.type !== 'context') return [[prefixStr, stepObj]];
  return Object.entries(stepObj.variants).flatMap(([name, step]) => variantSteps(step, [prefixStr, name].filter(Boolean).join(' · ')));
}

function followLink(spec) {
  const id = targetId(spec);
  return tableLink(id, spec.step?.replaceAll('-', ' '), spec.step);
}

export function outcomeMarkup(entryObj) {
  const checkText = entryObj.checks.map(({ name, count, kind, condition, options }) =>
    options ? `1 check in ${options.join(' or ')}` :
      count + ' ' + (name || kind || '') + ' check' + includeMarkupIf(count !== 1, 's') + includeMarkupIf(condition, ' (' + condition + ')'));
  const follow = [...entryObj.next, ...(entryObj.repeat ? [entryObj.repeat] : [])]
    .filter((spec) => tables[targetId(spec)]).map(followLink);
  const conditions = entryObj.next.flatMap((spec) => {
    const rules = spec.context?.followOnResult;
    if (!rules) return [];
    const wins = rules.onWin.map(followLink);
    if (rules.onWinHandoff) wins.push(h(rules.onWinHandoff.replace(/^./, (letter) => letter.toLowerCase())));
    const losses = [...rules.onLoss.map(followLink), ...(rules.onLossEffects || []).map((effect) =>
      h(describeEffect(effect).replace(/^./, (letter) => letter.toLowerCase())))];
    return [wins.length && 'On a win, ' + wins.join(', '),
      losses.length && 'On a loss, ' + losses.join(', ')].filter(Boolean);
  });
  const effects = entryObj.effects.map(describeEffect).filter((effect) => effect !== entryObj.text);
  const textMarkup = h(outcomeText(entryObj));
  const effectsMarkup = includeMarkupIf(effects.length, `<small class="hint">${h(effects.join(' · '))}</small>`);
  const checksMarkup = includeMarkupIf(checkText.length, `<small class="hint">Experience checks · ${h(checkText.join(' · '))}</small>`);
  const followupsMarkup = includeMarkupIf(follow.length, `<small class="hint">Follow ${follow.join(', ')}</small>`);
  const conditionsMarkup = includeMarkupIf(conditions.length, `<small class="hint">${conditions.join('. ')}</small>`);
  return textMarkup + effectsMarkup + checksMarkup + followupsMarkup + conditionsMarkup;
}
