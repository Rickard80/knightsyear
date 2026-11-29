import { tables } from '../domain/tables.mjs';
import { describeEffect, knightName } from '../domain/playbook.mjs';
import { phaseRollResults, rollGroups } from '../domain/phase-rolls.mjs';
import { phaseEntry, phaseSteps } from '../domain/winter-phase.mjs';

const MESSAGE_LIMIT = 2000;

export function discordMessages(knightObj, yearObj, chaptersArr, isRecap = false, recordObj = { knight:knightObj }) {
  const header = '**' + knightName(knightObj) + ' · ' + yearObj.year + (isRecap ? ' · Year recap' : '') + '**';
  const sections = chaptersArr.map(chapterMarkdown);
  if (isRecap) sections.push(...phaseNotes(recordObj, yearObj));
  return packMessages(header, sections);
}

function chapterMarkdown(chapterObj) {
  const { resolved } = chapterObj;
  const heading = '**' + tables[chapterObj.id].title + '**';
  if (!resolved) return heading + '\nAwaiting a result.';
  const effects = resolved.effects.map(describeEffect);
  const checks = resolved.checks.map(({ name, beneficiary }) => 'Experience check: ' + (beneficiary ? beneficiary + ' · ' : '') + name);
  return [heading, resolved.rollDescription, resolved.text, ...[...effects, ...checks].map((entryStr) => '• ' + entryStr)].filter(Boolean).join('\n');
}

function phaseNotes(recordObj, yearObj) {
  const notes = [];
  for (const step of phaseSteps) {
    const { note, complete } = phaseEntry(yearObj, step.id);
    const rolls = (rollGroups[step.id] || []).flatMap((group) => phaseRollResults(recordObj, yearObj, group));
    if (note || rolls.length || complete) {
      const heading = '**' + step.number + '. ' + step.title + '**' + (complete ? ' · Complete' : '');
      const results = rolls.map(({ name, title, detail }) => '• ' + [name, title, detail].filter(Boolean).join(' · '));
      notes.push([heading, ...results, note].filter(Boolean).join('\n'));
    }
  }
  return notes;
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
