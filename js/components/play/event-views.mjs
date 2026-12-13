import { includeMarkupIf } from '../../utils/text.mjs';
import { yearIsFinished } from '../../domain/playbook.mjs';
import { EVENT_STEP, stepById } from '../../domain/winter-phase.mjs';
import { button, yearCoverMarkup, escape as h, openAttribute } from '../common/markup.mjs';
import { discordMessages } from './discord-messages.mjs';
import { chapterMount, eventJournal } from '../common/chapter-history.mjs';
import { phasePlay } from './phase-play.mjs';
import { phaseEntryForm } from './phase-views.mjs';

export function eventPlay(yearObj) {
  return `<event-play>${chapterMount(yearObj)}</event-play>`;
}

export function eventRecap(yearObj) {
  const complete = yearIsFinished(yearObj);
  const coverMarkup = yearCoverMarkup({ title:'Event results', page:'events', year:yearObj.year });
  const recapText = complete ? 'You can find a summary of these events in the Year Recap.' : 'Some events are still open.';
  const journalMarkup = `
    <details class="event-log stack prose-width text-start">
      <summary>Event chapters</summary>
      <disclosure-panel>${eventJournal(yearObj)}</disclosure-panel>
    </details>`;
  const entryMarkup = includeMarkupIf(complete, () => phaseEntryForm(yearObj, stepById(EVENT_STEP)));
  return `
    <event-recap>
      ${coverMarkup}
      <p class="stack prose-width text-start">${recapText}</p>
      ${journalMarkup}
    </event-recap>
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

  const recapMarkup = `
    <discord-recap class="stack prose-width text-start">
      ${instructionsMarkup}
      ${messagesMarkup}
    </discord-recap>`;
  return phasePlay(coverMarkup, recapMarkup);
}

function discordMessage(messageStr, index, labelStr) {
  return `
    <discord-message class="stack" data-discord-message>
      <div class="discord-message-bar wrap align-center space-between">
        <label for="discord-message-${index}">${labelStr}</label>
        <small>${messageStr.length.toLocaleString('en')} / 2,000</small>
      </div>
      <textarea id="discord-message-${index}" readonly spellcheck="false">${h(messageStr)}</textarea>
      <small class="status" role="status"></small>
      <div class="discord-message-bar wrap align-center">
        ${button('Copy for Discord', 'copy-year', 'wide')}
      </div>
    </discord-message>`;
}
