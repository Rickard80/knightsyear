import { blankRecord, challengeSetup, knightName, outcomeText, preview } from '../domain/playbook.mjs';
import { migrateHouseholdSkills } from '../domain/household-skills.mjs';
import { KNIGHT_STATUS } from '../domain/campaign-options.mjs';
import { TILT_SUCCESS_BONUS } from '../domain/roll-modifiers.mjs';
import { stepById } from '../domain/winter-phase.mjs';
import { abilityKind, customAbilityKinds, tables } from '../domain/tables.mjs';

export const storageKey = 'pendragon-yearbook-v1';

export function loadRecord(storageObj) {
  const raw = storageObj.getItem(storageKey);
  return raw ? parseRecord(raw) : blankRecord();
}

function parseRecord(rawStr) {
  let candidate;
  try {
    candidate = JSON.parse(rawStr);
  } catch {
    throw new Error('The saved record is not valid JSON.');
  }
  if (!isRecord(candidate)) throw new Error('Saved data could not be read.');
  const years = Object.entries(candidate.years);
  if (!years.every(([keyStr, yearObj]) => isYear(yearObj) && keyStr === String(yearObj.year))) {
    throw new Error('Saved chapters or Winter Phase entries could not be read.');
  }
  migrateRecord(candidate);
  if (!hasValidPendingResults(candidate)) throw new Error('A saved event roll could not be read.');
  return candidate;
}

function migrateRecord(candidateObj) {
  const { knight } = candidateObj;
  if (knight && Object.hasOwn(knight, 'surname')) {
    knight.firstName ??= knight.surname;
    delete knight.surname;
  }
  if (knight?.household) migrateHouseholdSkills(knight.household);
  for (const year of Object.values(candidateObj.years)) {
    const household = year.phase?.rolls?.household?.fields;
    if (household) migrateHouseholdSkills(household);
    for (const group of year.groups) {
      const chapter = group.chapters.at(-1);
      if (chapter.id === '28' && chapter.step === 'wager' && !chapter.resolved && !chapter.pending &&
          challengeSetup(group, group.chapters.length - 1).stakes) {
        chapter.step = 'outcome';
      }
      if (chapter.id === '25' && chapter.step === 'tilt' && !chapter.resolved && !chapter.pending) {
        const previous = group.chapters.at(-2);
        const roll = previous?.resolved?.rolls?.[0];
        if (previous?.id === '25' && previous.step === 'tilt' && roll?.outcome === 'Success') {
          chapter.context.modifier = roll.modifier + TILT_SUCCESS_BONUS;
        }
      }
    }
  }
}

export function importKnightRecord(rawStr) {
  const record = parseRecord(rawStr);
  const { knight } = record;
  if (!knight || typeof knight.firstName !== 'string' || !knight.firstName.trim() ||
      typeof knight.title !== 'string' || ![KNIGHT_STATUS.Knight, KNIGHT_STATUS.Landed].includes(knight.status) ||
      ![knight.glory, knight.pounds, knight.denarii, ...Object.values(knight.abilities), ...Object.values(knight.heirAbilities ?? {})].every(Number.isFinite)) {
    throw new Error('Choose a JSON file exported from a knight’s playbook.');
  }
  return record;
}

