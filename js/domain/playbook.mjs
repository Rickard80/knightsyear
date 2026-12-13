import { includeMarkupIf } from '../utils/text.mjs';
import { KNIGHT_STATUS, MARRIAGE_STATUS } from './campaign-options.mjs';
import { ROLL_MODIFIER, STATUS_BONUSES, PLUNDER_BONUS_PER_TRAIT, signedRollModifier, TILT_SUCCESS_BONUS } from './roll-modifiers.mjs';
import { ability, abilityKind, challengeStakes, knightAttributes, rollMarker, tables } from './tables.mjs';
import { agingChanges, experienceChanges, experienceCheckId } from './phase-changes.mjs';

export function blankRecord() {
  return { version: 1, knight: null, years: {}, activeYear: null };
}

export function createKnight({ firstName, title, status }) {
  return { firstName: firstName.trim(), title, status, marriage: MARRIAGE_STATUS.Unwed, courtship: 'Not courting', roundTable: false,
    abilities: {}, glory: 0, pounds: 0, denarii: 0, notes: '', cleared: {} };
}

export const knightName = (knightObj) => knightObj.title + ' ' + knightObj.firstName;

function chapter(spec, remainingArr) {
  const { id, step, context } = typeof spec === 'object' ? spec : { id: String(spec) };
  return { id, step, context: context || {}, remaining: remainingArr, idempotencyKey: crypto.randomUUID() };
}

export function rollDie(sides) {
  return 1 + Math.floor(Math.random() * sides);
}

export function beginYear(recordObj, year, modeStr) {
  const key = String(year);
  if (!Object.hasOwn(recordObj.years, key)) {
    const modes = { yearly:['yearly'], missed:['summer', 'yearly'] };
    const selected = modes[modeStr];
    if (!Array.isArray(selected)) throw new Error('Choose how to open the campaign year.');
    recordObj.years[key] = campaignYear(year, selected);
  }
  recordObj.activeYear = key;
  return recordObj.years[key];
}

export const SANDBOX_YEAR = 500;
export const SANDBOX_BIRTH_YEAR = 450;
export const SANDBOX_DEFAULT_STATUS = KNIGHT_STATUS.Knight;

export function createSandboxRecord(tableIdStr, statusStr = SANDBOX_DEFAULT_STATUS) {
  const record = blankRecord();
  record.knight = createKnight({ firstName:'Sandbox', title:'Sir', status:statusStr });
  record.knight.birthYear = SANDBOX_BIRTH_YEAR;
  record.activeYear = String(SANDBOX_YEAR);
  record.years[record.activeYear] = campaignYear(SANDBOX_YEAR, [tableIdStr]);
  return record;
}

export function sandboxStartingScore(nameStr) {
  return nameStr && abilityKind(nameStr) !== 'Attribute' ? 10 : undefined;
}

function campaignYear(year, idsArr) {
  const groups = idsArr.map((id) => ({ id, chapters:[chapter(id, [])] }));
  return { year, groups, cursor:[0, 0] };
}

export function abilityRoll(value, modifier, die) {
  const target = value + modifier;
  const adjusted = target > 20 ? Math.min(20, die + target - 20) : die;
  const outcome = target <= 0 ? (die >= 20 + target ? 'Fumble' : 'Failure')
    : adjusted === Math.min(target, 20) ? 'Critical'
    : adjusted < target ? 'Success'
    : die === 20 ? 'Fumble' : 'Failure';
  return { value, modifier, target, die, adjusted, outcome };
}

export function appearanceModifier(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error('Enter an Appearance score of 1 or higher.');
  if (value <= 6) return -2;
  if (value <= 9) return -1;
  if (value <= 12) return 0;
  if (value <= 15) return 1;
  return value <= 19 ? 2 : 3;
}

export function stepFor(chapterObj, variantStr, isAlternative = false) {
  const table = tables[chapterObj.id];
  let step = chapterObj.step ? table.steps[chapterObj.step] : table;
  if (isAlternative && step.alternative) step = table.steps[step.alternative.step];
  if (step.type === 'context' && variantStr) step = step.variants[variantStr] || step;
  if (chapterObj.id === '24' && !chapterObj.step && chapterObj.context.instruction?.includes('Only one patrol')) {
    step = { ...step, rows: [['Start Patrol', { ...step.rows[0][1], text: 'Roll 1d6 once.', next: step.rows[0][1].next.slice(0, 1) }]] };
  }
  return step;
}

