import { createKnight, records, setScore, totals } from '../domain/playbook.mjs';
import { trace } from '../platform/trace.mjs';

export function registerKnight(recordObj, dataObj) {
  requireSurname(dataObj.surname);
  recordObj.knight = createKnight(dataObj);
  const { title, surname, status } = recordObj.knight;
  trace('knight created', { knight:title + ' ' + surname, status });
}

export function updateIdentity(recordObj, dataObj, isRoundTable) {
  requireSurname(dataObj.surname);
  Object.assign(recordObj.knight, dataObj, { surname:dataObj.surname.trim(), roundTable:isRoundTable });
  trace('knight sheet updated', { ...dataObj, roundTable:isRoundTable });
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

function requireSurname(surnameStr) {
  if (!surnameStr.trim()) throw new Error('Enter a surname.');
}
