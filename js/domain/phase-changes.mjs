import { includeMarkupIf } from '../utils/text.mjs';
import { REGULAR_AGING_AGE } from './campaign-options.mjs';
import { extraAgingRoll, tables } from './tables.mjs';

export function experienceCheckId({ label, beneficiary }) {
  return JSON.stringify([beneficiary || '', label.toLowerCase()]);
}

export function usedExperienceCheck(yearObj, checkObj) {
  const experience = yearObj?.phase?.rolls?.experience;
  if (!experience) return undefined;
  const id = experienceCheckId(checkObj);
  return experience.results?.find((result) => result.id === id);
}

export function experienceChanges(yearObj, eventsArr) {
  const changes = new Map();
  for (const check of eventsArr) {
    if (check.kind !== 'Check') continue;
    const result = usedExperienceCheck(yearObj, check);
    if (!result?.increase || changes.has(result.id)) continue;
    changes.set(result.id, {
      id:'experience:' + yearObj.year + ':' + result.id, year:yearObj.year, table:'Experience Rolls',
      kind:'Ability', abilityKind:check.abilityKind, label:check.label, beneficiary:check.beneficiary,
      amount:result.increase, result:result.detail
    });
  }
  return [...changes.values()];
}

export function ageInYear(birthYear, year) {
  const birth = Number(birthYear);
  return Number.isSafeInteger(birth) && birth > 0 && birth <= year ? year - birth : undefined;
}

export function visibleAge(age) {
  return age <= 200 ? age : undefined;
}

export function agingRollRows(recordObj, yearObj) {
  const age = ageInYear(recordObj.knight?.birthYear, yearObj.year);
  if (age === undefined) return [];
  const regular = age >= REGULAR_AGING_AGE ? [{ id:'age', values:[true] }] : [];
  const extra = extraAgingRolls(yearObj).map(({ id, table }) => ({ id, name:'Extra roll · ' + table, values:[true] }));
  return [...regular, ...extra];
}

export function extraAgingRolls(yearObj) {
  return yearObj.groups.flatMap(({ chapters }) => chapters.flatMap(({ id, idempotencyKey, resolved }) =>
    resolved?.effects.some(({ kind, beneficiary }) => kind === extraAgingRoll.kind && !beneficiary)
      ? [{ id:idempotencyKey, table:tables[id].title }] : []));
}

export function agingChangeId(year, rollIdStr, labelStr) {
  const roll = includeMarkupIf(rollIdStr !== 'age', `${rollIdStr}:`);
  return `aging:${year}:${roll}${labelStr}`;
}

export function agingChanges(recordObj, yearObj) {
  const results = yearObj.phase?.rolls?.aging?.results;
  if (!results?.length) return [];
  const active = new Set(agingRollRows(recordObj, yearObj).map(({ id }) => id));
  return results.filter(({ id, signature }) => active.has(id) && signature === '[true]').flatMap((result) =>
    Object.entries(result.losses || {}).map(([label, loss]) => ({
      id:agingChangeId(yearObj.year, result.id, label), year:yearObj.year, table:'Aging Your Knight',
      kind:'Ability', abilityKind:'Attribute', label, amount:-loss, result:result.detail
    }))
  );
}

