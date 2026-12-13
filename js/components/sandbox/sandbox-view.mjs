import { SANDBOX_BIRTH_YEAR, SANDBOX_YEAR } from '../../domain/playbook.mjs';
import { tables } from '../../domain/tables.mjs';
import { chapterMount, eventJournal } from '../common/chapter-history.mjs';
import { statusFields } from '../common/knight-fields.mjs';
import { escape as h } from '../common/markup.mjs';
import { abilityDatalist } from '../common/record-markup.mjs';
import { tableCatalog } from '../common/table-catalog.mjs';
import { referenceSteps, tableDetails } from '../common/table-details.mjs';

export function sandboxIndexView(statusStr) {
  const controlsMarkup = `<sandbox-status class="reading-width">${statusFields(statusStr)}</sandbox-status>`;
  const catalogMarkup = tableCatalog({
    page:'sandbox', title:'Sandbox', controls:controlsMarkup,
    description:'Play in ' + SANDBOX_YEAR + ' as a knight born in ' + SANDBOX_BIRTH_YEAR + '. Skills, Traits, and Passions start at 10. Sandbox progress resets when you reload.'
  });
  return `<sandbox-view>${catalogMarkup}</sandbox-view>`;
}

export function sandboxRunView({ id:idStr, year:yearObj, tableId:tableIdStr, chapter:chapterObj, heading, abilities:abilitiesObj }) {
  const bodyMarkup = chapterObj ? chapterMount(yearObj) :
    `${heading('Event results')}<event-log>${eventJournal(yearObj)}</event-log>`;
  const detailsMarkup = tableDetails(bodyMarkup, `data-sandbox-reference="${h(idStr)}"`);
  const stepsMarkup = referenceSteps(tables[tableIdStr]);
  const abilitiesMarkup = abilityDatalist(abilitiesObj);
  return `
    <sandbox-view>
      ${detailsMarkup}
      <sandbox-table class="reading-width surface" data-table="${h(tableIdStr)}">${stepsMarkup}</sandbox-table>
      ${abilitiesMarkup}
    </sandbox-view>`;
}