export function statusModifier(knightObj, chapterObj, stepObj, optionsObj = {}) {
  const modifierStr = stepObj.modifier;
  const statusBonuses = STATUS_BONUSES[modifierStr];
  if (statusBonuses) {
    const forHeir = Boolean(chapterObj.context.beneficiary);
    const knightStatus = modifierStr === ROLL_MODIFIER.Questing
      ? (knightObj.roundTable ? KNIGHT_STATUS.RoundTable : KNIGHT_STATUS.Knight)
      : knightObj.status;
    const statusStr = forHeir ? optionsObj.beneficiaryStatus : knightStatus;
    return Object.hasOwn(statusBonuses, statusStr) ? statusBonuses[statusStr] : statusBonuses[KNIGHT_STATUS.Knight];
  }
  if (modifierStr === ROLL_MODIFIER.Love) return Number(optionsObj.bliss || 0) || 0;
  if (modifierStr === ROLL_MODIFIER.Plunder) return (optionsObj.plunder?.length || 0) * PLUNDER_BONUS_PER_TRAIT;
  if (modifierStr === ROLL_MODIFIER.Carry) return chapterObj.context.lootBonus || 0;
  return 0;
}

export function matchRows(rowsArr, total) {
  return rowsArr.filter(([label]) => {
    const [low, high = low] = label.split('–').map(Number);
    return total >= low && total <= high;
  });
}

function rollLabel(rollObj) {
  const { name, die, value, modifier, target, outcome } = rollObj;
  const sign = modifier >= 0 ? '+' : '−';
  return `${name} ${value} ${sign} ${Math.abs(modifier)} (target ${target}), d20 ${die}${adjustedRollText(rollObj)} · ${outcome}`;
}

export function adjustedRollText({ die, adjusted }) {
  return includeMarkupIf(adjusted !== die, `, adjusted roll ${adjusted}`);
}

function getEntry(stepObj, labelStr) {
  const entry = findEntry(stepObj, labelStr);
  if (!entry) throw new Error('Choose a valid result.');
  return entry;
}

function findEntry(stepObj, labelStr) {
  return [...(stepObj.rows || []), ...(stepObj.special || []), ...(stepObj.legacyRows || [])]
    .find(([key]) => key === labelStr)?.[1];
}

function dieEntry({ step:stepObj, chapter:chapterObj, knight:knightObj, submission:submissionObj }) {
  validateTableRoll(stepObj, chapterObj, submissionObj);
  const { faces, plunder } = submissionObj;
  const modifier = submissionObj.tableBonus ?? statusModifier(knightObj, chapterObj, stepObj, submissionObj);
  const effective = faces.map((face) => face + modifier);
  const signedModifier = signedRollModifier(modifier);
  const rollDescription = faces.map((face, index) =>
    `d${stepObj.die} ${face}${includeMarkupIf(signedModifier, ` ${signedModifier} = ${effective[index]}`)}`
  ).join(', ');
  const rows = (stepObj.type === 'sample' ? tables[stepObj.target] : stepObj).rows;
  const choices = rollChoices(rows, effective);
  const candidate = choices[submissionObj.candidate ?? 0];
  if (!candidate) throw new Error('Choose one of the rolled results.');

  const isPlunder = stepObj.modifier === ROLL_MODIFIER.Plunder;
  const entry = isPlunder && plunder?.length ?
    { ...candidate.entry, checks:[...candidate.entry.checks, ...plunder.map((name) => ({ name, count:1 }))] } : candidate.entry;
  return { entry, label:candidate.key, choices, rollDescription,
    context:{ lootBonus:isPlunder ? modifier : chapterObj.context.lootBonus } };
}

function validateTableRoll(stepObj, chapterObj, submissionObj) {
  const { faces, beneficiaryStatus } = submissionObj;
  if (faces?.length !== stepObj.count || faces.some((face) => !isDieFace(face, stepObj.die))) {
    throw new Error('Enter each die result as a whole number in range.');
  }
  if (chapterObj.context.beneficiary && Object.hasOwn(STATUS_BONUSES, stepObj.modifier) &&
      !Object.values(KNIGHT_STATUS).includes(beneficiaryStatus)) {
    throw new Error('Choose the heir’s status for the table modifier.');
  }
}

function rollChoices(rowsArr, totalsArr) {
  const matches = [];
  const rulings = [];
  for (const [index, total] of totalsArr.entries()) {
    const rows = matchRows(rowsArr, total);
    if (rows.length) matches.push(...rows.map(([key, entry]) => ({ key, entry, index })));
    else rulings.push({ key:'GM ruling for ' + total, index, entry:{
      text:'The folio has no row for ' + total + '. Ask the GM.',
      next:[], effects:[], checks:[], ruling:true, outsideRows:true
    } });
  }
  return [...matches, ...rulings];
}

