import { PHASE_ROLL } from '../domain/campaign-options.mjs';
import { experienceCheckId, usedExperienceCheck } from '../domain/phase-changes.mjs';
import { experienceChecks } from '../domain/phase-rolls.mjs';
import { createKnight, knightName, records, setScore, totals } from '../domain/playbook.mjs';
import { ability, abilityKind, customAbilityKinds } from '../domain/tables.mjs';
import { currentPhaseStep, phaseEntry, savePhaseEntry, selectPhaseStep } from '../domain/winter-phase.mjs';
import { trace } from '../platform/trace.mjs';

export function registerKnight(recordObj, dataObj) {
  requireFirstName(dataObj.firstName);
  recordObj.knight = createKnight(dataObj);
  trace('knight created', { knight:knightName(recordObj.knight), status:recordObj.knight.status });
}

export function updateIdentity(recordObj, nameStr, value) {
  const knight = recordObj.knight;
  const updatedValue = nameStr === 'firstName' ? value.trim() : value;
  if (knight[nameStr] === updatedValue) return false;
  knight[nameStr] = updatedValue;
  trace('knight identity updated', { knight:knightName(knight), status:knight.status });
  return true;
}

export function updateTotals(recordObj, dataObj) {
  const current = totals(recordObj);
  const adjusted = { glory:Number(dataObj.glory), pounds:Number(dataObj.pounds), denarii:Number(dataObj.denarii) };
  for (const key of Object.keys(adjusted)) recordObj.knight[key] += adjusted[key] - current[key];
  trace('treasury and Glory updated', { year:recordObj.activeYear, ...adjusted });
}

export function updateAbility(recordObj, nameStr, value) {
  setScore(recordObj, nameStr, value);
  trace('ability saved on sheet', { ability:nameStr, value });
}

export function addCustomAbility(recordObj, { name:nameStr, kind:kindStr, score:scoreStr }) {
  const name = ability(nameStr.trim());
  if (!name || abilityKind(name) === 'Attribute' || !customAbilityKinds.includes(kindStr)) {
    throw new Error('Enter a valid trait or skill name.');
  }
  const labels = Object.keys(totals(recordObj).abilities).concat(
    records(recordObj).filter(({ kind, beneficiary }) => kind === 'Check' && !beneficiary).map(({ label }) => label));
  if (labels.some((label) => label.toLowerCase() === name.toLowerCase())) {
    throw new Error('This ability is already on the Knight Sheet.');
  }
  if (!scoreStr.trim()) throw new Error('Enter a starting score.');
  updateAbility(recordObj, name, Number(scoreStr));
  const knight = recordObj.knight;
  knight.customAbilities = { ...knight.customAbilities, [name]:kindStr };
  return name;
}

export function updatePendingCheck(recordObj, nameStr, isPending) {
  const { knight, years, activeYear } = recordObj;
  const year = years[activeYear];
  if (!year || abilityKind(nameStr) === 'Attribute') return false;
  const checkId = experienceCheckId({ label:nameStr });
  const check = experienceChecks(year, knight).find(({ id }) => id === checkId);
  if (check?.hasEventAward || usedExperienceCheck(year, { label:nameStr }) || Boolean(check) === isPending) return false;
  if (isPending) {
    const pastCheck = records(recordObj).findLast(({ label, kind, beneficiary }) =>
      label === nameStr && kind === 'Check' && !beneficiary);
    if (!pastCheck && !Object.hasOwn(totals(recordObj).abilities, nameStr)) return false;
    const kind = Object.hasOwn(knight.customAbilities || {}, nameStr) ? knight.customAbilities[nameStr] :
      pastCheck?.abilityKind || abilityKind(nameStr);
    year.manualChecks = { ...year.manualChecks, [nameStr]:kind };
    const entry = phaseEntry(year, PHASE_ROLL.Experience);
    if (entry.complete) {
      const activeStep = currentPhaseStep(year).id;
      savePhaseEntry(year, { id:PHASE_ROLL.Experience, note:entry.note, complete:false });
      selectPhaseStep(year, activeStep);
    }
  } else {
    delete year.manualChecks[nameStr];
    const fields = year.phase?.rolls?.[PHASE_ROLL.Experience]?.fields;
    if (fields) delete fields[checkId];
  }
  trace('pending experience changed', { ability:nameStr, pending:isPending });
  return true;
}

function requireFirstName(firstNameStr) {
  if (!firstNameStr?.trim()) throw new Error('Enter a first name.');
}
