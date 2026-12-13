import { includeMarkupIf } from '../../utils/text.mjs';
import { PHASE_ROLL } from '../../domain/campaign-options.mjs';
import { phaseRollResults, rollGroups } from '../../domain/phase-rolls.mjs';
import { EVENT_STEP, phaseEntry, phaseSteps, stepById } from '../../domain/winter-phase.mjs';
import { eventResult, eventTitle } from '../common/event-result.mjs';

const MESSAGE_LIMIT = 2000;

export function discordMessages(recordObj, yearObj) {
  return packMessages('## Year ' + yearObj.year, [...eventSections(yearObj), ...phaseNotes(recordObj, yearObj)]);
}

function eventSections(yearObj) {
  const step = stepById(EVENT_STEP);
  const { note, complete } = phaseEntry(yearObj, EVENT_STEP);
  const groups = yearObj.groups.map(({ id, chapters }) => ({
    id, chapters:chapters.filter((chapter) => chapter.id !== 'yearly' && chapter.resolved)
  })).filter(({ chapters }) => chapters.length);
  if (!groups.length) {
    return note || complete ? [stepMarkdown(step, [], { note, complete })] : [];
  }
  const hasSummer = groups.some(({ id }) => id === 'summer');
  const sections = groups.flatMap(({ id, chapters }) => {
    const heading = id === 'summer' ? 'Summer Solo' : hasSummer ? 'Solo Scenarios' : step.number + '. ' + step.title;
    const [first, ...later] = chapters;
    return ['### ' + heading + '\n\n' + chapterMarkdown(first, id === 'summer'), ...later.map((chapter) => chapterMarkdown(chapter))];
  });
  if (note) sections.push(note);
  return sections;
}

function chapterMarkdown(chapterObj, isGroupHeading = false) {
  const { roll, text, entries } = eventResult(chapterObj);
  const title = includeMarkupIf(!isGroupHeading, () => '**' + eventTitle(chapterObj) + '**');
  return [title, roll, text, ...entries.map((entry) => '• ' + entry)].filter(Boolean).join('\n');
}

function phaseNotes(recordObj, yearObj) {
  return phaseSteps.slice(1).flatMap((step) => {
    const entry = phaseEntry(yearObj, step.id);
    const results = (rollGroups[step.id] || []).flatMap((group) =>
      phaseRollResults(recordObj, yearObj, group).map((result) => phaseResultMarkdown(group, result)));
    return entry.note || results.length || entry.complete ? [stepMarkdown(step, results, entry)] : [];
  });
}

function phaseResultMarkdown(groupStr, { name, title, detail, tone }) {
  if (groupStr === PHASE_ROLL.Experience) {
    const roll = detail.match(/^d20 rolled (\d+) against (\d+)(?: · Natural 20)?$/);
    if (roll) {
      const [, face, score] = roll;
      const outcome = title.startsWith('Success') ? '**Success**' : title;
      return '• ' + name + ' ' + score + ', 1d20 = ' + face + ' · ' + outcome;
    }
  }
  if (groupStr === PHASE_ROLL.Marriage && tone === 'success' && detail.startsWith('Courtesy ')) {
    return detail + '\n• ' + title;
  }
  return '• ' + [name, title, detail].filter(Boolean).join(' · ');
}

function stepMarkdown(stepObj, resultsArr, { note, complete }) {
  const status = includeMarkupIf(complete && !note && !resultsArr.length, ' · Complete');
  return ['### ' + stepObj.number + '. ' + stepObj.title + status, ...resultsArr, note].filter(Boolean).join('\n');
}

function packMessages(headerStr, sectionsArr) {
  const messages = [];
  let current = headerStr;
  for (let block of sectionsArr) {
    if (current.length + block.length + 2 > MESSAGE_LIMIT) {
      if (current !== headerStr) messages.push(current);
      current = headerStr;
      const limit = MESSAGE_LIMIT - headerStr.length - 2;
      while (block.length > limit) {
        const cut = splitPosition(block, limit);
        messages.push(headerStr + '\n\n' + block.slice(0, cut));
        block = block.slice(cut).trimStart();
      }
    }
    current += '\n\n' + block;
  }
  if (current !== headerStr || !messages.length) messages.push(current);
  return messages;
}

function splitPosition(blockStr, limit) {
  const line = blockStr.lastIndexOf('\n', limit);
  const space = blockStr.lastIndexOf(' ', limit);
  let cut = line > limit / 2 ? line : space > limit / 2 ? space : limit;
  if (/[\uD800-\uDBFF]/.test(blockStr[cut - 1])) cut--;
  return cut;
}
