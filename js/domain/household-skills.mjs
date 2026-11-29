const skillPrefix = (personIdStr) => personIdStr + ':skill:';

export function householdSkills(fieldsObj, personIdStr) {
  const prefix = skillPrefix(personIdStr);
  return Object.keys(fieldsObj).filter((key) => key.startsWith(prefix) && key.endsWith(':label')).map((key) => {
    const fieldPrefix = key.slice(0, -':label'.length);
    return { fieldPrefix, name:fieldsObj[key], value:fieldsObj[fieldPrefix + ':value'] };
  });
}

export function addHouseholdSkill(fieldsObj, personIdStr, { id, name = '' }) {
  const fieldPrefix = skillPrefix(personIdStr) + id;
  fieldsObj[fieldPrefix + ':label'] = name;
  fieldsObj[fieldPrefix + ':value'] = '';
  return { fieldPrefix, name, value:'' };
}

export function removeHouseholdSkill(fieldsObj, fieldPrefixStr) {
  delete fieldsObj[fieldPrefixStr + ':label'];
  delete fieldsObj[fieldPrefixStr + ':value'];
}

export function migrateHouseholdSkills(fieldsObj) {
  for (const [key, lines] of Object.entries(fieldsObj)) {
    if (!key.endsWith(':skills')) continue;
    const personId = key.slice(0, -':skills'.length);
    for (const [index, line] of lines.split(/\r\n?|\n/).entries()) {
      const name = line.trim();
      if (name) addHouseholdSkill(fieldsObj, personId, { id:'legacy-' + index, name });
    }
    delete fieldsObj[key];
  }
}
