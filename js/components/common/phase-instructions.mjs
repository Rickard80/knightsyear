import { includeMarkupIf } from '../../utils/text.mjs';
import { phaseTables } from '../../domain/winter-phase.mjs';
import { escape as h, tableMarkup } from './markup.mjs';

export function phaseInstructions(stepObj) {
  return `<phase-instructions class="prose-width">${sectionsMarkup(stepObj)}</phase-instructions>`;
}

function sectionsMarkup(stepObj) {
  return stepObj.sections.map(({ title, text, list, tables }) => {
    const headingMarkup = includeMarkupIf(title, `<h3>${h(title)}</h3>`);
    const textMarkup = includeMarkupIf(text, `<p>${h(text)}</p>`);
    const itemsMarkup = list?.map((itemStr) => `<li>${h(itemStr)}</li>`).join('');
    const optionsMarkup = includeMarkupIf(list, `<ol class="training-options">${itemsMarkup}</ol>`);
    const tableSectionsMarkup = tables?.map((idStr) => tableMarkup(phaseTables[idStr])).join('');
    const tablesMarkup = includeMarkupIf(tables, `<phase-tables>${tableSectionsMarkup}</phase-tables>`);
    return headingMarkup + textMarkup + optionsMarkup + tablesMarkup;
  }).join('');
}
