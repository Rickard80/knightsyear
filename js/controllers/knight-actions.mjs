import { createKnight, knightName, records, setScore, totals } from '../domain/playbook.mjs';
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

export function updatePendingCheck(recordObj, nameStr, isPending) {
  for (const { id, kind, label, beneficiary } of records(recordObj)) {
    if (kind !== 'Check' || beneficiary || label !== nameStr) continue;
    if (isPending) delete recordObj.knight.cleared[id];
    else recordObj.knight.cleared[id] = true;
  }
  trace('pending experience changed', { ability:nameStr, pending:isPending });
}

function requireFirstName(firstNameStr) {
  if (!firstNameStr?.trim()) throw new Error('Enter a first name.');
}
