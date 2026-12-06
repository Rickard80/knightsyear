import { blankRecord, challengeSetup, knightName } from '../domain/playbook.mjs';
import { migrateHouseholdSkills } from '../domain/household-skills.mjs';
import { tables } from '../domain/tables.mjs';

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
  if (!Object.values(candidate.years).every(isYear)) throw new Error('Saved chapters could not be read.');
  const { knight } = candidate;
  if (knight && Object.hasOwn(knight, 'surname')) {
    knight.firstName ??= knight.surname;
    delete knight.surname;
  }
  if (knight?.household) migrateHouseholdSkills(knight.household);
  for (const year of Object.values(candidate.years)) {
    const household = year.phase?.rolls?.household?.fields;
    if (household) migrateHouseholdSkills(household);
    for (const group of year.groups) {
      const chapter = group.chapters.at(-1);
      if (chapter.id === '28' && chapter.step === 'wager' && !chapter.resolved && !chapter.pending &&
          challengeSetup(group, group.chapters.length - 1).stakes) {
        chapter.step = 'outcome';
      }
    }
  }
  return candidate;
}

export function importKnightRecord(rawStr) {
  const record = parseRecord(rawStr);
  const { knight } = record;
  const validYears = Object.entries(record.years).every(([key, year]) => key === String(year.year));
  if (!knight || typeof knight.firstName !== 'string' || !knight.firstName.trim() ||
      typeof knight.title !== 'string' || !['Knight','Landed'].includes(knight.status) ||
      ![knight.glory, knight.pounds, knight.denarii, ...Object.values(knight.abilities)].every(Number.isFinite) || !validYears) {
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
  if (knight.household !== undefined && !isStringMap(knight.household)) return false;
  return activeYear === null || Object.hasOwn(years, activeYear);
}

function isYear(yearObj) {
  return Number.isSafeInteger(yearObj?.year) && Array.isArray(yearObj.groups) && yearObj.groups.length > 0 &&
    yearObj.groups.every(isGroup) && isCursor(yearObj) && isPhaseRolls(yearObj.phase?.rolls);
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
  if (!Object.hasOwn(tables, chapterObj?.id)) return false;
  const { id, step, context, remaining, resolved } = chapterObj;
  return (!step || Object.hasOwn(tables[id].steps, step)) && isObject(context) && Array.isArray(remaining) &&
    (!resolved || (Array.isArray(resolved.effects) && Array.isArray(resolved.checks) && isObject(resolved.submission)));
}

function isCursor({ cursor:cursorArr, groups:groupsArr }) {
  if (!Array.isArray(cursorArr) || cursorArr.length !== 2 || !cursorArr.every(Number.isInteger)) return false;
  const [group, chapter] = cursorArr;
  return (group === -1 && chapter === -1) || Boolean(groupsArr[group]?.chapters[chapter]);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
