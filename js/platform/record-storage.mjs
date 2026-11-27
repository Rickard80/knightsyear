import { blankRecord } from '../domain/playbook.mjs';
import { tables } from '../domain/tables.mjs';

export const storageKey = 'pendragon-yearbook-v1';

export function loadRecord(storageObj) {
  const raw = storageObj.getItem(storageKey);
  if (!raw) return blankRecord();
  const candidate = JSON.parse(raw);
  if (!isRecord(candidate)) throw new Error('Saved data could not be read.');
  if (!Object.values(candidate.years).every(isYear)) throw new Error('Saved chapters could not be read.');
  const { knight } = candidate;
  if (knight && Object.hasOwn(knight, 'surname')) {
    knight.firstName ??= knight.surname;
    delete knight.surname;
  }
  return candidate;
}

export function saveRecord(storageObj, recordObj) {
  storageObj.setItem(storageKey, JSON.stringify(recordObj));
}

function isRecord(candidateObj) {
  if (candidateObj?.version !== 1 || !isObject(candidateObj.years)) return false;
  const { knight, years, activeYear } = candidateObj;
  if (knight === null) return activeYear === null && Object.keys(years).length === 0;
  if (!isObject(knight) || !isObject(knight.abilities) || !isObject(knight.cleared)) return false;
  return activeYear === null || Object.hasOwn(years, activeYear);
}

function isYear(yearObj) {
  return Number.isSafeInteger(yearObj?.year) && Array.isArray(yearObj.groups) && yearObj.groups.length > 0 &&
    yearObj.groups.every(isGroup) && isCursor(yearObj);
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
