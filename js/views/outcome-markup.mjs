import { tables } from '../domain/tables.mjs';
import { describeEffect } from '../domain/playbook.mjs';
import { escape as h, tableLink, targetId } from './markup.mjs';

export function variantSteps(stepObj, prefixStr) {
  if (stepObj.type !== 'context') return [[prefixStr, stepObj]];
  return Object.entries(stepObj.variants).flatMap(([name, step]) => variantSteps(step, [prefixStr, name].filter(Boolean).join(' · ')));
}

function onward(entryObj) {
  return [...entryObj.next, ...(entryObj.repeat ? [entryObj.repeat] : [])].filter((spec) => tables[targetId(spec)]);
}

export function outcomeMarkup(entryObj, followFn = (id) => tableLink(id)) {
  const checkText = entryObj.checks.map(({ name, count, kind, condition }) =>
    count + ' ' + (name || kind || 'GM-assigned') + ' check' + (count === 1 ? '' : 's') + (condition ? ' (' + condition + ')' : ''));
  const follow = onward(entryObj).map((spec) => followFn(targetId(spec), spec));
  const conditions = entryObj.next.flatMap((spec) => {
    const rules = spec.context?.followOnResult;
    if (!rules) return [];
    const wins = rules.onWin.map((id) => followFn(id, id));
    if (rules.onWinHandoff) wins.push(h(rules.onWinHandoff.replace(/^./, (letter) => letter.toLowerCase())));
    const losses = [...rules.onLoss.map((id) => followFn(id, id)), ...(rules.onLossEffects || []).map((effect) =>
      h(describeEffect(effect).replace(/^./, (letter) => letter.toLowerCase())))];
    return [wins.length && 'On a win, ' + wins.join(', '),
      losses.length && 'On a loss, ' + losses.join(', ')].filter(Boolean);
  });
  const effects = entryObj.effects.map(describeEffect).filter((effect) => effect !== entryObj.text);
  return h(entryObj.text) + (effects.length ? '<small class="hint">' + h(effects.join(' · ')) + '</small>' : '') +
    (checkText.length ? '<small class="hint">Experience checks · ' + h(checkText.join(' · ')) + '</small>' : '') +
    (follow.length ? '<small class="hint">Follow ' + follow.join(', ') + '</small>' : '') +
    (conditions.length ? '<small class="hint">' + conditions.join('. ') + '</small>' : '');
}