function isDieFace(value, sides) {
  return Number.isInteger(value) && value >= 1 && value <= sides;
}

function poolEntry({ step:stepObj, rolls:rollsArr, submission:submissionObj, table:tableObj }) {
  const successes = rollsArr.filter(({ outcome }) => outcome === 'Success' || outcome === 'Critical');
  const criticals = rollsArr.filter(({ outcome }) => outcome === 'Critical');
  const fumbles = rollsArr.filter(({ outcome }) => outcome === 'Fumble');
  const needsRuling = stepObj.failPenalty && rollsArr.some(({ outcome }) => outcome === 'Failure');
  const label = submissionObj.key || poolLabel(stepObj, { successes, criticals, fumbles });
  const picked = getEntry(stepObj, label);
  const extra = poolFollowups({ step:stepObj, table:tableObj, rolls:rollsArr, label, fumbles, criticals });
  const effects = stepObj.perSuccess
    ? [...picked.effects, ...successes.map(() => stepObj.perSuccess)]
    : picked.effects;
  const earned = stepObj.awardSuccess === false ? [] : successes.filter(({ name }) => abilityKind(name) !== 'Attribute')
    .map(({ name }) => ({ name, count:1 }));
  return { label, entry:{ ...picked, ruling:picked.ruling || needsRuling, effects, next:[...extra, ...picked.next],
    checks:[...picked.checks, ...earned] } };
}

function poolLabel(stepObj, { successes:successesArr, criticals:criticalsArr, fumbles:fumblesArr }) {
  if (fumblesArr.length && stepObj.special?.some(([key]) => key === 'Fumble')) return 'Fumble';
  if (criticalsArr.length && stepObj.special?.some(([key]) => key === 'Critical')) return 'Critical';
  return String(successesArr.length);
}

function poolFollowups({ step:stepObj, table:tableObj, rolls:rollsArr, label:labelStr, fumbles:fumblesArr, criticals:criticalsArr }) {
  const extra = [];
  if (stepObj.fumble) extra.push(...fumblesArr.map(() => stepObj.fumble));
  if (stepObj.criticalNext) extra.push(...criticalsArr.map(() => stepObj.criticalNext));
  if (tableObj.afterFailures && labelStr === '1') {
    for (const { name, outcome } of rollsArr) {
      if ((outcome === 'Failure' || outcome === 'Fumble') && tableObj.afterFailures[name]) {
        extra.push(tableObj.afterFailures[name]);
      }
    }
  }
  return extra;
}

export function preview(chapterObj, knightObj, submissionObj, challengeModifier = 0) {
  const step = stepFor(chapterObj, submissionObj.variant, submissionObj.alternative);
  if (step.type === 'context') throw new Error('Choose which situation applies.');
  if (step.type === 'die' || step.type === 'sample') return dieEntry({ step, chapter:chapterObj, knight:knightObj, submission:submissionObj });
  if (step.type === 'ability' || step.type === 'pool') return abilityEntry(step, tables[chapterObj.id], submissionObj);
  if (step.type === 'opposed') return challengeEntry(step, submissionObj, challengeModifier);
  return { label:submissionObj.key, entry:getEntry(step, submissionObj.key), rollDescription:submissionObj.key };
}

export function challengeSetup(groupObj, index) {
  const { chapters } = groupObj;
  let first = index;
  while (first > 0 && chapters[first].id === '28' && chapters[first].step) first--;
  const previous = chapters.slice(first, index);
  const [modifier, terms, wager, selectedWager] = [undefined,'terms','wager','wager-choice'].map((step) =>
    previous.find((chapter) => chapter.step === step)?.resolved);
  const fixedModifier = tables['28'].rows.find(([key]) => key === modifier?.label)?.[1].challengeModifier;
  const source = chapters[first].context.challengeSource ?? chapters[first - 1]?.id;
  const stakes = challengeStakes[source];
  return {
    modifier: fixedModifier ?? modifier?.effects.find(({ label }) => label === 'Challenge skill modifier')?.amount ?? 0,
    terms: terms?.text,
    wager: stakes?.wager ?? selectedWager?.text ?? wager?.text,
    ...(stakes ? { stakes } : {})
  };
}

function challengeSkills({ name, value }, modifier) {
  if (!name?.trim()) throw new Error('Name the knight’s weapon skill.');
  if (!Number.isSafeInteger(value) || value < 0 || !Number.isSafeInteger(value + modifier)) {
    throw new Error('Enter a valid whole number for the knight’s weapon skill.');
  }
  return [{ name:'Knight · ' + name, value, modifier:0 }, { name:'Opponent', value, modifier }];
}