export function knightExportFilename(recordObj, date = new Date()) {
  const name = knightName(recordObj.knight).normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  const years = Object.values(recordObj.years);
  const lastYear = years.length ? Math.max(...years.map(({ year }) => year)) : 'no-year';
  const timestamp = [date.getFullYear() % 100, date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('');
  return `${name}-${lastYear}-${timestamp}.json`;
}

export function saveRecord(storageObj, recordObj) {
  storageObj.setItem(storageKey, JSON.stringify(recordObj));
}

function isRecord(candidateObj) {
  if (candidateObj?.version !== 1 || !isObject(candidateObj.years)) return false;
  const { knight, years, activeYear } = candidateObj;
  if (knight === null) return activeYear === null && Object.keys(years).length === 0;
  if (!isObject(knight) || !isObject(knight.abilities) || !isObject(knight.cleared)) return false;
  if (!isAbilityKindMap(knight.customAbilities, customAbilityKinds)) return false;
  if (knight.heirAbilities !== undefined && !isObject(knight.heirAbilities)) return false;
  if (knight.household !== undefined && !isStringMap(knight.household)) return false;
  return activeYear === null || Object.hasOwn(years, activeYear);
}

function isYear(yearObj) {
  return Number.isSafeInteger(yearObj?.year) && Array.isArray(yearObj.groups) && yearObj.groups.length > 0 &&
    yearObj.groups.every(isGroup) && isCursor(yearObj) && isPhase(yearObj.phase) &&
    isAbilityKindMap(yearObj.manualChecks, [...customAbilityKinds, 'Passion']);
}

function isAbilityKindMap(value, kindsArr) {
  return value === undefined || (isObject(value) && Object.entries(value).every(([name, kind]) =>
    name.trim() && abilityKind(name.trim()) !== 'Attribute' && kindsArr.includes(kind)));
}

function isPhase(phaseObj) {
  if (phaseObj === undefined) return true;
  if (!isObject(phaseObj)) return false;
  if (phaseObj.active !== undefined && !stepById(phaseObj.active)) return false;
  const entries = phaseObj.entries;
  if (entries !== undefined && (!isObject(entries) || !Object.values(entries).every(isPhaseEntry))) return false;
  return isPhaseRolls(phaseObj.rolls);
}

function isPhaseEntry(entryObj) {
  return isObject(entryObj) && typeof entryObj.note === 'string' && typeof entryObj.complete === 'boolean';
}

function isPhaseRolls(rollsObj) {
  if (rollsObj === undefined) return true;
  return isObject(rollsObj) && Object.values(rollsObj).every((roll) =>
    isStringMap(roll?.fields) &&
    (roll.results === undefined || (Array.isArray(roll.results) && roll.results.every(isPhaseResult))));
}

function isPhaseResult(result) {
  return isObject(result) && [result.id, result.signature, result.title, result.detail].every((value) => typeof value === 'string');
}

function isStringMap(value) {
  return isObject(value) && Object.values(value).every((entry) => typeof entry === 'string');
}

function isGroup(groupObj) {
  return Object.hasOwn(tables, groupObj?.id) && Array.isArray(groupObj.chapters) &&
    groupObj.chapters.length > 0 && groupObj.chapters.every(isChapter);
}

function isChapter(chapterObj) {
  if (!isObject(chapterObj) || !hasKnownStep(chapterObj.id, chapterObj.step)) return false;
  const { context, remaining, pending, resolved, idempotencyKey } = chapterObj;
  return typeof idempotencyKey === 'string' && isContext(context) &&
    Array.isArray(remaining) && remaining.every(isChapterTarget) &&
    (pending == null || isSubmission(pending)) &&
    (resolved == null || isResolvedChapter(resolved));
}

function hasKnownStep(idStr, stepStr) {
  return typeof idStr === 'string' && Object.hasOwn(tables, idStr) &&
    (!stepStr || (typeof stepStr === 'string' && Object.hasOwn(tables[idStr].steps, stepStr)));
}

function isChapterTarget(target) {
  if (typeof target === 'string' || typeof target === 'number') return hasKnownStep(String(target));
  return isObject(target) && hasKnownStep(target.id, target.step) &&
    (target.context === undefined || isContext(target.context));
}

function isContext(contextObj) {
  if (!isObject(contextObj)) return false;
  if (contextObj.instruction !== undefined && typeof contextObj.instruction !== 'string') return false;
  const followup = contextObj.followOnResult;
  return followup === undefined || (isObject(followup) &&
    Array.isArray(followup.wins) && followup.wins.every((label) => typeof label === 'string') &&
    Array.isArray(followup.onWin) && followup.onWin.every(isChapterTarget) &&
    Array.isArray(followup.onLoss) && followup.onLoss.every(isChapterTarget) &&
    (followup.onLossEffects === undefined || (Array.isArray(followup.onLossEffects) && followup.onLossEffects.every(isRecordedEffect))));
}

function isResolvedChapter(resolvedObj) {
  if (!isObject(resolvedObj)) return false;
  const { text, label, effects, checks, submission, rolls, rollDescription, resolution } = resolvedObj;
  return typeof text === 'string' && typeof label === 'string' &&
    (rollDescription === undefined || typeof rollDescription === 'string') &&
    isSubmission(submission) && Array.isArray(effects) && effects.every(isRecordedEffect) &&
    Array.isArray(checks) && checks.every((check) => isObject(check) && typeof check.name === 'string') &&
    (rolls === undefined || (Array.isArray(rolls) && rolls.every(isRecordedAbilityRoll))) &&
    (resolution === undefined || isResolution(resolution));
}

function isSubmission(submissionObj) {
  if (!isObject(submissionObj)) return false;
  const { variant, key, faces, plunder, rolls, candidate, challenge, outcomeDice } = submissionObj;
  return (variant === undefined || typeof variant === 'string') &&
    (key === undefined || typeof key === 'string') &&
    (faces === undefined || isDiceList(faces)) &&
    (plunder === undefined || (Array.isArray(plunder) && plunder.every((name) => typeof name === 'string'))) &&
    (rolls === undefined || (Array.isArray(rolls) && rolls.every(isEnteredAbilityRoll))) &&
    (candidate === undefined || (Number.isSafeInteger(candidate) && candidate >= 0)) &&
    (challenge === undefined || (isObject(challenge) && typeof challenge.name === 'string' &&
      Number.isFinite(challenge.value) && Array.isArray(challenge.rounds) && challenge.rounds.every(isDiceList))) &&
    (outcomeDice === undefined || (isObject(outcomeDice) && Object.values(outcomeDice).every(isDiceList)));
}

function isDiceList(facesArr) {
  return Array.isArray(facesArr) && facesArr.every((face) => Number.isSafeInteger(face) && face > 0);
}

function isEnteredAbilityRoll(rollObj) {
  return isObject(rollObj) && typeof rollObj.name === 'string' &&
    [rollObj.value, rollObj.modifier, rollObj.die].every(Number.isFinite);
}

function isRecordedEffect(effectObj) {
  return isObject(effectObj) && typeof effectObj.kind === 'string' && typeof effectObj.label === 'string' &&
    (effectObj.amount === undefined || Number.isFinite(effectObj.amount));
}

function isRecordedAbilityRoll(rollObj) {
  return isObject(rollObj) && typeof rollObj.name === 'string' && typeof rollObj.outcome === 'string' &&
    [rollObj.value, rollObj.modifier, rollObj.target, rollObj.die, rollObj.adjusted].every(Number.isFinite);
}

function isResolution(resolutionObj) {
  return isObject(resolutionObj) && (resolutionObj.note === undefined || typeof resolutionObj.note === 'string') &&
    (resolutionObj.awardFields === undefined || (Array.isArray(resolutionObj.awardFields) &&
      resolutionObj.awardFields.every((name) => typeof name === 'string')));
}

function hasValidPendingResults(recordObj) {
  try {
    for (const year of Object.values(recordObj.years)) {
      for (const group of year.groups) {
        for (const [index, chapter] of group.chapters.entries()) {
          if (!chapter.pending) continue;
          const modifier = chapter.id === '28' && chapter.step ? challengeSetup(group, index).modifier : undefined;
          const result = preview(chapter, recordObj.knight, chapter.pending, modifier);
          const faces = chapter.pending.outcomeDice?.[chapter.pending.candidate ?? 0];
          if (faces !== undefined) outcomeText(result.entry, faces);
        }
      }
    }
    return true;
  } catch {
    return false;
  }
}

function isCursor({ cursor:cursorArr, groups:groupsArr }) {
  if (!Array.isArray(cursorArr) || cursorArr.length !== 2 || !cursorArr.every(Number.isInteger)) return false;
  const [group, chapter] = cursorArr;
  return (group === -1 && chapter === -1) || Boolean(groupsArr[group]?.chapters[chapter]);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
