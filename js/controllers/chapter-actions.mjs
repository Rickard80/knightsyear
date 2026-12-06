import { tables } from '../domain/tables.mjs';
import { records, resolveChapter, setHeirScore, setScore } from '../domain/playbook.mjs';
import { extraAgingRolls } from '../domain/phase-changes.mjs';
import { isPhaseRollPending } from '../domain/phase-rolls.mjs';
import { currentPhaseStep, EVENT_STEP, phaseEntry, savePhaseEntry, selectPhaseStep } from '../domain/winter-phase.mjs';
import { trace } from '../platform/trace.mjs';

export function applyChapterAction({ record:recordObj, year:yearObj, detail:detailObj, scope:scopeObj }) {
  const [groupIndex, index] = yearObj.cursor;
  const group = yearObj.groups[groupIndex];
  const chapter = group.chapters[index];
  switch (detailObj.action) {
    case 'score':
      saveChapterScore(recordObj, chapter, detailObj);
      trace('ability saved', { ...scopeObj, ability:detailObj.name, value:detailObj.value });
      break;
    case 'stage':
      chapter.pending = detailObj.submission;
      trace('result awaiting details', { ...scopeObj, submission:detailObj.submission, ...detailObj.outcome });
      break;
    case 'clear-pending':
      delete chapter.pending;
      trace('result entry reopened', scopeObj);
      break;
    case 'resolve':
      recordResult({ record:recordObj, year:yearObj, group, index, detail:detailObj, scope:scopeObj });
      break;
  }
}

function saveChapterScore(recordObj, chapterObj, { name: nameStr, value }, excludeSourceStr) {
  const saveScore = chapterObj.context.beneficiary === 'Heir' ? setHeirScore : setScore;
  saveScore(recordObj, nameStr, value, excludeSourceStr);
}

function recordResult({ record:recordObj, year:yearObj, group:groupObj, index, detail:detailObj, scope:scopeObj }) {
  const chapter = groupObj.chapters[index];
  const previous = chapter.resolved;
  const { submission, resolution } = detailObj;
  const result = resolveChapter({ group:groupObj, index, knight:recordObj.knight, submission, resolution });
  for (const score of detailObj.scores || []) saveChapterScore(recordObj, chapter, score, chapter.idempotencyKey + ':effect:');
  if (previous !== result) {
    reopenEventEntry(yearObj);
    updateAgingEntry(recordObj, yearObj);
    reopenPendingEntry(recordObj, yearObj, 'family', 'affair');
  }
  clearObsoleteChecks(recordObj);
  const follow = groupObj.chapters[index + 1];
  trace('result recorded', { ...scopeObj, replacing:!!previous, submission, roll:result.rollDescription, row:result.label, result:result.text,
    effects:result.effects, checks:result.checks, resolution:result.resolution, next:follow ? tables[follow.id].title : undefined });
}

function reopenEventEntry(yearObj) {
  const { complete, note } = phaseEntry(yearObj, EVENT_STEP);
  if (complete) savePhaseEntry(yearObj, { id:EVENT_STEP, note, complete:false });
}

function updateAgingEntry(recordObj, yearObj) {
  const aging = yearObj.phase?.rolls?.aging;
  const extra = extraAgingRolls(yearObj);
  if (aging?.results) {
    const active = new Set(extra.map(({ id }) => id));
    aging.results = aging.results.filter(({ id }) => id === 'age' || active.has(id));
  }
  if (extra.length) reopenPendingEntry(recordObj, yearObj, 'aging', 'aging');
}

function reopenPendingEntry(recordObj, yearObj, stepStr, groupStr) {
  const { complete, note } = phaseEntry(yearObj, stepStr);
  if (complete && isPhaseRollPending(recordObj, yearObj, groupStr)) {
    const activeStep = currentPhaseStep(yearObj).id;
    savePhaseEntry(yearObj, { id:stepStr, note, complete:false });
    selectPhaseStep(yearObj, activeStep);
  }
}

function clearObsoleteChecks(recordObj) {
  const activeChecks = new Set(records(recordObj).filter(({ kind }) => kind === 'Check').map(({ id }) => id));
  for (const id of Object.keys(recordObj.knight.cleared)) {
    if (!activeChecks.has(id)) delete recordObj.knight.cleared[id];
  }
}