function challengeRound(skillsArr, faces) {
  if (!Array.isArray(faces) || faces.length !== 2 || !faces.every((face) => isDieFace(face, 20))) {
    throw new Error('A challenge round needs two d20 results.');
  }
  const rolls = skillsArr.map(({ name, value, modifier }, index) => {
    const die = faces[index];
    const target = Math.max(0, Math.min(20, value + modifier));
    const adjusted = die + Math.max(0, value + modifier - 20);
    const isCritical = adjusted === target || (target === 20 && adjusted > 20);
    const outcome = isCritical ? 'Critical' : adjusted < target ? 'Success' : 'Failure';
    return { name, value, modifier, target, die, adjusted, outcome };
  });
  const rank = { Failure:0, Success:1, Critical:2 };
  const [knight, opponent] = rolls;
  const difference = rank[knight.outcome] - rank[opponent.outcome] ||
    (knight.outcome === 'Failure' ? 0 : knight.adjusted - opponent.adjusted);
  return { rolls, label:difference > 0 ? 'Won' : difference < 0 ? 'Lost' : 'Draw' };
}

export function rollChallenge(skillObj, modifier = 0, roll = rollDie) {
  const skills = challengeSkills(skillObj, modifier);
  if (skills.every(({ value, modifier }) => value + modifier <= 0)) {
    throw new Error('Both effective weapon skills are 0 or less. Ask the GM for a score that can win the challenge.');
  }
  const rounds = [];
  let label;
  do {
    const faces = [roll(20), roll(20)];
    rounds.push(faces);
    ({ label } = challengeRound(skills, faces));
  } while (label === 'Draw');
  return { ...skillObj, rounds };
}

function challengeEntry(stepObj, submissionObj, modifier) {
  const { challenge, key } = submissionObj;
  if (!challenge && ['Won','Lost','Other'].includes(key)) {
    const entry = key === 'Other' ? stepObj.legacyOther : getEntry(stepObj, key);
    return { label:key, entry:{ ...entry, ruling:true }, rollDescription:key };
  }
  if (!Array.isArray(challenge?.rounds) || !challenge.rounds.length) throw new Error('Roll both sides of the challenge.');
  const skills = challengeSkills(challenge, modifier);
  const rounds = challenge.rounds.map((faces) => challengeRound(skills, faces));
  const { label } = rounds.at(-1);
  if (label === 'Draw' || rounds.slice(0, -1).some((round) => round.label !== 'Draw')) {
    throw new Error('Only a drawn round can be rolled again.');
  }
  const rollDescription = rounds.map(({ rolls, label: roundLabel }, index) =>
    'Round ' + (index + 1) + ' · ' + roundLabel + '\n' + rolls.map(rollLabel).join('\n')).join('\n');
  return { label, entry:getEntry(stepObj, label), rollDescription };
}

function challengeOutcome({ entry:entryObj, label, stakes, followOnResult }) {
  const won = label === 'Won';
  const objective = stakes.objective;
  const text = won ? objective[0].toUpperCase() + objective.slice(1) + '.' : 'Failed to ' + objective + '.';
  const effects = [...entryObj.effects, { kind:'Event', label:'Wager · ' + stakes.wager }];
  const verdict = won ? undefined : stakes.verdict;
  if (verdict && !followOnResult?.onLossEffects?.some(({ label }) => label === verdict)) {
    effects.push({ kind:'Event', label:verdict });
  }
  return { ...entryObj, text, effects };
}

function abilityEntry(stepObj, tableObj, submissionObj) {
  const inputs = submissionObj.rolls || [];
  if (inputs.length !== (stepObj.rollsAllowed || 1)) throw new Error('Record all of the required ability rolls.');
  const rolls = inputs.map((input) => readAbilityRoll(input, stepObj.appearanceModifier));
  const picked = stepObj.type === 'ability' ? { label:rolls[0].outcome, entry:getEntry(stepObj, rolls[0].outcome) } :
    poolEntry({ step:stepObj, rolls, submission:submissionObj, table:tableObj });
  const criticalEffects = criticalGloryEffects(stepObj, rolls);
  const entry = criticalEffects.length ? { ...picked.entry, effects:[...picked.entry.effects, ...criticalEffects] } : picked.entry;
  return { ...picked, entry, rollDescription:rolls.map(rollLabel).join('\n'), rolls };
}

function criticalGloryEffects(stepObj, rollsArr) {
  if (!stepObj.critical) return [];
  return rollsArr.filter(({ outcome }) => outcome === 'Critical').map(({ name }) => ({
    kind:'Glory', label:'Glory', amount:stepObj.critical, criticalAbility:name
  }));
}

