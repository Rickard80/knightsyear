import { includeMarkupIf } from '../utils/text.mjs';
import { MARRIAGE_STATUS, MAX_SCORE_BEFORE_INCREASE, PHASE_ROLL, ROLL_FIELD_CHECKED } from './campaign-options.mjs';
import { abilityRoll, heirScores, rollDie, setHeirScore, setScore, totals, yearRecords } from './playbook.mjs';
import { ageInYear, agingChangeId, agingRollRows, experienceCheckId, usedExperienceCheck, visibleAge } from './phase-changes.mjs';
import { householdSkills } from './household-skills.mjs';
import { AFFAIR_FOLLOW_UP, knightAttributes } from './tables.mjs';
import { phaseTables } from './winter-phase.mjs';

export const rollGroups = {
  experience:[PHASE_ROLL.Experience],
  aging:[PHASE_ROLL.Aging],
  household:[PHASE_ROLL.Household, PHASE_ROLL.Advancement],
  family:[PHASE_ROLL.Marriage, PHASE_ROLL.Affair]
};
export const householdGenders = ['Female', 'Male'];
const marriageMatchTitle = 'You have a bride! Tell the GM about the match.';
export const spouseId = 'spouse';
export const PREGNANCY_STATUS = Object.freeze({ Available:'available', Deceased:'deceased', Unavailable:'unavailable' });

export function spouseGender(recordObj) {
  return recordObj.knight?.spouseGender === 'Male' ? 'Male' : 'Female';
}

function marriageHistory(recordObj, yearObj) {
  const earlier = Object.values(recordObj.years || {}).filter((year) => year.year < yearObj.year)
    .sort((first, second) => second.year - first.year);
  const lastUnwed = earlier.findIndex((year) => year.phase?.rolls?.marriage?.fields.status === MARRIAGE_STATUS.Unwed);
  return lastUnwed < 0 ? earlier : earlier.slice(0, lastUnwed);
}

function spouseBirthYear(recordObj, yearObj, historyArr = []) {
  for (const year of [yearObj, ...historyArr]) {
    const rolls = year?.phase?.rolls;
    const birth = rolls?.marriage?.fields.spouseBirth ?? rolls?.household?.fields['spouse:birth'];
    if (birth !== undefined) return birth;
  }
  return recordObj.knight?.spouseBirth ?? recordObj.knight?.household?.['spouse:birth'];
}

function spouseDeathYear(recordObj, yearObj, historyArr = marriageHistory(recordObj, yearObj)) {
  return [...historyArr].reverse().concat(yearObj).find((year) =>
    savedResults(year, PHASE_ROLL.Household).get(spouseId)?.died ||
    yearRecords(year).some(({ kind, label, beneficiary }) => kind === 'Relationship' && label === 'Spouse dies' && !beneficiary)
  )?.year;
}

export function isSpouseDeceased(recordObj, yearObj) {
  return spouseDeathYear(recordObj, yearObj) !== undefined;
}

export function spousePregnancyStatus(recordObj, yearObj) {
  if (isSpouseDeceased(recordObj, yearObj)) return PREGNANCY_STATUS.Deceased;
  return spouseGender(recordObj) === 'Female' ? PREGNANCY_STATUS.Available : PREGNANCY_STATUS.Unavailable;
}

function recordedBirth(recordObj, yearObj) {
  return yearObj && phaseRollResults(recordObj, yearObj, PHASE_ROLL.Marriage).some(({ hasBirth, title }) =>
    hasBirth ?? title === 'Birth');
}

export function experienceChecks(yearObj, knightObj) {
  const checks = new Map();
  for (const entry of yearRecords(yearObj)) {
    const { kind, abilityKind, label, beneficiary, table, isManual } = entry;
    if (kind !== 'Check' || !['Skill', 'Trait', 'Passion'].includes(abilityKind)) continue;
    const id = experienceCheckId({ label, beneficiary });
    if (!checks.has(id)) checks.set(id, {
      id, name:label, kind:abilityKind, beneficiary, sources:[], result:usedExperienceCheck(yearObj, entry),
      hasEventAward:false, isMarked:false
    });
    const check = checks.get(id);
    check.sources.push(table);
    check.hasEventAward ||= !isManual;
    check.isMarked ||= !knightObj?.cleared?.[entry.id];
  }
  return [...checks.values()];
}

export function activeExperienceChecks(recordObj, yearObj) {
  return experienceChecks(yearObj, recordObj.knight).filter(({ isMarked, result }) => isMarked || result);
}

