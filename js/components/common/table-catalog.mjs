import { includeMarkupIf } from '../../utils/text.mjs';
import { tables } from '../../domain/tables.mjs';
import { escape as h, folioOrnament, coverMarkup, tableLabel } from './markup.mjs';

const tableNumber = (idStr) => /^\d+$/.test(idStr) ? Number(idStr) : undefined;
const indexLabels = { summer:'Solo', yearly:'Events' };

const visibleTables = Object.values(tables).filter((table) => !table.helper)
  .sort((first, second) => (tableNumber(first.id) ?? 0) - (tableNumber(second.id) ?? 0));
const tableGroups = [visibleTables.filter((table) => !isSoloTable(table)), visibleTables.filter(isSoloTable)];
const references = tableGroups.flat();

function isSoloTable(tableObj) {
  const number = tableNumber(tableObj.id);
  return tableObj.id === 'summer' || (number >= 1 && number <= 32);
}

export function tableCatalog({ title = 'Table Index', description = '', page = 'tables', controls = '' } = {}) {
  const indexCoverMarkup = coverMarkup({ page:'tables', title });
  const descriptionMarkup = includeMarkupIf(description, `<p class="center muted text-small">${h(description)}</p>`);
  const gridsMarkup = tableGroups.map((group) => {
    const buttonsMarkup = group.map(referenceButton).join('');
    return `<table-grid>${buttonsMarkup}</table-grid>`;
  }).join('');
  return `
    <table-catalog data-index-page="${h(page)}">
      ${indexCoverMarkup}
      ${descriptionMarkup}
      ${controls}
      <table-groups id="reference-grid">${gridsMarkup}</table-groups>
    </table-catalog>`;
}

function referenceButton(tableObj) {
  const label = indexLabels[tableObj.id] ?? tableLabel(tableObj.id);
  return `
    <button type="button" class="reference-button${includeMarkupIf(isSoloTable(tableObj), ' blue')}" id="reference-button-${h(tableObj.id)}" data-reference="${h(tableObj.id)}">
      ${folioOrnament(tableObj.id, 'mini')}
      <span class="reference-label break-text"><span>${h(tableObj.title)}</span><span class="mono-label muted">${h(label)}</span></span>
    </button>`;
}

export const navigationIcon = (pathStr) => `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="${pathStr}"/>
  </svg>`;

export function referencePaging(indexIdStr, labelStr, pageStr) {
  const index = references.findIndex((table) => table.id === indexIdStr);
  if (index < 0) return undefined;
  const count = references.length;
  const link = (labelStr, tableObj, pathStr) => {
    const label = h(labelStr + ' table, ' + tableObj.title);
    return `<a class="reference-control" data-reference-page href="#${pageStr}/${encodeURIComponent(tableObj.id)}" aria-label="${label}" title="${label}">${navigationIcon(pathStr)}</a>`;
  };
  const previousLinkMarkup = link('Previous', references[(index + count - 1) % count], 'm15 6-6 6 6 6');
  const nextLinkMarkup = link('Next', references[(index + 1) % count], 'm9 6 6 6-6 6');
  return `
    <nav class="reference-paging align-center" aria-label="Table paging">
      ${previousLinkMarkup}
      <p class="kicker">${h(labelStr)}</p>
      ${nextLinkMarkup}
    </nav>`;
}