export function recordedEventEffects(chapterObj) {
  const { effects, rolls, submission, label } = chapterObj.resolved;
  if (!rolls?.length || effects.some(({ criticalAbility }) => criticalAbility)) return effects;
  const step = stepFor(chapterObj, submission?.variant, submission?.alternative);
  const bonuses = criticalGloryEffects(step, rolls);
  if (!bonuses.length) return effects;
  const row = findEntry(step, label);
  if (!row) return effects;
  const start = row.effects.length;
  // Identify bonuses already recorded by earlier versions without changing the saved awards.
  return effects.map((effect, index) => {
    const bonus = bonuses[index - start];
    return bonus && bonus.kind === effect.kind && bonus.amount === effect.amount
      ? { ...effect, criticalAbility:bonus.criticalAbility }
      : effect;
  });
}

function readAbilityRoll({ name:nameStr, value, modifier, die, appearance }, usesAppearance) {
  if (!nameStr || !Number.isInteger(value) || value < 0 || !Number.isInteger(modifier) || !isDieFace(die, 20)) {
    throw new Error('Enter a saved ability score, any modifier, and a d20 result from 1 to 20.');
  }
  const appBonus = usesAppearance && appearance !== undefined ? appearanceModifier(appearance) : 0;
  return { name:ability(nameStr), ...abilityRoll(value, modifier + appBonus, die) };
}

export function withOutcomeDice(chapterObj, resultObj, submissionObj, roll = rollDie) {
  const { entry, label } = resultObj;
  const candidate = submissionObj.candidate ?? 0;
  if (!entry.dice || submissionObj.outcomeDice?.[candidate]) return submissionObj;
  const previous = chapterObj.resolved?.label === label ? chapterObj.resolved.resolution?.effectFaces : undefined;
  let index = 0;
  const faces = entry.dice.flatMap(({ die, count }) => Array.from({ length:count }, () => {
    const saved = previous?.[index++];
    return isDieFace(saved, die) ? saved : roll(die);
  }));
  return { ...submissionObj, outcomeDice:{ ...submissionObj.outcomeDice, [candidate]:faces } };
}

export function outcomeRolls(entryObj, facesArr) {
  if (!Array.isArray(facesArr)) throw new Error('Invalid outcome dice.');
  let offset = 0;
  const rolls = (entryObj.dice || []).map(({ die, count, multiplier, add }) => {
    const dice = facesArr.slice(offset, offset + count);
    offset += count;
    if (dice.length !== count || dice.some((face) => !isDieFace(face, die))) throw new Error('Invalid outcome dice.');
    const total = dice.reduce((sum, face) => sum + face, 0) * multiplier + add;
    return { die, count, multiplier, add, faces:dice, total };
  });
  if (offset !== facesArr.length) throw new Error('Invalid outcome dice.');
  return rolls;
}

export function recordedOutcomeRolls(chapterObj) {
  const { label, submission, resolution } = chapterObj.resolved;
  if (!resolution?.effectFaces?.length) return [];
  const step = stepFor(chapterObj, submission?.variant, submission?.alternative);
  const entry = findEntry(step.type === 'sample' ? tables[step.target] : step, label);
  if (!entry?.dice) return [];
  try {
    return outcomeRolls(entry, resolution.effectFaces);
  } catch {
    // Older records may contain faces that no longer match the table's dice.
    return [];
  }
}

export function outcomeText(entryObj, facesArr) {
  const rolls = facesArr && outcomeRolls(entryObj, facesArr);
  let index = 0;
  return entryObj.text.replace(rollMarker, (marker) => rolls?.[index++]?.total ?? marker.slice(2, -2));
}

function finalEffects({ chapter:chapterObj, entry:entryObj, resolution:resolutionObj, label:labelStr, amounts:amountsArr }) {
  const forward = chapterObj.context.followOnResult;
  const isChallengeSetup = chapterObj.id === '28' && chapterObj.step !== 'outcome';
  const lossEffects = !isChallengeSetup && forward && !forward.wins.includes(labelStr) ? forward.onLossEffects || [] : [];
  const effects = [...entryObj.effects, ...lossEffects];
  entryObj.dice?.forEach(({ effect, sign }, index) => {
    if (!effect) return;
    const label = entryObj.nameEffect ? ability(resolutionObj.effectName?.trim() || '') : effect.label;
    if (!label) throw new Error('Name the affected ability.');
    effects.push({ ...effect, label, amount:amountsArr[index] * sign });
  });
  if (resolutionObj.note) effects.push({ kind:'Event', label:resolutionObj.note });
  if (resolutionObj.extra?.label) effects.push(resolutionObj.extra);
  const recorded = chapterObj.context.noGlory ? effects.filter((effect) => effect.kind !== 'Glory') : effects;
  const { beneficiary } = chapterObj.context;
  return beneficiary ? recorded.map((effect) => ({ ...effect, beneficiary })) : recorded;
}