export function rollFields(recordObj, yearObj, groupStr) {
  if (groupStr === PHASE_ROLL.Aging || groupStr === PHASE_ROLL.Advancement || groupStr === PHASE_ROLL.Affair) return {};
  if (groupStr === PHASE_ROLL.Household) return householdFields(recordObj, yearObj);
  const saved = yearObj.phase?.rolls?.[groupStr];
  if (groupStr === PHASE_ROLL.Experience && recordObj.knight) return experienceFields(recordObj, yearObj, saved?.fields);
  if (groupStr !== PHASE_ROLL.Marriage) return saved?.fields || {};
  const fields = { status:recordObj.knight?.marriage || MARRIAGE_STATUS.Unwed, ...saved?.fields };
  if (fields.courtesy === undefined && recordObj.knight) {
    const courtesy = totals(recordObj).abilities.Courtesy;
    if (courtesy !== undefined) fields.courtesy = String(courtesy);
  }
  if (fields.status !== MARRIAGE_STATUS.Married) return fields;
  const history = marriageHistory(recordObj, yearObj);
  fields.spouseBirth ??= spouseBirthYear(recordObj, yearObj, history);
  if (fields.spouseBirth === undefined) delete fields.spouseBirth;
  if (saved?.results?.length) return fields;
  const previous = recordObj.years?.[yearObj.year - 1];
  if (fields.birthLastYear === undefined && recordedBirth(recordObj, previous)) fields.birthLastYear = ROLL_FIELD_CHECKED;
  const previousFamily = history.find((year) => year.phase?.rolls?.marriage?.fields.status === MARRIAGE_STATUS.Married);
  if (fields.firstChild === undefined && previousFamily?.phase.rolls.marriage.fields.firstChild === ROLL_FIELD_CHECKED &&
      !recordedBirth(recordObj, previousFamily)) fields.firstChild = ROLL_FIELD_CHECKED;
  return fields;
}

function experienceFields(recordObj, yearObj, savedFields) {
  const fields = { ...savedFields };
  let knight;
  let heir;
  for (const { id, name, beneficiary, result } of activeExperienceChecks(recordObj, yearObj)) {
    if (result?.score !== undefined) fields[id] = String(result.score);
    if (fields[id] !== undefined) continue;
    const scores = beneficiary === 'Heir' ? (heir ??= heirScores(recordObj)) : (knight ??= totals(recordObj).abilities);
    if (scores[name] !== undefined) fields[id] = String(scores[name]);
  }
  return fields;
}

export function householdFields(recordObj, yearObj) {
  const fields = Object.fromEntries(Object.entries(householdRoster(recordObj, yearObj)).filter(([key]) => !isSpouseField(key)));
  const status = yearObj?.phase?.rolls?.marriage?.fields.status ?? recordObj.knight?.marriage;
  if (status !== MARRIAGE_STATUS.Married || (yearObj && isSpouseDeceased(recordObj, yearObj))) return fields;

  const history = yearObj ? marriageHistory(recordObj, yearObj) : [];
  const snapshots = [yearObj, ...history].map((year) => year?.phase?.rolls?.household?.fields);
  snapshots.push(recordObj.knight?.household);
  const saved = snapshots.find((snapshot) => snapshot && Object.keys(snapshot).some(isSpouseField));
  const spouseFields = Object.fromEntries(Object.entries(saved || {}).filter(([key]) => isSpouseField(key)));
  return { 'spouse:name':spouseFields['spouse:name'] ?? '', ...spouseFields, ...fields,
    'spouse:birth':String(spouseBirthYear(recordObj, yearObj, history) ?? ''), 'spouse:gender':spouseGender(recordObj) };
}

function householdRoster(recordObj, yearObj) {
  const startingFields = recordObj.knight?.household || {};
  if (!yearObj) return startingFields;
  const saved = yearObj.phase?.rolls?.household?.fields;
  if (saved) return saved;
  const previous = Object.values(recordObj.years || {}).filter((year) => year.year < yearObj.year && year.phase?.rolls?.household?.fields)
    .sort((first, second) => second.year - first.year);
  if (!previous.length) return startingFields;
  const priorYear = previous[0];
  const fields = {};
  for (const { id } of survivingHousehold(recordObj, priorYear)) {
    if (id === spouseId) continue;
    for (const [key, value] of Object.entries(priorYear.phase.rolls.household.fields)) {
      if (key.startsWith(id + ':')) fields[key] = value;
    }
  }
  return fields;
}

