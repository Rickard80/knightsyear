import { includeMarkupIf } from '../../utils/text.mjs';
import { escape as h, folioOrnament } from './markup.mjs';
import { eventResultMarkup, eventTitle } from './event-result.mjs';

export function chapterMount(yearObj) {
  return `
    <chapter-mount></chapter-mount>
    ${chapterHistory(yearObj)}`;
}

function chapterHistory(yearObj) {
  const [currentGroup, currentChapter] = yearObj.cursor;
  const links = yearObj.groups.flatMap((group, groupIndex) => group.chapters.map((chapter, chapterIndex) => {
    if (!chapter.resolved || (groupIndex === currentGroup && chapterIndex === currentChapter)) return '';
    const stage = includeMarkupIf(chapter.step, () => ` · ${h(chapter.step.replaceAll('-', ' '))}`);
    return `
      <li>
        <button class="text-button" type="button" data-group="${groupIndex}" data-chapter="${chapterIndex}">${h(eventTitle(chapter))}${stage}</button>
      </li>`;
  })).join('');
  if (!links || currentGroup < 0) return '';
  return `
    <details class="chapter-history">
      <summary>Previous event chapters</summary>
      <ul>${links}</ul>
    </details>`;
}

export function eventJournal(yearObj) {
  const chapters = yearObj.groups.flatMap((group, groupIndex) => group.chapters.map((chapter, chapterIndex) => {
    if (!chapter.resolved) return '';
    const summaryMarkup = `
      <summary>
        <span class="folio-summary">${folioOrnament(chapter.id,'mini')}${h(eventTitle(chapter))}</span>
      </summary>`;
    const resultMarkup = eventResultMarkup(chapter);
    return `
      <details>
        ${summaryMarkup}
        <disclosure-panel>
          ${resultMarkup}
          <button type="button" class="text-button" data-group="${groupIndex}" data-chapter="${chapterIndex}">Open chapter</button>
        </disclosure-panel>
      </details>`;
  })).join('');
  return chapters || `<p class="muted text-small">No event results recorded yet.</p>`;
}