function withContext(spec, contextObj) {
  const target = typeof spec === 'object' ? spec : { id: String(spec) };
  return { ...target, context: { ...contextObj, ...target.context } };
}

function nextSteps({ chapter:chapterObj, entry:entryObj, preview:previewObj, resolution:resolutionObj, amounts, stakes }) {
  const fixedChallengeWager = chapterObj.id === '28' && chapterObj.step === 'terms' && Boolean(stakes);
  const targets = fixedChallengeWager ? [{ id:'28', step:'outcome' }] : entryTargets(entryObj, resolutionObj, amounts);
  const forward = forwardResult(chapterObj, previewObj.label, targets);
  return forward.map((spec) => inheritChapterContext(chapterObj, previewObj, spec));
}

function entryTargets(entryObj, resolutionObj, amounts) {
  const targets = [...entryObj.next];
  if (entryObj.outsideRows && resolutionObj.followup) {
    const table = tables[resolutionObj.followup];
    if (!table || table.helper) throw new Error('Choose a table from the index.');
    targets.push(resolutionObj.followup);
  }
  if (entryObj.repeat) {
    return Array.from({ length:amounts[0] }, () => entryObj.repeat);
  }
  return targets;
}

function forwardResult(chapterObj, labelStr, targetsArr) {
  const { id, step, context } = chapterObj;
  const forward = context.followOnResult;
  if (!forward || !['19','20','21','28','25'].includes(id)) return targetsArr;
  if (id === '28' && step !== 'outcome') {
    return targetsArr.map((spec) => withContext(spec, { followOnResult:forward }));
  }
  if (forward.ask && id === '25' && !step) return [...targetsArr, 'deed-judge'];
  return [...targetsArr, ...(forward.wins.includes(labelStr) ? forward.onWin : forward.onLoss)];
}

function inheritChapterContext(chapterObj, previewObj, spec) {
  const target = typeof spec === 'object' ? spec : { id:String(spec) };
  const current = chapterObj.context;
  const isSameTable = target.id === chapterObj.id;
  const context = {};
  if (current.beneficiary) context.beneficiary = current.beneficiary;
  if (current.noGlory && (target.id === '5' || isSameTable)) context.noGlory = true;
  if (target.id === '28') {
    const source = isSameTable ? current.challengeSource : chapterObj.id;
    if (challengeStakes[source]) context.challengeSource = source;
  }
  if (!isSameTable) return withContext(target, context);

  if (target.id === '9') context.lootBonus = previewObj.context?.lootBonus ?? current.lootBonus;
  if (target.id === '41') {
    if (target.context?.carryModifier) context.modifier = current.modifier || 0;
    if (target.step === 'flirting' && current.instruction?.includes('+5 Status')) context.modifier = 5;
  }
  if (target.id === '25' && target.step === 'tilt') {
    const difficulty = target.context?.difficulty ?? current.difficulty ?? 0;
    const modifier = chapterObj.step === 'tilt'
      ? previewObj.rolls[0].modifier + TILT_SUCCESS_BONUS
      : (target.context?.modifier ?? current.modifier ?? 0) - difficulty;
    return withContext({ ...target, context:{ ...target.context, difficulty, modifier } }, context);
  }
  return withContext(target, context);
}