function isSpouseField(keyStr) {
  return keyStr.startsWith(spouseId + ':');
}

export function saveHouseholdFields(recordObj, yearObj, fieldsObj) {
  const saved = yearObj ? yearObj.phase?.rolls?.household?.fields : recordObj.knight.household;
  const spouseFields = Object.fromEntries(Object.entries(saved || {}).filter(([key]) => isSpouseField(key)));
  const fields = Object.hasOwn(fieldsObj, 'spouse:name') ? fieldsObj : { ...spouseFields, ...fieldsObj };
  if (yearObj) saveRollFields(yearObj, PHASE_ROLL.Household, fields);
  else recordObj.knight.household = fields;
}

export function saveRollFields(yearObj, groupStr, fieldsObj) {
  yearObj.phase ??= { entries:{} };
  yearObj.phase.rolls ??= {};
  yearObj.phase.rolls[groupStr] = { ...yearObj.phase.rolls[groupStr], fields:fieldsObj };
}

export function householdPeople(fieldsObj) {
  return Object.keys(fieldsObj).filter((key) => key.endsWith(':name')).map((key) => {
    const id = key.slice(0, -5);
    return {
      id, name:fieldsObj[key].trim(), birth:fieldsObj[id + ':birth'], gender:fieldsObj[id + ':gender'],
      married:fieldsObj[id + ':married'] === ROLL_FIELD_CHECKED, squire:fieldsObj[id + ':squire'] === ROLL_FIELD_CHECKED
    };
  });
}

export function survivingHousehold(recordObj, yearObj) {
  const fields = rollFields(recordObj, yearObj, PHASE_ROLL.Household);
  const dead = new Set(phaseRollResults(recordObj, yearObj, PHASE_ROLL.Household).filter(({ died }) => died).map(({ id }) => id));
  return householdPeople(fields).filter((person) => person.id === spouseId ||
    (validPerson(person, yearObj.year) && !dead.has(person.id)));
}

function rollRows(recordObj, yearObj, groupStr) {
  const fields = rollFields(recordObj, yearObj, groupStr);
  if (groupStr === PHASE_ROLL.Experience) return activeExperienceChecks(recordObj, yearObj).filter(({ id, result }) => result || fields[id]).map(({ id, name, beneficiary }) => ({
    id, name, beneficiary, values:[fields[id]]
  }));
  if (groupStr === PHASE_ROLL.Aging) return agingRollRows(recordObj, yearObj);
  if (groupStr === PHASE_ROLL.Affair) {
    const id = affairForYear(recordObj, yearObj);
    return id ? [{ id, values:[] }] : [];
  }
  if (groupStr === PHASE_ROLL.Household) {
    return householdPeople(fields).filter(({ id }) => id !== spouseId).map((person) => ({
      id:person.id, name:person.name, person,
      values:[yearObj.year, person.birth, person.gender, person.married, person.squire]
    }));
  }
  if (groupStr === PHASE_ROLL.Marriage) {
    const isMarried = fields.status === MARRIAGE_STATUS.Married;
    const values = isMarried
      ? [fields.status, ageInYear(fields.spouseBirth, yearObj.year), fields.birthLastYear === ROLL_FIELD_CHECKED,
        fields.firstChild === ROLL_FIELD_CHECKED]
      : [fields.status, fields.courtesy];
    if (isMarried && spousePregnancyStatus(recordObj, yearObj) !== PREGNANCY_STATUS.Available &&
        savedResults(yearObj, groupStr).get(PHASE_ROLL.Marriage)?.signature !== JSON.stringify(values)) return [];
    return [{ id:PHASE_ROLL.Marriage, values }];
  }
  const roster = householdFields(recordObj, yearObj);
  return survivingHousehold(recordObj, yearObj).flatMap(({ id, name }) =>
    householdSkills(roster, id).map(({ fieldPrefix, name:skill, value }) => ({
      id:fieldPrefix, name:name || 'Spouse', values:[skill.trim(), value]
    }))
  );
}

function affairForYear(recordObj, yearObj) {
  const earlierYears = Object.values(recordObj.years || {}).filter((year) => year.year < yearObj.year)
    .sort((first, second) => first.year - second.year);
  let affairId;
  for (const year of earlierYears) {
    affairId = affairStarted(year) ?? affairId;
    if (affairId && savedResults(year, PHASE_ROLL.Affair).get(affairId)?.ended) affairId = undefined;
  }
  return affairStarted(yearObj) ?? affairId;
}

