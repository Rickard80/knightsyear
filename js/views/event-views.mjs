import { tables } from '../domain/tables.mjs';
import { records, yearIsFinished } from '../domain/playbook.mjs';
import { EVENT_STEP, stepById } from '../domain/winter-phase.mjs';
import { button, yearCoverMarkup, escape as h, folioOrnament } from './markup.mjs';
import { historyMarkup } from './record-markup.mjs';
import { phaseEntryForm } from './phase-views.mjs';

export const visibleChapter = (chapterObj) => chapterObj.id !== 'yearly';

export function chapterHistory(yearObj) {
  const [currentGroup, currentChapter] = yearObj.cursor;
  const links = yearObj.groups.flatMap((group, groupIndex) => group.chapters.map((chapter, chapterIndex) => {
    if (!visibleChapter(chapter) || !chapter.resolved || (groupIndex === currentGroup && chapterIndex === currentChapter)) return '';
    const stage = chapter.step ? ' · ' + h(chapter.step.replaceAll('-', ' ')) : '';
    return '<li><button class="text-button" type="button" data-group="' + groupIndex +
      '" data-chapter="' + chapterIndex + '">' + h(tables[chapter.id].title) + stage + '</button></li>';
  })).join('');
  if (!links || yearIsFinished(yearObj)) return '';
  return '<details class="chapter-history"><summary>Previous event chapters</summary><ul>' + links + '</ul></details>';
}

function eventJournal(yearObj) {
  const chapters = yearObj.groups.flatMap((group, groupIndex) => group.chapters.map((chapter, chapterIndex) => {
    if (!chapter.resolved || !visibleChapter(chapter)) return '';
    return '<details><summary><span class="folio-summary">' + folioOrnament(chapter.id,'mini') + h(tables[chapter.id].title) +
      '</span></summary><div class="details-body"><p>' + h(chapter.resolved.text) + '</p><button type="button" class="text-button" data-group="' +
      groupIndex + '" data-chapter="' + chapterIndex + '">Open chapter</button></div></details>';
  })).join('');
  return chapters || '<p class="caption">No event results recorded yet.</p>';
}

export function eventRecap(yearObj) {
  const complete = yearIsFinished(yearObj);
  return '<section class="phase-view">' +
    yearCoverMarkup({ title:'Event results', page:'events', year:yearObj.year }) +
    '<p class="section-lead">' + (complete ? 'Report your event results to the GM.' : 'Some events are still open.') + '</p>' +
    (complete ? phaseEntryForm(yearObj, stepById(EVENT_STEP)) : '') +
    '<details class="event-log"><summary>Event chapters</summary><div class="details-body">' + eventJournal(yearObj) + '</div></details></section>';
}

export function yearRecap(recordObj, yearObj) {
  const changes = records(recordObj).filter(({ year }) => year === yearObj.year);
  return '<section class="phase-view">' + yearCoverMarkup({ title:'Year recap', page:'events', motif:'goblet', year:yearObj.year }) +
    '<div class="actions">' + button('Copy for Discord','copy-year','secondary') + '</div>' +
    '<details class="event-log"><summary>Event results and recorded changes</summary><div class="details-body">' +
    eventJournal(yearObj) + historyMarkup(changes) + '</div></details></section>';
}
