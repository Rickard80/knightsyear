import { includeMarkupIf } from '../text.mjs';
import { yearIsFinished } from '../domain/playbook.mjs';
import { EVENT_STEP, stepById } from '../domain/winter-phase.mjs';
import { button, yearCoverMarkup, escape as h, folioOrnament, openAttribute } from './markup.mjs';
import { discordMessages } from './discord-messages.mjs';
import { eventResultMarkup, eventTitle } from './event-result.mjs';
import { phaseEntryForm } from './phase-views.mjs';

export function chapterHistory(yearObj) {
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
        <div class="details-body">
          ${resultMarkup}
          <button type="button" class="text-button" data-group="${groupIndex}" data-chapter="${chapterIndex}">Open chapter</button>
        </div>
      </details>`;
  })).join('');
  return chapters || `<p class="muted text-small">No event results recorded yet.</p>`;
}

export function eventRecap(yearObj) {
  const complete = yearIsFinished(yearObj);
  const coverMarkup = yearCoverMarkup({ title:'Event results', page:'events', year:yearObj.year });
  const recapText = complete ? 'You can find a summary of these events in the Year Recap.' : 'Some events are still open.';
  const journalMarkup = `
    <details class="event-log stack prose-width text-start">
      <summary>Event chapters</summary>
      <div class="details-body">${eventJournal(yearObj)}</div>
    </details>`;
  const entryMarkup = includeMarkupIf(complete, () => phaseEntryForm(yearObj, stepById(EVENT_STEP)));
  return `
    <section>
      ${coverMarkup}
      <p class="stack prose-width text-start">${recapText}</p>
      ${journalMarkup}
    </section>
    ${entryMarkup}`;
}

export function yearRecap(recordObj, yearObj) {
  const messages = discordMessages(recordObj, yearObj);
  const coverMarkup = yearCoverMarkup({ title:'Year Recap', page:'events', motif:'goblet', year:yearObj.year });
  const instructionsMarkup = includeMarkupIf(messages.length > 1, `<p class="muted text-small">Copy and paste each message into Discord separately.</p>`);
  const messagesMarkup = messages.map((message, index) => {
    if (messages.length === 1) return discordMessage(message, index, 'Discord Recap');
    const label = 'Message ' + (index + 1) + ' of ' + messages.length;
    return `
      <details class="phase-accordion" name="discord-messages"${openAttribute(index === 0)}>
        <summary>${label}</summary>
        ${discordMessage(message, index, label)}
      </details>`;
  }).join('');

  return `
    <section class="phase-play">
      ${coverMarkup}
      <div class="discord-recap stack prose-width text-start">
        ${instructionsMarkup}
        ${messagesMarkup}
      </div>
    </section>`;
}

function discordMessage(messageStr, index, labelStr) {
  return `
    <section class="stack" data-discord-message>
      <div class="discord-message-bar wrap align-center space-between">
        <label for="discord-message-${index}">${labelStr}</label>
        <small>${messageStr.length.toLocaleString('en')} / 2,000</small>
      </div>
      <textarea id="discord-message-${index}" readonly spellcheck="false">${h(messageStr)}</textarea>
      <small class="status" role="status"></small>
      <div class="discord-message-bar wrap align-center">
        ${button('Copy for Discord', 'copy-year', 'wide')}
      </div>
    </section>`;
}