function affairStarted(yearObj) {
  return yearObj.groups.flatMap(({ chapters }) => chapters).findLast(({ id, context, resolved }) => {
    if (!resolved || context.beneficiary) return false;
    if (resolved.effects.some(({ kind }) => kind === AFFAIR_FOLLOW_UP)) return true;
    // Older saves record the initiating table result without a Family follow-up effect.
    return id === '46' && resolved.label === '3' && resolved.submission.variant === MARRIAGE_STATUS.Unwed;
  })?.idempotencyKey;
}

function savedResults(yearObj, groupStr) {
  return new Map((yearObj.phase?.rolls?.[groupStr]?.results || []).map((result) => [result.id, result]));
}

export function phaseRollResults(recordObj, yearObj, groupStr) {
  const saved = savedResults(yearObj, groupStr);
  if (!saved.size) return [];
  return rollRows(recordObj, yearObj, groupStr).flatMap(({ id, name, beneficiary, values, person }) => {
    if (person && !validPerson(person, yearObj.year)) return [];
    const result = saved.get(id);
    const matches = result && (locksRoll(groupStr) || result.signature === JSON.stringify(values));
    if (!matches) return [];
    if (groupStr === PHASE_ROLL.Aging && result.losses && Object.keys(result.losses).length) {
      const record = recordObj.years ? recordObj : { ...recordObj, years:{ [yearObj.year]:yearObj } };
      const { death } = totals(record);
      if (death && death.source === agingChangeId(yearObj.year, id, death.attribute)) {
        return [{ ...result, name, title:'The knight dies · ' + result.title,
          detail:result.detail + ' · ' + death.attribute + ' reached 0.' }];
      }
    }
    let title = groupStr === PHASE_ROLL.Marriage && result.title === 'You have a bride! Tell GM about the match'
      ? marriageMatchTitle : result.title;
    let detail = result.detail.replace(/^Age (\d+) · /, (_, age) => rollAgePrefix(Number(age)));
    if (groupStr === PHASE_ROLL.Marriage) detail = detail.replace(/\bd(6|20) rolled (?=\d)/g, '1d$1 = ');
    if (groupStr === PHASE_ROLL.Marriage && (title === 'Birth' || title === 'Birth · Tell the GM the result')) {
      const report = title !== 'Birth';
      detail = detail.replace(/Birth (1d20 = .+)$/, (_, dice) => specialCircumstanceDetail(dice, report));
      title = 'Birth';
    }
    return [{ ...result, title, detail, name:beneficiary ? beneficiary + ' · ' + name : name }];
  });
}

export function hasPendingPhaseRoll(recordObj, yearObj, stepStr) {
  return (rollGroups[stepStr] || []).some((group) => isPhaseRollPending(recordObj, yearObj, group));
}

export function canRollExperience(recordObj, yearObj) {
  const saved = savedResults(yearObj, PHASE_ROLL.Experience);
  return rollRows(recordObj, yearObj, PHASE_ROLL.Experience).some(({ id, values:[value] }) =>
    !saved.has(id) && whole(value, 0, MAX_SCORE_BEFORE_INCREASE));
}

export function isPhaseRollPending(recordObj, yearObj, groupStr) {
  if (groupStr === PHASE_ROLL.Aging && ageInYear(recordObj.knight?.birthYear, yearObj.year) === undefined) return true;
  const rows = rollRows(recordObj, yearObj, groupStr);
  if (groupStr === PHASE_ROLL.Experience && !rows.length) return activeExperienceChecks(recordObj, yearObj).length > 0;
  return rows.length > phaseRollResults(recordObj, yearObj, groupStr).length;
}

function locksRoll(groupStr) {
  return groupStr === PHASE_ROLL.Experience || groupStr === PHASE_ROLL.Advancement;
}