export function resolveChapter({ group: groupObj, index, knight: knightObj, submission: submissionObj, resolution: inputResolution }) {
  const current = groupObj.chapters[index];
  const { modifier, stakes } = current.id === '28' && current.step ? challengeSetup(groupObj, index) : {};
  const picked = preview(current, knightObj, submissionObj, modifier);
  const hasStakedOutcome = current.id === '28' && current.step === 'outcome' && stakes && ['Won','Lost'].includes(picked.label);
  const entry = hasStakedOutcome ? challengeOutcome({ ...picked, stakes, followOnResult:current.context.followOnResult }) : picked.entry;
  if ((entry.ruling || stepFor(current, submissionObj.variant, submissionObj.alternative).type === 'manual') && !inputResolution.note) throw new Error('Record the Gamemaster’s ruling.');
  const effectFaces = entry.dice ? inputResolution.effectFaces ??
    withOutcomeDice(current, picked, submissionObj).outcomeDice[submissionObj.candidate ?? 0] : undefined;
  const resolutionObj = entry.dice ? { ...inputResolution, effectFaces } : inputResolution;
  const amounts = entry.dice ? outcomeRolls(entry, effectFaces).map(({ total }) => total) : [];
  const effects = finalEffects({ chapter:current, entry, resolution:resolutionObj, label:picked.label, amounts });
  const awarded = awardedChecks({ chapter:current, entry, resolution:resolutionObj, knight:knightObj });
  const forward = current.context.followOnResult;
  const handoff = forward?.wins.includes(picked.label) ? forward.onWinHandoff : undefined;
  const nextArr = handoff ? [] : nextSteps({ chapter:current, entry, preview:picked, resolution:resolutionObj, amounts, stakes });
  const queue = [...nextArr, ...current.remaining];
  if (queue.length > 250 || groupObj.chapters.length > 250) throw new Error('Use a Gamemaster ruling to close this unusually long event.');
  const { outcomeDice, ...submission } = submissionObj;
  const signature = JSON.stringify({ submission, resolution: resolutionObj });
  delete current.pending;
  if (current.resolved?.signature === signature) return current.resolved;
  const text = outcomeText(entry, effectFaces);
  current.resolved = {
    label: picked.label, text: handoff ? text + ' ' + handoff : text, rolls: picked.rolls, rollDescription: picked.rollDescription,
    effects, checks: awarded, submission, resolution: resolutionObj, signature
  };
  groupObj.chapters.splice(index + 1);
  if (queue.length) groupObj.chapters.push(chapter(queue[0], queue.slice(1)));
  return current.resolved;
}

export function records(recordObj) {
  return Object.values(recordObj.years).flatMap((year) => {
    const events = yearRecords(year);
    return [...events, ...experienceChanges(year, events), ...agingChanges(recordObj, year)];
  });
}

function awardedChecks({ chapter:chapterObj, entry:entryObj, resolution:resolutionObj, knight:knightObj }) {
  const checkSlots = entryObj.checks.flatMap((check) => Array(check.count).fill(check));
  const awards = resolutionObj.awardFields || resolutionObj.checks || [];
  for (const [index, { options }] of checkSlots.entries()) {
    if (options && !options.includes(awards[index])) {
      throw new Error(`Choose an experience check from ${options.join(' or ')}.`);
    }
  }
  return awards.flatMap((name, index) => {
    if (!name || abilityKind(name) === 'Attribute') return [];
    const beneficiary = chapterObj.context.beneficiary;
    const label = beneficiary ? ability(name) : knightAbilityName(knightObj, name);
    const customKinds = beneficiary ? {} : knightObj.customAbilities || {};
    const kind = Object.hasOwn(customKinds, label) ? customKinds[label] :
      (resolutionObj.awardFields && checkSlots[index]?.kind) || abilityKind(label);
    return [{ name:label, kind, beneficiary }];
  });
}

export function yearRecords(yearObj) {
  const events = yearObj.groups.flatMap((group) => group.chapters.flatMap((chapterObj) => chapterRecords(yearObj.year, chapterObj)));
  const checks = Object.entries(yearObj.manualChecks || {}).map(([label, abilityKind]) => ({
    id:'manual:' + yearObj.year + ':' + experienceCheckId({ label }), year:yearObj.year,
    table:'Sheet', kind:'Check', label, abilityKind, isManual:true
  }));
  return [...events, ...checks];
}

function chapterRecords(year, chapterObj) {
  const resolved = chapterObj.resolved;
  if (!resolved) return [];
  const source = { year, table:tables[chapterObj.id].title, result:resolved.text };
  const effects = recordedEventEffects(chapterObj).map((effect, index) => ({ ...source, ...effect, id:chapterObj.idempotencyKey + ':effect:' + index }));
  const occurrences = new Map();
  const checks = resolved.checks.filter(({ name }) => abilityKind(name) !== 'Attribute').map(({ name, kind, beneficiary }) => {
    const sequence = (occurrences.get(name) || 0) + 1;
    occurrences.set(name, sequence);
    return { ...source, kind:'Check', abilityKind:kind, label:name, beneficiary,
      id:[chapterObj.idempotencyKey, resolved.label, name, sequence].join(':') };
  });
  return [...effects, ...checks];
}

