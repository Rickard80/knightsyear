export function experienceCheckId({ label, beneficiary }) {
  return JSON.stringify([beneficiary || '', label.toLowerCase()]);
}

export function usedExperienceCheck(yearObj, checkObj) {
  const experience = yearObj?.phase?.rolls?.experience;
  if (!experience) return undefined;
  const id = experienceCheckId(checkObj);
  return experience.results?.find((result) =>
    result.id === id && result.signature === JSON.stringify([experience.fields[id]]));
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

export function agingChanges(recordObj, yearObj) {
  if (!(ageInYear(recordObj.knight?.birthYear, yearObj.year) >= 35)) return [];
  const result = yearObj.phase?.rolls?.aging?.results?.[0];
  return Object.entries(result?.losses || {}).map(([label, loss]) => ({
    id:'aging:' + yearObj.year + ':' + label, year:yearObj.year, table:'Aging Your Knight',
    kind:'Ability', abilityKind:'Attribute', label, amount:-loss, result:result.detail
  }));
}