export function rollPhase(recordObj, yearObj, groupStr, roll = rollDie) {
  if (groupStr === PHASE_ROLL.Aging && ageInYear(recordObj.knight?.birthYear, yearObj.year) === undefined) throw new Error('Enter the knight’s birth year.');
  if (groupStr === PHASE_ROLL.Advancement && isPhaseRollPending(recordObj, yearObj, PHASE_ROLL.Household)) {
    throw new Error('Roll survival before advancing household skills.');
  }
  const rows = rollRows(recordObj, yearObj, groupStr);
  if (groupStr === PHASE_ROLL.Aging && !rows.length) return;
  if (!rows.length) throw new Error('Enter at least one ' + (groupStr === PHASE_ROLL.Household ? 'household member.' : 'current score.'));
  const makeResult = procedures[groupStr];
  const saved = savedResults(yearObj, groupStr);
  if (groupStr === PHASE_ROLL.Experience && rows.every(({ id }) => saved.has(id)) &&
      activeExperienceChecks(recordObj, yearObj).some(({ result }) => !result)) {
    throw new Error('Enter a current score for an unrolled check.');
  }
  const jobs = rows.map((row) => {
    const signature = JSON.stringify(row.values);
    const previous = saved.get(row.id);
    if (previous && (locksRoll(groupStr) || previous.signature === signature)) return () => previous;
    const run = makeResult(row);
    return () => ({ id:row.id, signature, ...run(roll) });
  });
  const results = jobs.map((run) => run());
  const fields = rollFields(recordObj, yearObj, groupStr);
  if (groupStr === PHASE_ROLL.Household) saveHouseholdFields(recordObj, yearObj, fields);
  else saveRollFields(yearObj, groupStr, fields);
  const resultIds = new Set(results.map(({ id }) => id));
  const pastResults = [...saved.values()].filter(({ id }) => !resultIds.has(id) &&
    (groupStr === PHASE_ROLL.Experience || id === spouseId || isSpouseField(id)));
  yearObj.phase.rolls[groupStr].results = [...results, ...pastResults];
  if (groupStr === PHASE_ROLL.Advancement) {
    const fields = { ...householdFields(recordObj, yearObj) };
    for (const result of results) {
      if (result !== saved.get(result.id)) fields[result.id + ':value'] = String(result.nextScore);
    }
    saveHouseholdFields(recordObj, yearObj, fields);
  }
  if (groupStr === PHASE_ROLL.Experience || groupStr === PHASE_ROLL.Marriage) {
    for (const [index, result] of results.entries()) {
      if (result === saved.get(result.id) || result.score === undefined) continue;
      const { name, beneficiary } = rows[index];
      const saveScore = beneficiary === 'Heir' ? setHeirScore : setScore;
      saveScore(recordObj, name || 'Courtesy', result.score + (result.increase || 0));
    }
  }
}

function whole(value, min, max) {
  return typeof value === 'string' && value.trim() !== '' && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
}

function score(value, labelStr) {
  if (!whole(value, 0, MAX_SCORE_BEFORE_INCREASE)) throw new Error('Enter a non-negative whole number for ' + labelStr + '.');
  return Number(value);
}