export function totals(recordObj, startingScoreFn = () => undefined) {
  const { knight } = recordObj;
  const abilities = Object.assign(Object.create(null), knight.abilities);
  const sums = { abilities, glory: knight.glory, pounds: knight.pounds, denarii: knight.denarii };
  for (const effect of records(recordObj)) {
    if (effect.amount === undefined || effect.beneficiary) continue;
    if (effect.kind === 'Ability') {
      const baseline = abilities[effect.label] ?? startingScoreFn(effect.label);
      if (baseline !== undefined || effect.amount >= 0) abilities[effect.label] = (baseline || 0) + effect.amount;
      if (!sums.death && baseline > 0 && abilities[effect.label] <= 0 && knightAttributes.includes(effect.label)) {
        sums.death = { attribute:effect.label, year:effect.year, source:effect.id };
      }
    }
    if (effect.kind === 'Glory') sums.glory += effect.amount;
    if (effect.kind === 'Money') sums[effect.unit === 'd' ? 'denarii' : 'pounds'] += effect.amount;
  }
  const fatalAttribute = knightAttributes.find((name) => abilities[name] <= 0);
  if (!sums.death && fatalAttribute) sums.death = { attribute:fatalAttribute };
  return sums;
}

export function setScore(recordObj, nameStr, score, excludeSourceStr) {
  saveBaseScore({ record:recordObj, name:nameStr, score, excludeSource:excludeSourceStr, scoreField:'abilities' });
}

export function heirScores(recordObj) {
  const scores = Object.assign(Object.create(null), recordObj.knight.heirAbilities);
  for (const { beneficiary, kind, label, amount } of records(recordObj)) {
    if (beneficiary === 'Heir' && kind === 'Ability' && amount !== undefined && (scores[label] !== undefined || amount >= 0)) {
      scores[label] = (scores[label] || 0) + amount;
    }
  }
  return scores;
}

export function setHeirScore(recordObj, nameStr, score, excludeSourceStr) {
  saveBaseScore({
    record:recordObj, name:nameStr, score, excludeSource:excludeSourceStr, scoreField:'heirAbilities', beneficiary:'Heir'
  });
}

function saveBaseScore({ record:recordObj, name:nameStr, score, excludeSource:excludeSourceStr, scoreField:scoreFieldStr, beneficiary:beneficiaryStr }) {
  const knight = recordObj.knight;
  const name = beneficiaryStr ? ability(nameStr.trim()) : knightAbilityName(knight, nameStr.trim());
  if (!name || !Number.isSafeInteger(score) || score < 0) throw new Error('Enter an ability and a non-negative whole-number score.');
  const delta = abilityDelta(recordObj, { name, beneficiary:beneficiaryStr, excludeSource:excludeSourceStr });
  knight[scoreFieldStr] = { ...knight[scoreFieldStr], [name]:score - delta };
}

function knightAbilityName(knightObj, nameStr) {
  const key = nameStr.toLowerCase();
  return Object.keys(knightObj.customAbilities || {}).find((name) => name.toLowerCase() === key) || ability(nameStr);
}

function abilityDelta(recordObj, { name:nameStr, beneficiary:beneficiaryStr, excludeSource:excludeSourceStr }) {
  return records(recordObj).filter(({ kind, label, id, beneficiary:owner }) =>
    kind === 'Ability' && label === nameStr && owner === beneficiaryStr && (!excludeSourceStr || !id.startsWith(excludeSourceStr)))
    .reduce((sum, entry) => sum + entry.amount, 0);
}

export function nextCursor(yearObj, groupIndex, chapterIndex) {
  const groups = yearObj.groups;
  if (groups[groupIndex].chapters[chapterIndex + 1]) return [groupIndex, chapterIndex + 1];
  const next = groups.findIndex((group, index) => index > groupIndex && !groupIsFinished(group));
  if (next >= 0) return [next, groups[next].chapters.length - 1];
  const earlier = groups.findIndex((group) => !groupIsFinished(group));
  return earlier >= 0 ? [earlier, groups[earlier].chapters.length - 1] : [-1, -1];
}

export const groupIsFinished = (groupObj) => !!groupObj.chapters.at(-1)?.resolved;
export const yearIsFinished = (yearObj) => yearObj.groups.every(groupIsFinished);

export function describeEffect(effect) {
  const owner = includeMarkupIf(effect.beneficiary, `${effect.beneficiary} · `);
  if (effect.amount === undefined) return owner + effect.label;
  const sign = effect.amount >= 0 ? '+' : '−';
  const unit = effect.unit || '';
  const spaceBeforeLabel = includeMarkupIf(!unit || unit === 'd', ' ');
  const reason = includeMarkupIf(effect.criticalAbility, ` for a critical in ${effect.criticalAbility}`);
  return `${owner}${sign}${Math.abs(effect.amount)}${unit}${spaceBeforeLabel}${effect.label}${reason}`;
}