const procedures = {
  [PHASE_ROLL.Experience]({ name, values:[value] }) {
    const current = score(value, name);
    return (roll) => {
      const face = roll(20);
      const succeeds = face === 20 || face > current;
      return {
        title:succeeds ? 'Success · Improves to ' + (current + 1) : 'No improvement',
        detail:`d20 rolled ${face} against ${current}${includeMarkupIf(face === 20, ' · Natural 20')}`,
        tone:includeMarkupIf(succeeds, 'success'), score:current, increase:Number(succeeds)
      };
    };
  },

  [PHASE_ROLL.Aging]() {
    return (roll) => {
      const first = roll(6);
      const second = roll(6);
      const total = first + second;
      const count = Math.max(0, 6 - Math.min(total, 14 - total));
      const faces = Array.from({ length:count }, () => roll(6));
      const losses = new Map();
      for (const face of faces) {
        const attribute = knightAttributes[face - 1];
        if (attribute) losses.set(attribute, (losses.get(attribute) || 0) + 1);
      }
      return {
        title:losses.size ? [...losses].map(([attribute, amount]) => attribute + ' −' + amount).join(', ') : 'No attribute loss',
        detail:'2d6 rolled ' + first + ' + ' + second + ' = ' + total +
          includeMarkupIf(faces.length, ` · Attribute dice ${faces.join(', ')}`),
        tone:includeMarkupIf(losses.size, 'loss'), losses:Object.fromEntries(losses)
      };
    };
  },

  [PHASE_ROLL.Household]({ person, values:[year] }) {
    if (!validPerson(person, year)) throw new Error('Enter a name, a valid birth year, and a gender for every household member.');
    const age = ageInYear(person.birth, year);
    return (roll) => {
      const first = roll(20);
      const isWomenColumn = person.gender === 'Female' && person.married && age >= 15 && age <= 40;
      const needsSecond = isWomenColumn ? first <= 2 : age >= 1 && age <= 45 && first === 1;
      const second = needsSecond ? roll(20) : null;
      const died = needsSecond ? second <= (age < 21 && !isWomenColumn ? 5 : 10)
        : age < 1 && first <= 2 || age >= 46 && first <= (age <= 65 ? 1 : 4);
      const hasBirth = isWomenColumn && first >= 14;
      return {
        title:died ? 'Dies' : hasBirth ? 'Survives with a birth' : 'Survives',
        detail:rollAgePrefix(age) + 'd20 rolled ' + first + includeMarkupIf(needsSecond, `, then ${second}`) +
          includeMarkupIf(person.squire && age >= 21, ' · Tell the GM the squire is 21 or older.'),
        died, tone:died ? 'loss' : 'success'
      };
    };
  },

  [PHASE_ROLL.Marriage]({ values:[status, value, birthLastYear, firstChild] }) {
    if (status === MARRIAGE_STATUS.Married) {
      if (value === undefined) throw new Error('Enter the spouse’s birth year.');
      return (rollDieFn) => pregnancy({ age:value, birthLastYear, firstChild, roll:rollDieFn });
    }
    if (status !== MARRIAGE_STATUS.Unwed) throw new Error('Choose Unwed or Married.');
    const courtesy = score(value, 'Courtesy');
    return (roll) => {
      const face = roll(20);
      const { outcome } = abilityRoll(courtesy, 0, face);
      const detail = 'Courtesy ' + courtesy + ' · d20 rolled ' + face + ' · ' + outcome;
      if (outcome === 'Success' || outcome === 'Critical') {
        return { title:marriageMatchTitle, detail, tone:'success', score:courtesy };
      }
      const dowry = roll(6);
      return { title:'May marry a commoner · +10 Glory · £' + dowry + ' dowry', detail:detail + ' · Dowry d6 rolled ' + dowry, dowry, score:courtesy };
    };
  },

  [PHASE_ROLL.Affair]() {
    return (roll) => {
      const face = roll(6);
      const [, title] = phaseTables.affair.rows[Math.floor((face - 1) / 2)];
      return { title, detail:'1d6 = ' + face, ended:face >= 5 };
    };
  },

  [PHASE_ROLL.Advancement]({ name, values:[skill, value] }) {
    if (!skill || skill.length > 90) throw new Error('Enter a skill name for ' + name + '.');
    const current = score(value, name + '’s ' + skill);
    return (roll) => {
      const sides = current < 15 ? 0 : current < 20 ? 6 : 20;
      const face = sides ? roll(sides) : 0;
      const succeeds = !sides || face === sides;
      return {
        title:skill + (succeeds ? ' improves to ' + (current + 1) : ' stays at ' + current),
        detail:'Current score ' + current + (sides ? ' · d' + sides + ' rolled ' + face : ' · Automatic improvement'),
        tone:includeMarkupIf(succeeds, 'success'), nextScore:current + Number(succeeds)
      };
    };
  }
};

function validPerson({ name, birth, gender }, year) {
  return name && name.length <= 90 && whole(birth, 1, year) && householdGenders.includes(gender);
}

function rollAgePrefix(age) {
  return includeMarkupIf(visibleAge(age) !== undefined, `Age ${age} · `);
}

function pregnancy({ age, birthLastYear:isBirthLastYear, firstChild:isFirstChild, roll:rollDieFn }) {
  const modifier = Math.max(0, age - 30) + (isBirthLastYear ? 10 : 0);
  const first = rollDieFn(20);
  const total = first - modifier;
  const detail = rollAgePrefix(age) + 'Pregnancy d20 rolled ' + first + includeMarkupIf(modifier, ` − ${modifier} = ${total}`);
  if (total < 8) return { title:'No birth this year', detail };
  const second = rollDieFn(20);
  const circumstance = second + (isFirstChild ? 1 : 0);
  const report = circumstance < 3 || circumstance > 18 || circumstance <= age - 30;
  const dice = `1d20 = ${second}${includeMarkupIf(isFirstChild, ` + 1 = ${circumstance}`)}`;
  return {
    title:'Birth', tone:'success', hasBirth:true,
    detail:detail + ' · ' + specialCircumstanceDetail(dice, report)
  };
}

function specialCircumstanceDetail(dice, report) {
  return 'Special circumstance · ' + (report ? 'Report to the GM' : 'None') + ' (' + dice + ')';
}
